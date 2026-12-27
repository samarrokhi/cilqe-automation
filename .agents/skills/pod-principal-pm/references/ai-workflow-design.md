# AI Workflow Design & Evaluation Playbook for POD Platforms

Reference guide for designing, scoping, auditing, and shipping reliable AI-powered workflows across `cilqe-automation` (multimodal mockup generation, print-spec parsing, merchandising proposals, copy generation, automated QC, and HITL oversight).

---

## 1. Deterministic vs. Agentic Topology (The Core Architecture Decision)

Never default to an unbounded autonomous agent when a deterministic workflow with bounded AI steps will solve the problem more cheaply, predictably, and auditably.

| Dimension | **Deterministic Workflow + AI Steps** (Default) | **Agentic Workflow (Dynamic Loop)** |
| :--- | :--- | :--- |
| **Orchestration** | Code / Temporal DAG dictates order (`Step A -> B -> C`) | Model chooses tools, retries, and stop condition |
| **Predictability** | High; auditable, replayable, idempotent | Variable; can loop, drift, or deviate |
| **Cost & Latency** | Bounded and forecastable per run | Unbounded without strict step/token budgets |
| **Best POD Fit** | Artwork pre-flight, DPI/alpha checks, print-zone mapping, dual-ref mockup rendering, margin checks, Shopify draft publishing | Open-ended trend/occasion research, ambiguous supplier PDF parsing, multi-angle creative critique loops |

**Principal PM Rule:** *Start deterministic; earn agency.* Introduce agentic loops only when the input space is genuinely open-ended and bounded by hard step caps, timeout budgets, schema validation, and deterministic circuit breakers.

---

## 2. Core AI Workflow Design Patterns

Choose the simplest pattern that satisfies the job:

1. **Prompt Chaining (Sequential Pipeline):** Decompose complex generation into inspectable stages (e.g., *Extract Print Specs -> Normalize Units -> Validate Risk Tier -> Stage Draft*). Easier to eval and retry per step than one monolithic prompt.
2. **Routing Pattern:** Classify inputs early and route to specialized deterministic paths (e.g., `TIER_1_PLATEN` fast-track vs. `TIER_2_GEOMETRY` sample gate vs. `TIER_3_STRUCTURAL` block).
3. **Parallelization / Fan-Out:** Generate independent variants concurrently (e.g., multi-angle `front`/`back`/`lifestyle` `MockupRenderJob` outputs, or multi-aspect-ratio Shopify/social crops) with partial-success handling (`PARTIAL_SUCCESS` instead of all-or-nothing failure).
4. **Evaluator-Optimizer Loop:** Pair a generator model with a separate rubric checker (deterministic pixel/schema check or VLM/LLM-as-a-judge) to catch artifacts, text garbling, or off-brand tone and retry up to a **hard cap** (e.g., max 2 retries) before escalating to HITL.
5. **Orchestrator-Workers:** A coordinator breaks a campaign or catalog batch into typed sub-tasks for specialized workers (copy, pricing, mockup, compliance), then aggregates outputs into a single version-locked `ReviewItem`.

---

## 3. Multimodal POD Pipeline & AI Quality Control Gates

In Print-on-Demand, AI errors translate directly into **non-restockable physical waste and returns**. Separate *probabilistic creative generation* from *deterministic print geometry*.

- **Separate Print Geometry from AI Styling:** Never let a generative image model freely warp raw artwork onto a garment without anchoring to supplier-verified print-area boundaries. Use deterministic placement/displacement (`STUDIO_2D`) as the ground-truth print reference, and use `AI_LIFESTYLE` for contextual scene generation validated against the source graphic.
- **Automated Pre-Flight & QC Stack (Before HITL):**
  - *Deterministic Checks (Fast, Cheap, First):* Resolution (`>= 300` DPI), PNG alpha/transparency, aspect ratio, file size, bleed/safe-zone bounds, JSON schema validity, and worst-case margin floor (`INV-MERCH-02`).
  - *Model-Assisted QC (Second Layer):* Contrast/legibility checks against light/dark/heather garment colors, hallucinated/warped text or logo drift vs. source artwork, unintended artifacts, and IP/trademark/brand-safety screening.
- **Visual Provenance Labeling:** Clearly distinguish `PHOTOREAL_READY` (verified studio/AI mockups) from `SVG_FALLBACK` or draft outputs in both data contracts and UI badges so operators never publish placeholders.

---

## 4. Graduated Autonomy & Human-in-the-Loop (HITL) Flywheel

Treat human review as a scarce, high-value resource AND a continuous improvement loop—not a permanent manual bottleneck.

