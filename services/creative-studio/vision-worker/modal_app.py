"""Scale-to-zero Modal GPU vision worker for Cilqe object-aware apparel calibration.

Implements POST /v1/calibrate returning dense segmentation, trimap-refined hair/garment
alpha mattes, foreground hair color decontamination, 3D surface normals, and diffuse shading:
  1. Fashion Human Parsing: fashn-ai/fashn-human-parser (SegFormer-B4, 18 fashion classes)
  2. Boundary Snap: facebook/sam2.1-hiera-large prompted by parsed mask + negative cues
  3. Sub-Pixel Alpha Matting: hustvl/vitmatte-base-composition-1k + PyMatting multi-level FG
  4. 3D Surface Normals & Intrinsic Lighting: prs-eth/marigold-normals-v1-1 + marigold-iid-lighting-v1-1
"""

from __future__ import annotations

import base64
import io
import os
from typing import Any

import modal

app = modal.App("cilqe-apparel-vision-worker")

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0", "git")
    .pip_install(
        "fastapi[standard]>=0.115.0",
        "pydantic>=2.9.0",
        "pillow>=10.4.0",
        "numpy>=1.26.4",
        "scipy>=1.13.0",
        "opencv-python-headless>=4.10.0",
        "torch>=2.4.0",
        "torchvision>=0.19.0",
        "transformers>=4.46.0",
        "diffusers>=0.31.0",
        "accelerate>=1.0.0",
        "pymatting>=1.1.12",
    )
)

hf_cache = modal.Volume.from_name("cilqe-vision-hf-cache", create_if_missing=True)


def _encode_png_b64(img) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _build_asymmetric_trimap(mask: "Any", hair_mask: "Any", k_tight: int = 9, k_hair: int = 23):
    import cv2
    import numpy as np

    bin_m = (mask > 0.5).astype(np.uint8)
    tight_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_tight, k_tight))
    hair_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_hair, k_hair))

    hair_zone = cv2.dilate((hair_mask > 0.3).astype(np.uint8), hair_kernel)
    eroded_tight = cv2.erode(bin_m, tight_kernel)
    dilated_tight = cv2.dilate(bin_m, tight_kernel)
    eroded_hair = cv2.erode(bin_m, hair_kernel)
    dilated_hair = cv2.dilate(bin_m, hair_kernel)

    fg = np.where(hair_zone > 0, eroded_hair, eroded_tight)
    bg_out = 1 - np.where(hair_zone > 0, dilated_hair, dilated_tight)

    trimap = np.full(bin_m.shape, 128, dtype=np.uint8)
    trimap[fg > 0] = 255
    trimap[bg_out > 0] = 0
    return trimap


