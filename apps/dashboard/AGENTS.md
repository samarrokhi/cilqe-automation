# `apps/dashboard` Rules (Next.js Control Plane)

Operator UI for configuring blank print templates, inspecting multi-angle mockups, inline-editing SEO/campaign copy, and managing HITL reviews alongside Slack.

## Architecture & Boundary Rules
- **NEVER** import directly from `services/*` or database/provider packages (`drizzle-orm`, `pg`, `@shopify/*`, `@slack/*`).
- All API DTOs, request payloads, and schemas MUST be imported from `@cilqe/generated-types`.
- Use system font stacks in `layout.tsx` (do not use `next/font/google`) so builds stay deterministic offline.
- Follow `.agents/skills/pod-principal-pm/SKILL.md` for operator UX/UI critiques, POD studio ergonomics, anti-rubber-stamping HITL queue patterns, and WCAG 2.2 AA compliance.

## Verification
- Typecheck & build: `pnpm --filter @cilqe/dashboard typecheck && pnpm --filter @cilqe/dashboard build`
- E2E smoke test (against running dashboard): `pnpm --filter @cilqe/dashboard test:e2e`
