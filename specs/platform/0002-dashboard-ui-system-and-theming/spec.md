# Platform Spec 0002: Dashboard UI System, Live Theme Picker & Operator Ergonomics

- **Status:** Implemented (Phases 0–4 Complete)
- **Owner:** Frontend / Product / Platform
- **Affected Bounded Contexts:** `apps/dashboard` (zero backend, contract, DB, or ADL changes)
- **Related Specs:** [002-dashboard-auth](../../features/002-dashboard-auth/spec.md), [013-hitl-review-and-shopify-draft-publish](../../features/013-hitl-review-and-shopify-draft-publish/spec.md), [ux-ui-heuristics-pod](../../../.agents/skills/pod-principal-pm/references/ux-ui-heuristics-pod.md)
- **Beads Epic:** `cilqe-edr` (`cilqe-edr.1`..`cilqe-edr.4`)

---

## 1. Problem & Goal

`@cilqe/dashboard` runs on Next.js 16 + React 19.2 + Tailwind CSS v4 with hand-rolled HTML/Tailwind across large client monoliths (`OfferDetailClient.tsx`, `Step4PrintZonesStudio.tsx`, `Step1SupplierStep.tsx`, `RawProductsClient.tsx`, `MockupLightbox.tsx`, `ReviewsQueueClient.tsx`). There is no shared component library, no keyboard-driven global navigation (`Cmd/Ctrl+K`), no live appearance/theme customization, no Playwright E2E coverage for `/reviews`, and no automated WCAG 2.2 AA accessibility check.

> Note: Feature Spec `014` is reserved by Spec `013` for Shopify `orders/paid` → Gelato Orders API v4 fulfillment. This dashboard UI system is tracked here as Platform Spec `0002`.

### Goal
Adopt a code-ownership UI system (`shadcn/ui` + `@diceui` + `@kibo-ui` patterns) built natively on Tailwind CSS v4 `@theme inline` and React 19 `data-slot` primitives, rolled out in 4 phases:

- **Phase 1 (Foundation & Live Theme Picker — This Turn):**
  - `apps/dashboard/components.json` configured for Tailwind v4 + `@diceui` / `@kibo-ui` registries.
  - Runtime-configurable **Live Theme Picker** (`dark` default | `light` | `system` mode; 4 presets: `cilqe-emerald` default, `studio-graphite`, `cobalt-ops`, `atelier-stone`; 3 densities: `compact` default `6px`, `comfortable` `8px`, `sharp` `4px`) persisted in `localStorage` (`cilqe-ui-preferences`) with synchronous zero-FOUC initialization in `layout.tsx`.
  - Core & studio primitives in `apps/dashboard/src/components/ui/` built on `radix-ui`, `cmdk`, `react-resizable-panels`, `sonner`, and `lucide-react` (zero `next/font/google` imports).
  - Global `AppHeader` upgraded with semantic theme tokens, active route highlight, Live Theme Picker popover, and **`Cmd/Ctrl+K` Operator Command Palette**.
- **Phase 2 (Pilot Surface: HITL Review Workbench — This Turn):**
  - Refactor `/reviews` (`ReviewsQueueClient.tsx`) into a resizable split-pane workbench with exception-first filtering, `j`/`k` keyboard queue traversal, calibrated neutral mid-gray mockup viewport (`#374151` / `#E5E7EB`) with click-to-zoom and before/after comparison slider, inline SEO/copy diff + `Edit & Approve` atomic `ReviewVersion` bump feedback (`INV-HITL-02`), searchable rejection reason picker (`RejectionReasonCode`), audit decision history, publish receipt, and sticky WCAG `2.4.11` decision bar.
  - Pause after Phase 2 for live browser UAT (**UAT-1**).
- **Phase 3 (Deferred Until Post-UAT-1):** `TableCN` (`@tanstack/react-table`) faceted grids across `/product-templates`, `/offers`, and `/raw-products`, plus Sticky Margin Receipt card (`INV-MERCH-02`) on `/offers/[id]`.
- **Phase 4 (Deferred Until Post-UAT-1):** Dice Stepper on 5-step Product Template Wizard and 3-pane Print-Zone Studio decomposition (`Step4PrintZonesStudio.tsx`, `VisualPrintZoneCalibrator.tsx`, `SampleVerificationModal.tsx`, `MockupLightbox.tsx`).

