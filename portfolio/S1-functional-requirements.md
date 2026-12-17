# Stage S1: Functional Requirements Engineering (5 Sections)

> **Authoritative Sources**: `docs/requirements/requirements.md`, `functional-requirements.md`, `non-functional-requirements.md`, `use-cases.md`, `kpis-and-success-metrics.md`, `data-requirements-and-constraints.md`, `gate-1-team-decisions.md`, `docs/architecture/domain-invariants.md`.
> *(Portal status from screenshot: `5/5` completed — `S1.3` visible in open browser tab as `S1.3 — Scope, Constraints...`.)*

---

## S1.1: Functional Requirements Specification (`FR-01` to `FR-12`)

| Req ID | Requirement Title | Priority | Owner (Engine) | Specification Summary |
| :--- | :--- | :---: | :--- | :--- |
| **FR-01** | Escrow Fund Locking | P0 | E1 (OS) · Vaishnavi | Lock client funds atomically on contract initiation (`AWAITING_DEPOSIT` $\to$ `FUNDED`), creating a `DEPOSIT`/`LOCK` `EscrowTransaction`. |
| **FR-02** | Milestone State Tracking & FSM | P0 | E1 (OS) · Vaishnavi | Enforce valid milestone transitions (`AWAITING_DEPOSIT` $\to$ `FUNDED` $\to$ `IN_PROGRESS` $\to$ `SUBMITTED` $\to$ `UNDER_REVIEW` $\to$ `APPROVED` $\to$ `RELEASED`, plus `DISPUTED`, `REVIEW_TIMEOUT`, `REFUNDED`). |
| **FR-03** | SHA-256 Deliverable Checksums | P0 | E2 (DSA/SE) · Darshan | Compute and persist 64-char hex SHA-256 digests (`node:crypto` / Web Crypto) on deliverable submission ($\le 50\text{ MB}$). |
| **FR-04** | Tamper-Evident `EvidenceTree` | P1 | E2 (DSA/SE) · Darshan | Build N-ary Merkle `EvidenceTree` linking claims, deliverables, test logs, and communications with $O(V+E)$ integrity verification. |
| **FR-05** | ACID Payment Ledger Processing | P0 | E3 (DBMS) · Purvi | Execute double-entry balance transfers inside `prisma.$transaction` preserving $\sum \Delta B = 0$ (zero fund creation/destruction). |
| **FR-06** | Tamper-Resistant Audit Logging | P0 | E3 (DBMS) · Purvi | Append cryptographic hash-chained `AuditLog` entries ($H_n = \text{SHA256}(\dots \| H_{n-1})$) for every critical state mutation. |
| **FR-07** | Role-Based Workflow Dashboards | P0 | E4 (Web) · Vaibhav | Render tailored Next.js 16 / React 19 interfaces for `CLIENT`, `FREELANCER`, `REVIEWER`, and `ADMIN`. |
| **FR-08** | Auth & Server-Side RBAC Enforcement | P0 | E4 (Web) · Vaibhav | Validate signed HMAC-SHA256 sessions and enforce role/ownership permissions on 100% of protected routes (HTTP `401`/`403`). |
| **FR-09** | Multi-Role Dispute Workflow | P1 | E4 (Web) · Vaibhav | Freeze disputed milestones, collect SHA-256 counter-evidence from parties, and record binding `REVIEWER` rulings. |
| **FR-10** | Real-Time FSM State Visualizer | P2 | E4 (Web) · Vaibhav | Poll `/api/contracts/[id]/milestones` every 5 seconds with visibility-aware pause/resume and render `MilestoneFsmGraph`. |
| **FR-11** | Heuristic Semantic Proposal Matcher | P2 | E2 (Primary) · Darshan / E3 · Purvi | Rank proposals deterministically using Jaccard skill similarity, budget fit, and developer reputation score (`DevScore`). |
| **FR-12** | Contract Lifecycle & 7-Day Watchdog | P1 | E1 (OS) · Vaishnavi | Enforce sequential milestone progression and auto-transition overdue `SUBMITTED`/`UNDER_REVIEW` milestones to `REVIEW_TIMEOUT` after 7 days. |

