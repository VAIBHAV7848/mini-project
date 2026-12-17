# AI Mentor & Viva Quick-Recall Study Sheet (`5C-T07`)

> **Purpose**: Concise, side-by-side key talking points and short oral-style cues for answering **KLE 5th Sem AI Mentor** and viva questions in your own words (`02fe24bcs013@kletech.ac.in`, Engine 04 — Vaibhav Chavanpatil).

---

## 1. S0–S1: Problem Need, Scope & Requirements Cues

- **Core Problem & Objective**: Freelance contracting suffers from payment uncertainty, unclear milestone criteria, and scattered dispute evidence. **GigaFlow** solves this by combining upfront milestone escrow, SHA-256 deliverable checksums, and structured human arbitration with an append-only audit trail.
- **Why Escrow + Milestones (not lump-sum invoicing)**: Direct invoicing puts 100% risk on one party; splitting contracts into sequential milestones (`Pending` $\to$ `In Progress` $\to$ `Released`) bounds financial blast radius and ensures incremental verification before releasing funds.
- **Baseline Scope Boundaries (Preventing Creep)**: Baseline excludes real bank gateways, legal court contracts, native mobile apps, autonomous AI verdicts, unlimited video storage, and tax/ERP accounting (`SCOPE-AMD-2026-01` is tracked separately as a proposed Cashfree/UPI extension).
- **Requirements & Traceability (`FR-01`–`FR-12`, `NFR-01`–`NFR-10`)**: Every S0 stakeholder need maps through Functional Requirements (`FR`), Use Cases (`UC-01`–`UC-05`), Acceptance Criteria, Owning Engine (`E1`–`E4`), and Vitest/benchmark verification in the RTM (`/rtm`).
- **Ratified Team Decisions (`D-01`–`D-03`)**: `D-01` assigns `FR-11` primary ownership to Engine 02 (Darshan) with Engine 03 supporting; `D-02` fixes the client review timeout SLA at **7 calendar days**; `D-03` defers external cloud hosting beyond the academic phase.

---

## 2. S2: Architecture, 4-Engine Split & Design Trade-Offs

- **Why 4 Engines instead of generic MVC**: KLE's Hybrid SDLC maps each module to a core CS course so every teammate owns an independently testable subsystem: **E1 (OS)** Vaishnavi, **E2 (DSA/SE)** Darshan, **E3 (DBMS)** Purvi, **E4 (Web)** Vaibhav.
- **Why Modular Monolith (Next.js 16 App Router)**: Sharing TypeScript types and Zod 4 schemas between React 19 UI and Route Handlers prevents API drift, avoids cross-service two-phase commits, and keeps every escrow transfer inside one SQLite/Prisma ACID boundary.
- **Engine Dependency Rules**: S2 architecture (`dependency-map.md`, `ADR-003`) specifies a unidirectional DAG ($E_4 \to E_1 \to E_2 \to E_3$); note in runtime code `watchdog.ts` calls `globalAuditLogger` while Engine 03 calls `KeyedMutex`, and `contract-manager.ts` invokes `globalEvidenceTreeManager`.
- **Why 5-Second Polling instead of WebSockets**: Milestone transitions happen minutes or days apart on explicit user clicks, so stateless `GET /api/contracts/[id]/milestones` polling (`StatePoller` with `document.visibilityState` pause) keeps payloads tiny (`~1.3 KB`) without persistent socket memory overhead.
- **Why Human Arbitration (while using AI for Matching/Drafting)**: `HeuristicSemanticMatcher` (`0.50` Skill + `0.30` Budget + `0.20` DevScore) and TF-IDF RAG milestone drafting assist discovery/scoping, whereas binding fund rulings require accountable human `REVIEWER` judgment over verified `EvidenceTree` proofs.

---

## 3. S3: Data Model, APIs & ACID Transactions Cues