@app.cls(
    gpu="L40S",
    image=image,
    volumes={"/root/.cache/huggingface": hf_cache},
    scaledown_window=180,
    timeout=120,
)
class VisionCalibrator:
    @modal.enter()
    def load_models(self) -> None:
        import torch
        from diffusers import MarigoldIntrinsicsPipeline, MarigoldNormalsPipeline
        from transformers import (
            AutoImageProcessor,
            AutoModelForSemanticSegmentation,
            Sam2Model,
            Sam2Processor,
            VitMatteForImageMatting,
            VitMatteImageProcessor,
        )

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.dtype = torch.float16 if self.device == "cuda" else torch.float32

        self.parser_proc = AutoImageProcessor.from_pretrained("fashn-ai/fashn-human-parser")
        self.parser_model = AutoModelForSemanticSegmentation.from_pretrained(
            "fashn-ai/fashn-human-parser"
        ).to(self.device)
        self.parser_model.eval()

        self.sam_proc = Sam2Processor.from_pretrained("facebook/sam2.1-hiera-large")
        self.sam_model = Sam2Model.from_pretrained("facebook/sam2.1-hiera-large").to(
            self.device, dtype=self.dtype
        )
        self.sam_model.eval()

        self.matte_proc = VitMatteImageProcessor.from_pretrained("hustvl/vitmatte-base-composition-1k")
        self.matte_model = VitMatteForImageMatting.from_pretrained(
            "hustvl/vitmatte-base-composition-1k"
        ).to(self.device)
        self.matte_model.eval()

        self.normals_pipe = MarigoldNormalsPipeline.from_pretrained(
            "prs-eth/marigold-normals-v1-1", torch_dtype=self.dtype
        ).to(self.device)
        self.iid_pipe = MarigoldIntrinsicsPipeline.from_pretrained(
            "prs-eth/marigold-iid-lighting-v1-1", torch_dtype=self.dtype
        ).to(self.device)

    def _run_matte(self, rgb_pil, trimap_u8) -> "Any":
        import cv2
        import numpy as np
        import torch
        from PIL import Image

        trimap_pil = Image.fromarray(trimap_u8, mode="L")
        inputs = self.matte_proc(images=rgb_pil, trimaps=trimap_pil, return_tensors="pt").to(
            self.device
        )
        with torch.no_grad():
            alpha = self.matte_model(**inputs).alphas[0, 0].float().cpu().numpy()
        return cv2.resize(alpha, rgb_pil.size, interpolation=cv2.INTER_LINEAR).clip(0.0, 1.0)

    def calibrate(self, payload: dict[str, Any]) -> dict[str, Any]:
        import cv2
        import numpy as np
        import pymatting
        import torch
        from PIL import Image

        raw_bytes = base64.b64decode(payload["imageBase64"])
        rgb_pil = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        w, h = rgb_pil.size
        rgb_np = np.asarray(rgb_pil)

        # 1. Fashion parsing (classes: 0=bg, 1=face, 2=hair, 3=top, 6=pants, 12=arms, 16=torso)
        p_inputs = self.parser_proc(images=rgb_pil, return_tensors="pt").to(self.device)
        with torch.no_grad():
            logits = self.parser_model(**p_inputs).logits
        up_logits = torch.nn.functional.interpolate(
            logits, size=(h, w), mode="bilinear", align_corners=False
        )
        cls_map = up_logits.argmax(dim=1)[0].cpu().numpy()

        human_frac = float(np.isin(cls_map, [1, 2, 12, 13, 16]).mean())
        is_flat_lay = human_frac < 0.005

        top_mask = (cls_map == 3).astype(np.float32)
        hair_coarse = (cls_map == 2).astype(np.float32)

        # Median L* on chest source pixels for dark-to-light policy
        lab = cv2.cvtColor(rgb_np, cv2.COLOR_RGB2LAB)
        top_ls = lab[:, :, 0][top_mask > 0.5]
        source_median_l = float(np.median(top_ls) * (100.0 / 255.0)) if top_ls.size > 0 else 50.0

        # 2. Refine garment silhouette via SAM 2.1 using semantic positive/negative points
        garment_rough = top_mask
        ys, xs = np.where(top_mask > 0.5)
        if xs.size > 32:
            x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())
            pos_pt = [[float(np.median(xs)), float(np.median(ys))]]
            pos_lbl = [1]
            neg_pts = []
            for neg_cls in [2, 12, 16, 6]:
                nys, nxs = np.where(cls_map == neg_cls)
                if nxs.size > 16:
                    neg_pts.append([float(np.median(nxs)), float(np.median(nys))])
            pts = pos_pt + neg_pts
            lbls = pos_lbl + [0] * len(neg_pts)
            sam_in = self.sam_proc(
                images=rgb_pil,
                input_boxes=[[[x0, y0, x1, y1]]],
                input_points=[pts],
                input_labels=[lbls],
                return_tensors="pt",
            ).to(self.device)
            with torch.no_grad():
                sam_out = self.sam_model(**sam_in)
            masks = self.sam_proc.post_process_masks(
                sam_out.pred_masks.cpu(), sam_in["original_sizes"]
            )[0][0]
            garment_rough = masks[0].float().numpy()

        # Subtract confirmed hair/skin/pants cores before matting
        hard_exclude = np.isin(cls_map, [1, 12, 13, 16, 6]).astype(np.float32)
        garment_rough = np.clip(garment_rough * (1.0 - hard_exclude), 0.0, 1.0)

        # 3. Asymmetric trimap + ViTMatte alpha refinement & hair foreground decontamination
        garment_trimap = _build_asymmetric_trimap(garment_rough, hair_coarse)
        garment_alpha = self._run_matte(rgb_pil, garment_trimap)

        hair_alpha = None
        hair_fg_np = None
        if not is_flat_lay and hair_coarse.sum() > 100:
            hair_trimap = _build_asymmetric_trimap(hair_coarse, garment_rough, k_tight=11, k_hair=19)
            hair_alpha = self._run_matte(rgb_pil, hair_trimap)
            img_norm = rgb_np.astype(np.float64) / 255.0
            hair_fg = pymatting.estimate_foreground_ml(img_norm, hair_alpha.astype(np.float64))
            hair_fg_np = np.clip(hair_fg * 255.0, 0, 255).astype(np.uint8)
            garment_alpha = np.clip(garment_alpha * (1.0 - hair_alpha), 0.0, 1.0)

        # 4. 3D Surface Normals + Intrinsic Diffuse Shading
        normals_out = self.normals_pipe(rgb_pil, num_inference_steps=4, ensemble_size=1)
        normals_pil = self.normals_pipe.image_processor.visualize_normals(normals_out.prediction)[0]

        iid_out = self.iid_pipe(rgb_pil, num_inference_steps=4, ensemble_size=1)
        shading_vis = iid_out.prediction[0][1]
        shading_u8 = np.clip(shading_vis.mean(axis=-1) * 255.0, 0, 255).astype(np.uint8)

        res: dict[str, Any] = {
            "garmentAlphaPngBase64": _encode_png_b64(
                Image.fromarray(np.clip(garment_alpha * 255.0, 0, 255).astype(np.uint8), mode="L")
            ),
            "normalMapPngBase64": _encode_png_b64(normals_pil.convert("RGB")),
            "diffuseShadingPngBase64": _encode_png_b64(Image.fromarray(shading_u8, mode="L")),
            "isFlatLay": is_flat_lay,
            "sourceMedianL": round(source_median_l, 2),
        }
        if hair_alpha is not None and hair_fg_np is not None:
            res["hairAlphaPngBase64"] = _encode_png_b64(
                Image.fromarray(np.clip(hair_alpha * 255.0, 0, 255).astype(np.uint8), mode="L")
            )
            res["decontaminatedHairFgPngBase64"] = _encode_png_b64(
                Image.fromarray(hair_fg_np, mode="RGB")
            )
        return res

    @modal.fastapi_endpoint(method="POST")
    def v1_calibrate(self, payload: dict[str, Any], authorization: str | None = None):
        from fastapi import HTTPException

        expected = os.environ.get("VISION_WORKER_TOKEN", "").strip()
        if expected and authorization != f"Bearer {expected}":
            raise HTTPException(status_code=401, detail="Unauthorized vision worker request")
        return self.calibrate(payload)
