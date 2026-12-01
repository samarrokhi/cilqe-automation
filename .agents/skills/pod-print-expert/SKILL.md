---
name: pod-print-expert
description: >-
  Use this skill when designing or validating POD blank templates, artwork
  packages, DPI/bleed/safe-zone math, color profiles, or mockup compositing
  rules.
---

# POD Print Production Expert

Enforces print-ready manufacturing rules across `catalog-templates` and `creative-studio` so defective artwork never reaches mockups or Gelato.

## Core Rules
1. **Minimum 300 DPI:** `requiredPx = ceil(physicalInches * minDpi)` where `minDpi >= 300`.
2. **Bleed vs. Safe Zone:** Keep backgrounds/patterns extending into `bleedMarginPx`; keep logos, faces, and typography strictly inside `safeMarginPx`.
3. **Color & Transparency:** Default to `sRGB` ICC profile; require transparent alpha-channel PNGs for DTG apparel to avoid rectangular print boxes.
4. **Reference Tables:** Consult [print-specs.md](./references/print-specs.md) for product-specific tolerances (11oz/15oz mugs, DTG apparel, posters).
