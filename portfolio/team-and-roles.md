# Team and Roles (`5C-T07` — 5 Sections)

> Structured for the **Team and roles (0/5)** section of the KLE Technological University 5th Sem Mini Project Portfolio CSE.

---

## Section 1: Team Identity & Project Metadata

- **University**: KLE Technological University (Dr. M. S. Sheshgiri College of Engineering & Technology, Belagavi)
- **Department**: Computer Science & Engineering
- **Team Code**: `5C-T07` (Team 07 · Theme 01)
- **Project Title**: Milestone-Based Escrow & Evidence-Based Dispute Resolution Workflow (**GigaFlow**)
- **Methodology**: Engine-Based Mini-Project Framework with Hybrid SDLC (Waterfall Gate Governance + Iterative/TDD Engine Workstreams)
- **Repository Root**: `/home/nethunter/Desktop/BIG_PROJECT` (note: `AGENTS.md` also cites legacy path `/home/nethunter/Collage/BIG_PROJECT`)

---

## Section 2: Team Roster & Individual Engine Ownership

| Roll No | SRN | Student Name | Assigned Engine | Course / Subject Synthesis | Primary Codebase Scope |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **21** | `02FE24BCS060` | **Vaishnavi Modekar** | **Engine 01 (OS Engine)** — Escrow & State Scheduler | Operating Systems (FSM scheduling, critical sections, mutexes, timer interrupts) | `src/core/engine-01-os/` (`escrow-fsm.ts`, `mutex.ts`, `watchdog.ts`) |
| **18** | `02FE24BCS053` | **Darshan Kittur** | **Engine 02 (DSA & SE Engine)** — Evidence & Quality Assurance | Data Structures & Algorithms + Software Engineering (SHA-256, N-ary Merkle Tree, TF-IDF/Jaccard matching, RTM) | `src/core/engine-02-dsa-se/` (`hasher.ts`, `evidence-tree.ts`, `matcher.ts`, `rag-knowledge-base.ts`, `rag-contract-generator.ts`, `rtm.ts`) |
| **11** | `02FE24BCS022` | **Purvi Sammatshetti** | **Engine 03 (DBMS Engine)** — Transaction Ledger & Contract Manager | Database Management Systems (BCNF schema, ACID `$transaction`, WAL concurrency, hash-chained audit logs) | `prisma/schema.prisma`, `src/core/engine-03-dbms/` (`ledger.ts`, `contract-manager.ts`, `audit-logger.ts`, `payments/*`) |
| **04** | `02FE24BCS013` | **Vaibhav Chavanpatil** | **Engine 04 (Web Technologies Engine)** — Role-Based Workflow Dashboard | Web Technologies, Computer Networks & HCI (Next.js 16 App Router, React 19, RBAC, HMAC sessions, 5s polling) | `src/core/engine-04-web/` (`rbac.ts`, `session.ts`, `poller.ts`, `project-progress.ts`), `src/middleware.ts`, `src/app/`, `src/components/` |

---

## Section 3: Requirements & Use-Case Responsibility Matrix

| Member | Owned Functional Requirements | Owned NFRs | Supported Use Cases |
| :--- | :--- | :--- | :--- |
| **Vaishnavi Modekar (E1)** | **FR-01** (Escrow Fund Locking), **FR-02** (Milestone State Tracking & FSM), **FR-12** (Contract Lifecycle & 7-Day Watchdog) | **NFR-05** (FSM Determinism & MTTR $\le 5\text{s}$) | UC-01, UC-02, UC-03 |
| **Darshan Kittur (E2)** | **FR-03** (SHA-256 Checksums), **FR-04** (N-ary Merkle `EvidenceTree`), **FR-11 Primary** (Semantic Proposal Matcher per Decision D-01) | **NFR-03** (Data Integrity), **NFR-07** (Modularity & 100% RTM) | UC-01, UC-02, UC-04, UC-05 |
| **Purvi Sammatshetti (E3)** | **FR-05** (ACID Payment Ledger), **FR-06** (Append-Only Hash-Chained Audit Log), **FR-11 Supporting** (DB persistence) | **NFR-08** (Zero Balance Drift), **NFR-09** (Auditability) | UC-01, UC-02, UC-03, UC-04 |
| **Vaibhav Chavanpatil (E4)** | **FR-07** (Multi-Role Dashboards), **FR-08** (Server-Side RBAC & Auth), **FR-09** (Dispute Submission & Gig Workflow), **FR-10** (5s State Poller) | **NFR-02** (Security/RBAC), **NFR-04** (Zod Validation), **NFR-06** (Responsiveness), **NFR-10** (5s Sync) | UC-01, UC-02, UC-03, UC-04, UC-05 |