---

## S1.2: Non-Functional Requirements (`NFR-01`–`NFR-10`) & 3-Tier KPIs

| NFR ID | Attribute | Target Threshold | Verification Mechanism |
| :--- | :--- | :--- | :--- |
| **NFR-01** | Performance & Latency | $P_{95} \le 500\text{ ms}$ under 50 concurrent requests | `scripts/benchmark-load.ts` |
| **NFR-02** | Access Control & RBAC | 100% protected endpoints reject unauthorized calls (`401`/`403`) | `tests/engine-04-web/api-rbac-adversarial.test.ts` |
| **NFR-03** | Data & File Integrity | 100% single-bit tamper detection; hashing $\le 100\text{ ms}$ | `tests/engine-02-dsa-se/hasher.test.ts`, `adversarial-dsa.test.ts` |
| **NFR-04** | Input Validation | 100% incoming payloads validated via Zod 4; zero SQLi/XSS | `src/lib/validation/`, `tests/security/` |
| **NFR-05** | FSM Determinism & Recovery | 0 illegal state jumps; MTTR $\le 5.0\text{ s}$ | `tests/engine-01-os/escrow-fsm.test.ts` |
| **NFR-06** | UI Responsiveness | Fluid across `360px`–`1920px` viewports; Lighthouse A11y $\ge 90$ | Tailwind CSS 4 + UI tests |
| **NFR-07** | Modularity & Traceability | 4 decoupled engines, 0 circular imports (S2 DAG spec), 100% RTM | `docs/architecture/dependency-map.md`, `/rtm` |
| **NFR-08** | Transactional Consistency | 0 double-allocations or balance drift under 50 concurrent txs | `tests/engine-03-dbms/transaction-adversarial.test.ts` |
| **NFR-09** | Auditability | 100% mutations logged; query $P_{95} \le 15\text{ ms}$ on 100k rows | `scripts/benchmark-audit-latency.ts` |
| **NFR-10** | Real-Time State Sync | 5s polling sync $\le 5.5\text{ s}$, payload $\le 5\text{ KB}$, DB $\le 15\text{ ms}$ | `scripts/benchmark-nfr10-sync.ts` |

- **Challenge KPIs (`kpis-and-success-metrics.md`)**: `EvidenceTree` traversal $\le 10\text{ ms}$ (`KPI-C01`), `KeyedMutex` recovery $\le 250\text{ ms}$ (`KPI-C02`), semantic matcher $\le 50\text{ ms}$ (`KPI-C03`), audit log retrieval $\le 15\text{ ms}$ (`KPI-C04`).

---

## S1.3: Scope, Constraints, Data Requirements & Domain Invariants (`INV-01`–`INV-09`)

### Scope & Constraints Summary
- **Baseline In-Scope**: RBAC (`CLIENT`, `FREELANCER`, `REVIEWER`, `ADMIN`), project marketplace, deterministic proposal matching, sequential milestones, SHA-256 deliverable/evidence verification, simulated escrow ledger, human dispute arbitration.
- **Out-of-Scope (Baseline)**: Real banking gateways without `SCOPE-AMD-2026-01` sign-off, legal court enforcement, native mobile apps, autonomous AI arbitration without human review, unlimited video hosting.
- **Technical & Storage Constraints**: SQLite 3 WAL mode (`PRAGMA journal_mode = WAL`, `busy_timeout = 5000`), write transaction $\le 50\text{ ms}$; documented S1 upload specs (`data-requirements-and-constraints.md`: `50 MB` deliverable cap, `2 MB` JSON cap, MIME whitelist `zip`, `pdf`, `txt`, `gzip`, `png`, `jpeg`), while runtime deliverable routes accept JSON metadata (`fileUrl` + `sha256Checksum`) and `/api/contracts/transcribe` enforces a `10 MB` audio cap.