### Explicit Non-Goals
- No changes to `contracts/`, `packages/generated-types/`, `services/*`, `adl/`, or `.dependency-cruiser.cjs`.
- No `next/font/google` usage (offline deterministic builds per `apps/dashboard/AGENTS.md`).
- No removal or renaming of existing `<nav>` link labels or E2E `data-testid` / accessible label contracts.
- No theme tinting of product mockup or print-zone preview canvases.

---

## 2. Ubiquitous Language, POD UX & WCAG 2.2 AA Invariants

- All domain labels match [glossary.md](../../domain/glossary.md) (`ProductDraft`, `ReviewItem`, `ReviewVersion`, `ReviewDecision`, `RejectionReasonCode`, `PublishingEligibility`, `PublishReceipt`).
- **Color-Accurate Mockup Canvas:** `.cilqe-mockup-canvas` MUST stay locked to calibrated neutral mid-gray (`#374151` dark neutral or `#E5E7EB` light neutral) independent of `data-theme`, `data-density`, or `.dark`/light mode.
- **Anti-Rubber-Stamp HITL (`INV-HITL-01`, `INV-HITL-02`):** Surface `rubberStampAlert` metrics, exception-first sorting (`BLOCKED` / `SAMPLE_ONLY` / low margin first), `Original -> Proposed` diff feedback, explicit `v{n} -> v{n+1}` bump messaging on `Edit & Approve`, and mandatory structured `RejectionReasonCode` selection on `REJECT` / `REQUEST_CHANGES`.
- **WCAG 2.2 AA Compliance:**
  - `2.5.8` Target Size: interactive buttons and controls MUST have hitboxes `>= 24x24` CSS px.
  - `2.5.7` Dragging Movements: image comparison slider MUST provide a keyboard/single-pointer `<input type="range">` alternative with numeric `%` readout.
  - `2.4.11` Focus Not Obscured: sticky decision bar reserves bottom padding (`pb-32` / `scroll-pb-32`) so focused elements remain visible.
  - `1.4.1` Color Independence: status, eligibility, and warning badges pair icons + text with color.
  - Contrast `>= 4.5:1` across all 4 presets in both Dark and Light modes.

---

## 3. Contract & Schema Changes

- **OpenAPI / AsyncAPI / JSON Schema / Temporal / DB:** None. Client-side UI preferences are stored exclusively in browser `localStorage` under key `cilqe-ui-preferences`.

---

## 4. Edge Cases & Failure Modes