- **Data Model (`prisma/schema.prisma`)**: Expanded from the 10 core S1 entities to **20 normalized models** (`12` core escrow/dispute/marketplace/audit tables + `8` payment/settlement/refund/webhook/idempotency tables), plus a standalone 8-table PostgreSQL reference (`postgres_freelance_ledger.sql`).
- **BCNF & Integrity Keys**: Single-attribute UUID PKs eliminate partial/transitive dependencies; natural unique keys enforce 1 proposal per freelancer/project `(projectId, freelancerId)`, 1:1 `Contract -> Project`, unique `(contractId, sequenceOrder)`, 1:1 `Deliverable`/`Dispute -> Milestone`, and global single-use `upiUtr`.
- **API & Error Contracts**: **40 API Route Handlers** validate inputs with Zod 4 and return structured domain error statuses (`400` validation/illegal FSM jump, `401` invalid HMAC token, `403` RBAC/ownership violation, `404` missing resource, `409` mutex/double-allocation/duplicate UTR, `422` insufficient funds/tampered evidence).
- **ACID Double-Entry Ledger (`LedgerCoordinator`)**: Every deposit, milestone release, and refund runs inside `prisma.$transaction` under a `KeyedMutex`, updating dual INR float + integer paise fields so $\sum \Delta B_{\text{users}} + \Delta B_{\text{escrow}} = 0$ and crashes roll back atomically.
- **SQLite WAL & External Calls**: `PRAGMA journal_mode = WAL` + `busy_timeout = 5000` let 5-second read polling run concurrently without writer lock errors; in `SettlementService`/`DisputeRefundService`, external Cashfree HTTP calls stay outside DB transactions.

---

## 4. S4: Algorithms, FSM & Boundary Cases Cues

- **Escrow Finite State Machine (`EscrowFsmValidator`)**: Models OS process lifecycle across **25 explicit transition rules** (`AWAITING_DEPOSIT` $\to$ `FUNDED` $\to$ `IN_PROGRESS` $\to$ `SUBMITTED` $\to$ `UNDER_REVIEW` $\to$ `APPROVED` $\to$ `RELEASED`, plus `REVIEW_TIMEOUT`, `SETTLING`, `DISPUTED`, `REFUND_PENDING`, `REFUNDED`), treating `RELEASED` and `REFUNDED` as immutable terminal states.
- **Concurrency & 7-Day Watchdog (`KeyedMutex`, `WatchdogScheduler`)**: FIFO promise-queue `KeyedMutex` (5s default acquire timeout, self-healing release on timeout) serializes concurrent clicks; the watchdog queries `reviewDeadline <= now` (avoiding timer drift) and re-checks state inside the mutex before moving overdue milestones to `REVIEW_TIMEOUT`.
- **SHA-256 & Merkle `EvidenceTree` (`Sha256Hasher`, `EvidenceTreeManager`)**: Deliverables/exhibits are hashed in browser (`crypto.subtle`) and server (`node:crypto`, timing-safe `timingSafeEqual`). Dispute items form a sorted N-ary Merkle tree ($O(V + E)$ verification, `tamperedNodeIds` localization, and inclusion proofs).
- **Deterministic Matching & Offline-Safe RAG**: `HeuristicSemanticMatcher` uses exact Jaccard tag overlap + triangular budget fit (`0.5x`–`1.5x`) + `devScore` for 100% reproducible rankings; `VectorSpaceRetriever` (9 corpus docs, L2 cosine) + `RagContractGenerator` redact PII and fall back deterministically if `GROQ_API_KEY` is absent.
- **Key Edge Cases**: Double-funding throws `409 DoubleAllocationError`; zero skill union safely returns `0`; `resolveDispute` transfers escrow *before* marking the dispute `RESOLVED`; and known runtime gaps (like `ContractManager` allowing direct `FUNDED -> SUBMITTED`) are explicitly tracked for viva honesty.

---

## 5. S5: Implementation, Vaibhav's Engine 04 (`02FE24BCS013`) & Verification Cues

