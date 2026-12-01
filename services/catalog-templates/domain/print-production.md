# Print Production Engineering Notes (`catalog-templates`)

## 1. Resolution & Pixel Math
- Formula: `requiredPx = ceil(physicalInches * dpi)`
- Standard minimum print resolution: **300 DPI** (e.g., an 8.5" x 3.5" 11oz mug wrap requires at least `2550 x 1050` px).
- Never upscale low-resolution user uploads silently past safe thresholds without recording an explicit warning/review flag.

## 2. Bleed, Trim, and Safe Zones
- **Bleed Margin (`bleedMarginPx`):** Extra edge artwork printed past the trim line to avoid unprinted white edges on wraparound mugs or full-bleed posters.
- **Safe Zone (`safeMarginPx`):** Inner margin inside the trim box where critical text, logos, and faces must stay to avoid clipping or seam distortion.

## 3. Product-Specific Guidelines
- **Ceramic Mugs (11oz / 15oz):** Handle gap sits centered; wraparound templates must keep main subject centered on front/back faces rather than crossing the handle boundary.
- **Apparel (T-Shirts / Hoodies):** Left-chest vs. full-front chest placements use distinct coordinate anchors; transparent PNG (`sRGB`) is required for DTG printing to avoid solid rectangular backgrounds.