| Autonomy Level | Behavior | Appropriate POD Scope | Promotion Gate |
| :--- | :--- | :--- | :--- |
| **L1 — Copilot / Draft Only** | AI drafts 100%; human inspects and approves every item | New `AI_LIFESTYLE` pipelines, `TIER_2`/`TIER_3` blanks, high-ticket bundles, new prompts/models | Baseline launch default |
| **L2 — Management by Exception** | Low-risk, high-confidence items fast-tracked; anomalies & policy boundaries routed to HITL | Proven `TIER_1_PLATEN` re-runs, minor copy refreshes with passing evals | Proven precision/recall on golden evals + low override rate |
| **L3 — Bounded Autonomy + Audit** | Executes end-to-end within hard policy rails; post-hoc sampling audit + instant rollback | Internal pre-flight normalization, non-destructive metadata tagging, `PROVIDER_MODE=mock` tests | Never for irreversible customer publishing without explicit policy approval (`INV-HITL-01..03`) |

**Correction-as-Data Loop:**
- Capture every human override (`Edit & Approve`) and structured rejection reason code as a versioned diff tied to `(promptVersion, modelId, workflowVersion)`.
- Feed recurring failure modes straight back into the **golden evaluation dataset** as regression tests before tuning prompts or promoting autonomy.

---

## 5. Evals, Confidence Calibration & Online Guardrails

Shift from deterministic unit-test specs to **probabilistic reliability specs**:

1. **Golden Dataset & 3-Tier Evals:**
   - *Code-Based Evals:* Schema conformance, unit conversion accuracy, numeric bounds, margin math, link/asset existence.
   - *Model-Based Evals (LLM/VLM-as-a-Judge):* Rubric-scored brand voice, layout alignment, logo preservation, garment color fidelity.
   - *Human Expert Evals:* Calibrating the judge on subtle edge cases, flagship blanks, and high-risk IP/brand questions.
   - Run the eval suite on **every** prompt edit, model upgrade, or workflow change before rollout.
2. **Confidence Calibration:**
   - Models are routinely overconfident. Do not route solely on raw self-reported scores.
   - Track whether "high-confidence" items actually pass offline evals and human review at correspondingly high rates; adjust routing thresholds empirically.
3. **Online Runtime Guardrails:**
   - *Input Rails:* File type/size sanity, prompt-injection stripping, PII redaction, supplier SKU validation.
   - *Output Rails:* Strict structured output schemas, banned claims/trademarks, maximum retry/loop counts, and hard cost ceilings per job.
4. **Versioning & Reproducibility:**
   - Pin and log `modelId`, `promptVersion`, `temperature`/seed (where supported), input hashes, and tool traces so any bad output in production can be replayed and diagnosed.
5. **Graceful Degradation & Fallbacks:**
   - Design explicit fallback paths for model timeouts, rate limits, safety refusals, and malformed outputs (e.g., `AI_LIFESTYLE` failure degrades cleanly to `STUDIO_2D` + explicit operator warning, never a silent blank image or broken publish).

---

## 6. AI Workflow Unit Economics & Operational Metrics

An AI workflow that produces great output at unsustainable latency, token cost, or human review burden fails business viability.

| Category | Metric | Why It Matters |
| :--- | :--- | :--- |
| **Unit Cost** | AI cost per *publish-ready* asset/draft (including retries & failed generations) | Protects `INV-MERCH-02` margin & SaaS/ops overhead |
| **Reliability & Latency** | First-pass eval pass rate; P50/P95 end-to-end runtime; retry/loop count | Prevents silent runaway loops and studio stalls |
| **Quality & Safety** | Human override/edit rate; rejection rate by reason code; guardrail trip rate | Measures true real-world fidelity vs. offline evals |
| **Operator Leverage** | HITL minutes per published item; rubber-stamp flag (`> 98%` approve or `< 5s` dwell) | Ensures AI reduces workload without inducing blind approval |
| **Downstream Business** | Post-publish misprint/mismatch return rate; CVR lift vs. baseline mockup tier | Proves AI output drives physical-world commercial value |

---

## 7. AI Workflow Design Checklist (For PRDs & Specs)

Before approving any AI-powered feature for engineering delivery:
- [ ] **Topology justified:** Deterministic pipeline vs. bounded agentic loop explicitly chosen (with max retry/step caps).
- [ ] **Failure modes & fallbacks defined:** Timeout, rate limit, refusal, low-confidence, malformed schema, and `PROVIDER_MODE=mock` paths documented.
- [ ] **Deterministic gates placed first:** Cheap rule-based checks run before expensive LLM/VLM/image calls.
- [ ] **Evals specified:** Golden dataset cases, pass/fail thresholds, and release-blocking eval criteria defined upfront.
- [ ] **Autonomy level & HITL trigger explicit:** L1/L2/L3 scope, version-lock rules, and structured correction capture defined.
- [ ] **Cost & latency budget set:** Expected cost per *successful* published item modeled against POD unit economics.
- [ ] **Observability & versioning included:** `modelId`, `promptVersion`, input/output hashes, and trace IDs persisted for audit and replay.
- [ ] **IP, brand-safety & compliance checked:** Trademark/copyright exposure, disclosure requirements, and data handling reviewed.