- **Your Role (Engine 04 — Vaibhav Chavanpatil)**: You own `FR-07` (role-tailored UI across `/dashboard`, `/projects`, `/gigs`, `/contracts`, `/disputes`, `/audit`, `/admin/finance`), `FR-08` (Edge `middleware.ts` + `SessionService` HMAC-SHA256 cookies + `RbacEnforcer` server checks), `FR-09` (dispute & evidence forms), and `FR-10` (5-second `StatePoller` + `MilestoneFsmGraph`).
- **Why Client-Side UI Hiding Cannot Bypass RBAC**: UI navigation filtering in `AppShell` is purely UX; every API handler verifies the signed `escrow_session` cookie with `crypto.timingSafeEqual`, validates role permissions, and checks `enforceContractAccess` (caller must be contract `clientId`, `freelancerId`, `REVIEWER`, or `ADMIN`).
- **Workstreams & Traceable Commits**: Built bottom-up (`WS1` tooling $\to$ `WS2` Prisma/SQLite $\to$ `WS3` E1–E3 parallel $\to$ `WS4` E4 web $\to$ `WS5` verification) through atomic Conventional Commits (`613fdf5` paise/WAL, `0d0c2d4` security hardening, `9ef3840` RAG, `aa4aea2` Whisper, `2ced186` test isolation).
- **Verification Evidence (`tests/`, `scripts/verify`)**: `tests/` uses isolated `test.db` (`fileParallelism: false`) with **39 test files** (`286` static `it`/`test` cases — updated from the early Gate 2 baseline of `14` files / `75` tests), alongside NFR benchmarks (`performance-results.md`: $P_{95} \le 74.07\text{ ms}$ load, $\le 3.42\text{ ms}$ on 100k audit rows) and `./scripts/verify` (bootstrap, lint, security-check, doc presence).
- **Important Viva Honesty Notes**: Be ready to clarify that `SettlementService` and `DisputeRefundService` are tested Engine 03 modules not yet wired into live routes, `rtm.ts` FR numbering differs slightly from `functional-requirements.md`, and `npm test` should be run after finalizing uncommitted UI edits.

---

## 6. 10-Second Type-It-Yourself Micro-Cues (`S2`–`S5` & Engine 04)

- **S2 (Architecture & 4 Engines)**: `5C-T07` (`GigaFlow`) uses a Next.js 16 modular monolith with 4 course-mapped engines—OS (E1), DSA/SE (E2), DBMS (E3), Web (E4)—sharing one ACID boundary and a unidirectional S2 DAG ($E_4 \to E_1 \to E_2 \to E_3$).
- **S2 (Polling & Human Arbitration)**: `StatePoller` polls `/api/contracts/[id]/milestones` every 5s (`~1.31 KB`, pauses when hidden) to avoid socket overhead; AI assists discovery/drafting while binding dispute verdicts belong strictly to human `REVIEWER` actors.
- **S3 (20 Models, BCNF & 40 Routes)**: `prisma/schema.prisma` normalizes 20 BCNF models with UUID PKs, `onDelete: Restrict`, and unique `(projectId, freelancerId)`, `(contractId, sequenceOrder)`, and `upiUtr`; 40 Zod-validated routes return structured `400`/`401`/`403`/`409`/`422` envelopes.
- **S3 (ACID Ledger & WAL)**: `LedgerCoordinator` runs deposits, releases, and refunds inside `prisma.$transaction` under `KeyedMutex` (updating float + integer paise with $\sum \Delta B = 0$), while SQLite WAL prevents read blocking and external Cashfree calls stay outside DB locks.
- **S4 (25-Rule FSM, Mutex & Watchdog)**: `EscrowFsmValidator` enforces 25 transitions to terminal `RELEASED`/`REFUNDED`; FIFO `KeyedMutex` (5s timeout) serializes concurrent clicks, and `WatchdogScheduler` queries `reviewDeadline <= now` before setting `REVIEW_TIMEOUT`.
- **S4 (SHA-256, Merkle Tree & Edge Cases)**: Deliverables hash via Web Crypto / `timingSafeEqual` and form an $O(V+E)$ N-ary Merkle `EvidenceTree`; double-funding throws `409`, empty skill unions score `0`, and `resolveDispute` transfers funds before marking `RESOLVED`.
- **S5 / Engine 04 (`02FE24BCS013`)**: Built role-tailored dashboards (`FR-07`), Edge/API HMAC-SHA256 RBAC + `enforceContractAccess` (`FR-08`), dispute/gig UI (`FR-09`), and 5s poller + `MilestoneFsmGraph` (`FR-10`) across 12 pages and 32 components.
- **S5 (Commits & Verification)**: Built bottom-up (`WS1`–`WS5`) via atomic Conventional Commits (`613fdf5`, `0d0c2d4`, `9ef3840`, `2ced186`), verified by 39 test files (286 static cases) in isolated `test.db`, `./scripts/verify`, and $P_{95} \le 74.07\text{ ms}$ benchmarks.

