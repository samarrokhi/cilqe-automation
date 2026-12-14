# Mark Richards & Neal Ford ADL Syntax Cheatsheet

Reference summary of *Architecture as Code — Architecture Definition Language (`adl-ref.pdf`)*.

## 1. Anatomy of an `.adl` File

Every file has three parts:

1. **Metadata:**
   - `DESCRIPTION <one-line summary>`
   - `CATEGORY Structural | Static Coupling | Data | Engineering Practices | Team Structure | Team Roles | Architectural Capabilities`
   - `NAMESPACE <Name>` (cross-file references use `<Namespace>.<Element>`)
   - `FILENAME: <file.adl>` (optional header for multi-file listings)
   - Capability file header form:
     ```text
     TYPE operational
     CAPABILITY <name>
     DESCRIPTION <summary>
     ```
2. **Definitions:** `DEFINE ...` and `ASSIGN ...`
3. **Assertions:** `ASSERT(...)` and `FOREACH ... IN ... DO ... END`

## 2. File Layout & Lexical Conventions

- Store under `adl/` with `.adl` extension; group subdirectories by concern (`structure/`, `data/`, `coupling/`, `capabilities/`, `teams/`).
- Subdomain/service files must still repeat `DEFINE SYSTEM` and `DEFINE DOMAIN` for context.
- Keep **static coupling** separate from **quantified capabilities** (they change for different reasons).
- **4 spaces per containment level, never tabs.**
- **`Logical Name AS physical-name`:** Binds logical diagram name to physical directory, namespace, service name, DB schema/name, URL, or email.
- **Constants:** `DEFINE CONST MAX_DAYS = 3` (uses `=`, not `AS`).
- **Sets & lists:** `{A, B}` or comma-separated phrases.
- **Comments:** `#` or `//`.
- **Assertions:** `ASSERT(...)` with **no space** before `(`.

## 3. Directive Vocabulary

### Structure
- `DEFINE SYSTEM <name> AS <dir>` (root; every file starts here)
- `DEFINE DOMAIN <name> AS <dir>` / `DEFINE SUBDOMAIN <name> AS <dir>`
- `DEFINE LAYER <name> AS <dir>` / `DEFINE COMPONENT <name> AS <dir>`
- `DEFINE SERVICE <name> AS <dir>` / `DEFINE LIBRARY <name> AS <dir>`
- `DEFINE APP <name> AS <id>` (external client) / `DEFINE STYLE <name> AS <style>`

### Data (Always System-Level, Never Nested Under Services)
- `DEFINE DATABASE <name> AS <id>`
- `DEFINE CACHE <name> AS <id> [WITHIN <Quantum>]`
- `DEFINE READONLYREPLICA <name> AS <id> [WITHIN <Quantum>]`

### Integration, Coupling, Sagas & Contracts
- `DEFINE QUANTUM <name>` and `... WITHIN <Quantum>`
- `DEFINE BROKER <name> AS <id>`
- `DEFINE COMMUNICATION <a> TO <b> AS synchronous|asynchronous`
- `DEFINE COMMUNICATION BETWEEN <a> AND <b> AS synchronous|asynchronous`
- `DEFINE SAGA <name> AS` + indented `DEFINE COMMUNICATION`, `DEFINE COORDINATION Orchestrated|Choreography`, `DEFINE CONSISTENCY Atomic|Eventual`
- `DEFINE CONTRACT <name> BETWEEN {a, b} AS STRICT|NAME-VALUE-PAIRS [including {...}] [USING <protocol>]`
- `DEFINE GATEWAY PROVIDER <name>` / `DEFINE SERVICE CONSUMER <name>`

### Engineering Practices & Teams
- `DEFINE REPOSITORY <name> AS <url>`, `DEFINE BRANCH <name> AS "<branch>"`, `DEFINE MAIN <name> AS <repo>`, `DEFINE TOGGLE <name>`, `DEFINE CONST <NAME> = <value>`
- `DEFINE TEAM <name> AS Stream-Aligned Team|Enabling Team|Platform Team|Complex Subsystem Team|Super User Team|Alumni Team`
- `DEFINE PERSON <name> AS <email>`, `DEFINE AGENT <name> AS <id>`, `DEFINE ROLE <name> AS <type>`
- `ASSIGN DOMAIN`, `ASSIGN COMPONENT`, `ASSIGN ROLE`, `ASSIGN EXCEPTION COMPONENT`

### Capabilities & Modifiers
- `DEFINE CAPABILITY <name> AS <expr> FOR <target|all SERVICES>` (or `{ ... }` composite)
- `DEFINE PROTOCOLS`, `DEFINE CONTRACTS`, `DEFINE API`
- Modifiers: `AS`, `WITHIN`, `FOR`, `TO`, `BETWEEN ... AND / {...}`, `including {...}`, `USING` (sparingly), `FOREACH <TYPE> [var] IN <set> DO ... END`

## 4. Common Assertion Patterns

- **Containment:** `ASSERT(CLASSES are only CONTAINED within COMPONENTS)`
- **Dependencies:** `ASSERT(A IS DEPENDENT ON B)` + `ASSERT(A HAS NO DEPENDENCY ON B, C)` or `ASSERT(A HAS NO DEPENDENCY ON other SERVICES)` + `ASSERT(no cycles exist between c and other COMPONENTS)`
- **Data Access:** `ASSERT(<DB> is only accessed by <Service>)`
- **Coupling & Workflows:** `ASSERT(Communication between SERVICES adheres to the defined communication declarations)`, `ASSERT(Do not allow static coupling between quanta not specified here)`, `ASSERT(Workflow is managed by orchestrator)`
- **Test Integrity:** `FOREACH TEST t IN all tests DO` -> `ASSERT(t contains at least one assertion)` / `ASSERT(t includes no tautology assertion)`

## 5. Fitness Function Trust Tiers

1. **Empirical (Highest Trust):** Deterministic code/monitors (e.g., `dependency-cruiser`, Vitest `tests/architecture/`).
2. **Interpolated (High Trust Once Reviewed):** LLM-generated deterministic checks from ADL, validated against both passing and failing cases.
3. **Interactive (Variable):** Real-time agent audit comparing ADL vs. repo/telemetry.
4. **Autonomous (Variable):** Agents checking via MCP tools (consensus / LLM-as-judge).
