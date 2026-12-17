# 5th Sem Mini Project Portfolio CSE (`5C-T07`) — Answers Pack (`Team & Roles`, `S0`–`S5`)

- **Portal**: `https://sites.google.com/kletech.ac.in/5miniprojectcse/home`
- **Student Profile**: Vaibhav Chavanpatil (`02fe24bcs013@kletech.ac.in`, Roll No: `04`, SRN: `02FE24BCS013`)
- **Team**: Team 07 (`5C-T07`) · Theme 01
- **Project**: Milestone-Based Escrow & Evidence-Based Dispute Resolution Workflow (**GigaFlow**)
- **Institution**: KLE Technological University (Dr. M. S. Sheshgiri College of Engineering & Technology, Belagavi) — Department of Computer Science & Engineering

---

## Live Browser Inspection Status

- Accessing `https://sites.google.com/kletech.ac.in/5miniprojectcse/home` outside an authenticated browser session returns `HTTP 302` redirecting to Google Workspace SSO (`accounts.google.com`).
- Your running Chrome instance uses `Profile 5` (`02fe24bcs013@kletech.ac.in`), but Chrome remote debugging (`chrome://inspect/#remote-debugging` / `DevToolsActivePort`) and `chrome-devtools-mcp` are not enabled.
- Because bypassing SSO or reading raw browser credential/cookie stores is prohibited, these answers were synthesized directly from:
  1. Your uploaded portal screenshot (`Overview` showing `Team and roles (0/5)`, `S0 (6/6)`, `S1 (5/5)`, `S2 (0/7)`, `S3 (0/6)`, `S4 (0/6)`, `S5 (0/6)` and active tab `S1.3 — Scope, Constrain...`).
  2. All authoritative Team 07 documents (`docs/source-material/`, `docs/requirements/`, `docs/architecture/`, `docs/database/`, `docs/api/`, `docs/decisions/`, `docs/development/`, `docs/personal/`).
  3. Direct inspection of the live implementation (`src/`, `prisma/`, `tests/`, `scripts/`, `git log`).

> **Want exact 1:1 matching against hidden sub-page prompts in `S2`–`S5`?**
> Open `chrome://inspect/#remote-debugging` in Chrome (`Profile 5`), enable remote debugging, and reply so I can inspect the live sub-pages directly — or paste the prompt headings of any section and I will map the exact answer blocks to each field.

---

## Portfolio Stage Index

| Portal Stage | Portal Card Summary (from Screenshot) | Sections | Answer File |
| :--- | :--- | :---: | :--- |
| **Team and roles** | Team composition, 4-engine decomposition, and ownership | `5` | [team-and-roles.md](./team-and-roles.md) |
| **S0** | Problem Definition and Need Identification *(6/6 done in portal)* | `6` | [S0-problem-definition.md](./S0-problem-definition.md) |
| **S1** | Functional Requirements Engineering *(5/5 done in portal)* | `5` | [S1-functional-requirements.md](./S1-functional-requirements.md) |
| **S2** | System Architecture Design *(Gate 2 — Architecture & Interface Design)* | `7` | [S2-system-architecture.md](./S2-system-architecture.md) |
| **S3** | Data Model and API Design *(Gate 2 — Model, keys, constraints, APIs, errors, transactions)* | `6` | [S3-data-model-and-api.md](./S3-data-model-and-api.md) |
| **S4** | Algorithm and Business Logic Design *(Gate 2 — Algorithms, data structures, boundary cases, FSM/rules)* | `6` | [S4-algorithm-and-business-logic.md](./S4-algorithm-and-business-logic.md) |
| **S5** | Implementation *(Gate 3 — Small traceable commits & requirements-to-code mapping)* | `6` | [S5-implementation.md](./S5-implementation.md) |

---

## Important Docs-vs-Code Transparency Notes (For Viva & Review)

Every file in this folder distinguishes **Documented Baseline Spec** from **Current Codebase Reality** (verified against `PROJECT_AUDIT.md` and `src/`):
1. **Payments & Scope**: Baseline Gate 0/1 docs mark real payment gateways as out-of-scope (`docs/requirements/project-scope.md`), whereas `SCOPE-AMD-2026-01` (`PROPOSED`) and `src/` implement a 3-rail hybrid (`UPI` manual UTR verification, simulated wallet, and `Cashfree` PG orders; `SettlementService` and `DisputeRefundService` exist in `src/core/engine-03-dbms/payments/`).
2. **Test Counts**: `docs/development/project-status.md` reports the early Stage S3 baseline (`14 test files / 75 tests`), whereas `tests/` currently contains **39 test files** (`286` static `it`/`test` cases).
3. **RTM FR-ID Alignment**: `docs/requirements/functional-requirements.md` and `src/core/engine-02-dsa-se/rtm.ts` use slightly different FR numbering (`FR-01`–`FR-12`), explicitly reconciled in `S5-implementation.md`.
