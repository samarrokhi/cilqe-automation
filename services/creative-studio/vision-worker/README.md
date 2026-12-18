# Cilqe Scale-to-Zero Vision Calibration Worker (Modal)

Provides dense garment parsing, sub-pixel curly hair matting, foreground color decontamination, 3D surface normals, and intrinsic diffuse shading for `HttpVisionCalibrationAdapter` (`VISION_WORKER_URL`).

## HTTP Contract (`POST /v1/calibrate`)

Request JSON:
```json
{
  "imageBase64": "...",
  "mimeType": "image/jpeg",
  "category": "t-shirt",
  "visualCalibration": { ... }
}
```

Response JSON:
```json
{
  "garmentAlphaPngBase64": "...",
  "hairAlphaPngBase64": "...",
  "decontaminatedHairFgPngBase64": "...",
  "normalMapPngBase64": "...",
  "diffuseShadingPngBase64": "...",
  "isFlatLay": false,
  "sourceMedianL": 18.4
}
```

## Deploy

```bash
pip install modal
modal deploy services/creative-studio/vision-worker/modal_app.py
```

Copy the resulting endpoint URL to `VISION_WORKER_URL` in `.env` (pointing `/v1/calibrate` at the FastAPI endpoint). When unset, `creative-studio` cleanly skips external vision calibration and falls back to OpenRouter Stage 2B + native-aspect DTG compositing.