---

## Section 4: Inter-Engine Collaboration & Boundary Governance

To guarantee clean team modularity and prevent merge conflicts, the S2 architecture (`docs/architecture/dependency-map.md`, `ADR-003`) specifies a **unidirectional Acyclic Directed Graph (DAG)**:

$$\text{Level 0: Engine 04 (Web/UI)} \longrightarrow \text{Level 1: Engine 01 (OS FSM)} \longrightarrow \text{Level 2: Engine 02 (DSA/SE)} \longrightarrow \text{Level 3: Engine 03 (DBMS)}$$

- **Engine 04** delegates core escrow, milestone, and dispute lifecycle mutations through `SessionService` + `RbacEnforcer` + Zod 4 schemas into Engines 01–03 (while catalog CRUD in `/api/projects`, `/api/gigs`, `/api/orders` and sequential wallet funding in `/api/contracts/[id]/fund-from-wallet` execute `prisma.*` operations directly inside route handlers).
- **Engine 01** validates legal FSM transitions (`EscrowFsmValidator`) and acquires `KeyedMutex` locks before state changes.
- **Engine 02** performs cryptographic/algorithmic work (`Sha256Hasher`, `EvidenceTreeManager`, `HeuristicSemanticMatcher`, `RagContractGenerator`) without owning financial balances.
- **Engine 03** owns persistent ledger & contract coordination (`LedgerCoordinator`, `ContractManager`, `AuditLogger`), guaranteeing $\sum \Delta B = 0$ inside `prisma.$transaction`.
- *(Runtime boundary note: in code, `src/core/engine-01-os/watchdog.ts` imports `globalAuditLogger` from Engine 03 while Engine 03 imports `KeyedMutex` from Engine 01, and `contract-manager.ts` invokes Engine 02 `globalEvidenceTreeManager`.)*

---

## Section 5: Team Governance, Decision Protocol & Risk Ownership

### Ratified Team Decisions (`docs/requirements/gate-1-team-decisions.md`)
- **D-01 (2026-10-02)**: **FR-11** (AI Semantic Matcher) Primary Owner = **Darshan Kittur (Engine 02)**; Supporting Persistence = **Purvi Sammatshetti (Engine 03)**.
- **D-02 (2026-10-02)**: Default client review timeout window = **7 calendar days** (`reviewDeadline = submittedAt + 7 days`), enforced by Engine 01 `WatchdogScheduler`.
- **D-03 (Deferred)**: External production cloud hosting deferred until post-academic validation (local SQLite WAL mode + localhost/Vercel packaging).

### Initial Risk Ownership (`docs/requirements/project-scope.md` §3 — Rotated Independently of Engines)
- **Vaibhav Chavanpatil**: `R1` (Milestone acceptance criteria ambiguity), `R5` (Team schedule/illness conflicts).
- **Darshan Kittur**: `R2` (FSM deadlock during dispute review), `R6` (Database migration schema inconsistency).
- **Purvi Sammatshetti**: `R3` (Evidence upload tampering/loss), `R7` (Scope creep into real banking gateways).
- **Vaishnavi Modekar**: `R4` (Unauthorized access to escrow/dispute actions), `R8` (Responsive UI defects).
