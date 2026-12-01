# Print Production Reference Specs

| Product Category | Typical Print Surface | Min DPI | Common Failure Mode |
| :--- | :--- | :--- | :--- |
| **11oz Ceramic Mug** | `8.5" x 3.5"` wraparound (`2550 x 1050` px) | 300 | Critical subject placed over handle seam or clipped at top/bottom rim |
| **Unisex T-Shirt (DTG)** | `12" x 16"` front (`3600 x 4800` px) | 300 | Opaque background box instead of transparent PNG; low chest vertical offset |
| **Posters** | Exact trim + `0.125"` (`36–38` px) bleed per edge | 300 | Thin white sliver along border due to missing bleed |

## Pre-Flight Checklist
- Verify `PrintCoordinates.create(...)` passes before storing templates.
- Reject or flag any source artwork below target pixel dimensions.
- Validate aspect ratio mismatch before compositing onto mockups.
