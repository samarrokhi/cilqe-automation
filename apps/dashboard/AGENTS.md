# `apps/dashboard` Rules (Next.js Control Plane)

Operator UI for configuring blank print templates, inspecting multi-angle mockups, inline-editing SEO/campaign copy, and managing HITL reviews alongside Slack.

## Architecture & Boundary Rules
- **NEVER** import directly from `services/*` or database/provider packages (`drizzle-orm`, `pg`, `@shopify/*`, `@slack/*`).
- All API DTOs, request payloads, and schemas MUST be imported from `@cilqe/generated-types`.
- Use system font stacks in `layout.tsx` (do not use `next/font/google`) so builds stay deterministic offline.
- Follow `.agents/skills/pod-principal-pm/SKILL.md` for operator UX/UI critiques, POD studio ergonomics, anti-rubber-stamping HITL queue patterns, and WCAG 2.2 AA compliance.

## UI System, Theming & Color-Accuracy Rules
- Reuse owned Tailwind v4 + React 19 `data-slot` primitives under `src/components/ui/` (`shadcn/ui` + `@diceui` / `@kibo-ui` registries configured in `components.json`), including `DataTable` (TanStack Table v9 `features` API), `Stepper`, `Slider`, `FileDropzone` (with client-side DPI/alpha pre-flight), `ImageZoom`, `ImageComparison`, and `ResizablePanelGroup`.
- Modular Print-Zone Studio panels live under `src/app/product-templates/wizard/studio/` (`ReferencePhotosAndPatternsPanel`, `PrintZoneSpecsAndCalibrationPanel`, `GuidedMockupPreviewPanel`).
- Style UI chrome exclusively with semantic theme tokens (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `text-primary`, `border-border`, `bg-accent`) so all 4 `ThemePicker` presets (`cilqe-emerald`, `studio-graphite`, `cobalt-ops`, `atelier-stone`), Light/Dark/System modes, and densities (`compact`, `comfortable`, `sharp`) render with WCAG 2.2 AA contrast.
- **POD Color-Accuracy Guardrail:** Always wrap product mockup, reference photo, and print-zone calibrator viewports in `.cilqe-mockup-canvas` (`data-canvas="dark"` `#374151` or `data-canvas="light"` `#E5E7EB`) so UI themes never tint garments or ink previews.
- Preserve existing `<nav>` link labels (`Overview`, `Product Templates`, `Artwork Library`, `Offers & Bundles`, `Reviews`, admin-only `Admin Users`). Never add `Raw Products` or `Blank Assets` inside `<nav>`.

## Verification
- Typecheck & build: `pnpm --filter @cilqe/dashboard typecheck && pnpm --filter @cilqe/dashboard build`
- E2E smoke test (against running dashboard): `pnpm --filter @cilqe/dashboard test:e2e`