- **Zero-FOUC Hydration:** Inline `<script>` in `<head>` reads `localStorage` safely inside `try/catch` (handles private browsing / disabled storage), validates enum values against allowlists, and applies `.dark`, `data-theme`, and `data-density` before first paint with `suppressHydrationWarning` on `<html>`.
- **System Theme Reactivity:** When `mode === 'system'`, listens to `window.matchMedia('(prefers-color-scheme: dark)')` changes live.
- **Keyboard Shortcut Isolation:** `j`/`k` navigation on `/reviews` ignores key events when focus is inside `INPUT`, `TEXTAREA`, `SELECT`, `contenteditable`, or when modifier keys or the Command Palette dialog are open.
- **Mockup Canvas Independence:** Switching from `cilqe-emerald` dark to `atelier-stone` light never alters `.cilqe-mockup-canvas` computed background (`rgb(55, 65, 81)` or `rgb(229, 231, 235)`).
- **Navigation E2E Invariant:** `<nav>` keeps exact links `Overview`, `Product Templates`, `Artwork Library`, `Offers & Bundles`, `Reviews`, and `Admin Users` (admin only), and never adds `Raw Products` or `Blank Assets`.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Default Theme & Persistence):** Given a fresh browser profile, when any dashboard page loads, then `<html>` has `data-theme="cilqe-emerald"`, `data-density="compact"`, and class `dark`; when the operator changes preset, mode, or density in `ThemePicker` and reloads, then those attributes persist identically without flash.
- **AC-02 (Light / Dark / System Modes):** Given `ThemePicker` is opened via `data-testid="theme-picker-trigger"`, when the operator selects `Light`, `Dark`, or `System`, then `document.documentElement.classList.contains('dark')` and `style.colorScheme` update immediately.
- **AC-03 (Command Palette Navigation & Theme Actions):** Given an authenticated operator presses `Cmd/Ctrl+K` (or clicks `data-testid="command-palette-trigger"`), when they type `"Reviews"` and select the result, then the app navigates to `/reviews`; theme commands in the palette also update active theme state immediately.
- **AC-04 (Neutral Mid-Gray Mockup Viewport):** Given `/reviews` displays a `ProductDraft` with mockups, when the operator changes UI preset or toggles Dark/Light mode, then `[data-testid="mockup-canvas-viewport"]` retains computed background `rgb(55, 65, 81)` (dark neutral) or `rgb(229, 231, 235)` (light neutral), switchable only via the canvas backdrop toggle.
- **AC-05 (Image Zoom & Accessible Comparison):** Given `/reviews` shows a draft with `>= 2` mockups, when the operator clicks a mockup thumbnail, then `ImageZoom` opens in a focus-trapped dialog closed by `Escape`; when the operator toggles `"Compare Angles"`, then `ImageComparison` renders both a drag surface and a keyboard-operable `<input type="range">` with numeric percentage readout (`WCAG 2.5.7`).
- **AC-06 (Exception-First Filtering & Keyboard Navigation):** Given `/reviews` has multiple review items, when the operator filters by text, status, or eligibility or toggles `Exceptions First`, then the queue reorders/filters cleanly and `j`/`k` keys step through the visible items without affecting text inputs.
- **AC-07 (Inline Edit & Approve Version Bump):** Given an operator opens `Edit & Approve` on `/reviews`, when they modify Title/SEO Title/Handle/Meta Description, then live character-count indicators, diff markers, and an explicit `v{n} -> v{n+1}` bump notice appear, and saving calls `/api/hitl/reviews/:id/edit-and-approve` and updates the displayed version.
- **AC-08 (Structured Rejection Reason Picker):** Given an operator clicks `Reject` or `Request Changes`, when the reason picker opens, then confirming remains disabled until at least one `RejectionReasonCode` is selected, and searchable filtering narrows the reason options cleanly.
- **AC-09 (WCAG 2.2 AA Automated Scan):** Given `/login`, `/`, and `/reviews` are rendered in both Dark and Light modes, when `@axe-core/playwright` runs with tags `['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']`, then zero violations are reported and interactive controls meet `>= 24x24` px target size (`2.5.8`).
- **AC-10 (Monorepo & Regression Integrity):** Given all Phase 0–2 changes are applied, when `pnpm verify` runs, then contracts lint/check, ESLint, `dependency-cruiser`, typecheck, build, unit, ADL architecture, and harness tests all pass with exit code `0`, and existing `<nav>` / `page.tsx` selectors remain intact.

---

## 6. Beads Decomposition Checklist

- [x] Spec `0002` approved (`specs/platform/0002-dashboard-ui-system-and-theming/spec.md`)
- [x] Phase 1: Dependencies, `components.json`, Tailwind v4 tokens, `src/components/ui/`, `ThemePicker`, `OperatorCommandPalette`, `AppHeader`, `layout.tsx`, `page.tsx` (`cilqe-edr.1`)
- [x] Phase 2: `/reviews` HITL Workbench refactor (`ReviewsQueueClient.tsx`) (`cilqe-edr.2`)
- [x] QA: `ui-theme-a11y-and-command.spec.ts`, `hitl-reviews-workbench.spec.ts`, `pnpm verify`, and Playwright E2E
- [x] UAT-1 checkpoint signed off before Phases 3 (`cilqe-edr.3`) & 4 (`cilqe-edr.4`)
- [x] Phase 3: `TableCN` data grids (`/product-templates`, `/offers`, `/raw-products` toggle) & `StickyMarginReceiptCard` (`cilqe-edr.3`)
- [x] Phase 4: 5-Step Wizard Stepper & 3-Pane Print-Zone Studio (`cilqe-edr.4`)