### 9 Formal Domain Invariants (`docs/architecture/domain-invariants.md`)
1. **INV-01 (No Double Allocation)**: A funded contract/milestone cannot be funded twice (`escrowBalance` locked once).
2. **INV-02 (Single-Release Terminality)**: `RELEASED` and `REFUNDED` are absorbing terminal states.
3. **INV-03 (Conservation of Funds)**: Across every `LedgerCoordinator` transaction, $\sum \Delta B_{\text{users}} + \Delta B_{\text{escrow}} = 0$.
4. **INV-04 (Sequential Milestone Progression)**: Milestone $k$ cannot start/fund before milestones $1 \dots k-1$ complete (`RELEASED`/`REFUNDED`) in FR-12 sequential mode.
5. **INV-05 (Strict Server-Side RBAC)**: Role & contract-party authorization is enforced server-side on every request.
6. **INV-06 (Cryptographic Tamper Detection)**: Any 1-bit change in a deliverable or evidence item invalidates its 64-char SHA-256 checksum and Merkle root.
7. **INV-07 (Immutable Append-Only Audit Trail)**: Every state transition appends a chained `AuditLog` record (`prevHash` $\to$ `verificationHash`).
8. **INV-08 (Deterministic Matching Reproducibility)**: Identical project/proposal inputs yield identical `aiMatchScore`.
9. **INV-09 (Bounded Review Window)**: Client review is bounded by `reviewDeadline = submittedAt + 7 days`.

---

## S1.4: Use Cases (`UC-01`–`UC-05`) & Agile User Stories (`US-01`–`US-08`)

- **UC-01: Contract Initiation & Escrow Fund Locking** — Client posts project, Freelancer submits proposal (scored by `HeuristicSemanticMatcher`), Client accepts and locks funds (`AWAITING_DEPOSIT` $\to$ `FUNDED`).
- **UC-02: Milestone Deliverable Submission & Cryptographic Hashing** — Freelancer starts milestone, computes/submits SHA-256 deliverable checksum, initiating 7-day `reviewDeadline`.
- **UC-03: Milestone Verification & Escrow Fund Release** — Client approves (or 7-day Watchdog triggers `REVIEW_TIMEOUT`), releasing escrow atomically to Freelancer and activating the next sequential milestone.
- **UC-04: Dispute Escalation & Evidence-Based Arbitration** — Party raises dispute (`DISPUTED`), both sides submit SHA-256 counter-evidence, Reviewer inspects `EvidenceTree` Merkle root and issues binding `RELEASE_TO_FREELANCER` or `REFUND_TO_CLIENT` ruling.
- **UC-05: Developer Marketplace & Tiered Gigs** — Freelancers publish 3-tier service gigs; Clients browse, filter, and place server-price-verified orders.
- **User Stories (`US-01`–`US-08`)**: Complete Given/When/Then Gherkin acceptance criteria in `docs/requirements/use-cases.md`.

---

## S1.5: Prioritization (MoSCoW) & Ratified Team Decisions

- **MoSCoW Priorities**:
  - **Must Have (P0)**: FR-01, FR-02, FR-03, FR-05, FR-06, FR-07, FR-08; NFR-02, NFR-03, NFR-04, NFR-05, NFR-08.
  - **Should Have (P1)**: FR-04, FR-09, FR-12; NFR-01, NFR-07, NFR-09.
  - **Could Have (P2)**: FR-10, FR-11; NFR-06, NFR-10.
- **Ratified Decisions (`gate-1-team-decisions.md`)**:
  - **D-01**: FR-11 owned primarily by Engine 02 (Darshan), supported by Engine 03 (Purvi).
  - **D-02**: Review timeout SLA standardized to **7 calendar days**.
  - **D-03**: Production external cloud hosting deferred beyond academic evaluation.
