# Stage S0: Problem Definition and Need Identification (6 Sections)

> **Authoritative Sources**: `docs/source-material/Mini_Project_Gate_0_details_FILLED.docx`, `docs/requirements/project-scope.md`, `docs/requirements/GATE-1-PACKAGE.md`, `docs/requirements/team-project-overview.md`.
> *(Portal status from screenshot: `6/6` completed — archived here for completeness and continuity into S1–S5.)*

---

## S0.1: Problem Identification & Supporting Evidence

### Five Core Problems in Freelance Contracting
1. **Unclear Requirements**: Milestones lack structured acceptance checklists, causing frequent rework.
2. **Delayed Deliverables**: Absence of structured milestone deadlines and review SLA enforcement leads to stalled projects.
3. **Payment Uncertainty**: Freelancers risk non-payment after delivering work; clients risk paying upfront without verifiable quality guarantees.
4. **Client–Freelancer Disputes**: Conflicts over completeness and scope lack objective, reproducible verification criteria.
5. **Lack of Centralized Evidence**: Deliverables, test logs, and approvals are scattered across external drives, chats, and emails without tamper-evident integrity checks.

### Empirical Evidence Cited
- **Platform Support Analysis (Upwork/Fiverr)**: Over 50% of freelance support tickets involve payment delays, scope ambiguity, or deliverable quality disagreements.
- **PayPal Freelance Insights**: 58% of surveyed freelancers experienced payment uncertainty or delayed invoice approvals.
- **KLE Departmental Survey**: Informal survey of 20+ student developers/clients highlighted lack of milestone tracking, scattered evidence, and opaque arbitration.

---

## S0.2: Stakeholder Analysis

| Stakeholder | Category | Role in Workflow | Influence |
| :--- | :--- | :--- | :---: |
| **Client** | Primary | Posts projects, selects proposals, funds milestone escrow, reviews deliverables, approves/releases or raises disputes | High |
| **Freelancer** | Primary | Browses projects/gigs, submits proposals, executes milestones, uploads SHA-256 hashed deliverables, receives payouts | High |
| **Escrow Officer / System** | Primary | Locks, holds, tracks, and releases/refunds escrow balances strictly per FSM state rules | High |
| **Dispute Reviewer** | Primary | Neutral human arbiter inspecting `EvidenceTree` Merkle proofs and issuing binding `RELEASE` or `REFUND` rulings | High |
| **Project Manager** | Secondary | Monitors milestone velocity, schedule adherence, and deliverable completeness | Medium |
| **Admin / Auditor** | Secondary | Verifies append-only hash-chained `AuditLog`, oversees UPI deposit/settlement verification, enforces system governance | Medium |
| **End Users / Beneficiaries** | Secondary | Indirect consumers of software artifacts delivered through the platform | Low |

---

## S0.3: AS-IS Workflow & Bottleneck Analysis

### 7-Step Legacy (AS-IS) Workflow
1. **Project Posting**: Free-text description without structured skill tags or measurable milestone gates.
2. **Proposal & Selection**: Manual bidding without deterministic skill/budget matching.
3. **Informal Milestone Creation**: Verbal or ad-hoc agreements without atomic fund locking.
4. **Work & Submission**: Files shared over external links (Google Drive/email) without cryptographic checksums.
5. **Review & Payment**: Unbounded client review time; manual payment transfers causing prolonged delays or withholding.
6. **Dispute Escalation**: Generic customer-support ticket with fragmented screenshots.
7. **Arbitration**: Subjective manual support decision with no formal evidence tree or immutable audit trail.

### Six Identified Bottlenecks
1. Requirement ambiguity (estimated ~45% milestone rework).
2. Untracked milestone deadlines and missing review timeouts.
3. Subjective deliverable quality assessments.
4. Client review and payment latency.
5. Evidence fragmentation across third-party tools.
6. Lack of formal role-segregated arbitration and audit logging.

---

## S0.4: Problem Statement & Measurable Project Objectives

### Verbatim Problem Statement (`Mini_Project_Gate_0_details_FILLED.docx`, Step 4)
> *"Existing freelance platforms lack a structured milestone-based escrow mechanism, centralized evidence management, and a transparent dispute resolution workflow, resulting in unclear requirements, missed deadlines, payment uncertainty, and unresolvable client-freelancer conflicts. This project develops a web-based system titled 'Milestone-Based Escrow & Evidence-Based Dispute Resolution Workflow' that integrates milestone-based simulated escrow, verifiable evidence submission, role-based multi-tier arbitration, and complete audit history tracking to ensure a safe, fair, and transparent collaboration workflow for both clients and freelancers."*

### Five Measurable Objectives
1. **Milestone-Based Project Tracking Module**: Track milestones sequentially (`Pending` / `In Progress` / `Completed` / `Disputed`) with explicit deadlines.
2. **Simulated Escrow Engine**: Atomically lock funds on contract initiation and enforce deterministic state-controlled release/refund transitions.
3. **Evidence Management System**: Centralize deliverable submissions and dispute exhibits with SHA-256 cryptographic checksums and hierarchical tree indexing.
4. **Multi-Role Evidence-Based Dispute Resolution Workflow**: Support counter-evidence submission and binding human Dispute Reviewer rulings.
5. **RBAC & Immutable Audit Logging**: Enforce role-based access control across Client, Freelancer, Reviewer, and Admin with hash-chained audit history.

---

## S0.5: Baseline Scope, Assumptions & Constraints

- **In-Scope (Baseline)**: User RBAC (`CLIENT`, `FREELANCER`, `REVIEWER`, `ADMIN`), project posting, proposal bidding with deterministic matching, sequential milestone tracking, SHA-256 deliverable & dispute evidence management, simulated escrow lock/release/refund, human dispute arbitration, hash-chained audit logs.
- **Out-of-Scope (Baseline)**: Real production banking/card settlements without formal amendment, legally binding court contracts, native iOS/Android mobile apps, autonomous AI arbitration replacing human reviewers, unlimited video hosting, corporate tax/ERP accounting.
  - *Amendment Note*: `docs/requirements/scope-amendment-real-payments.md` (`SCOPE-AMD-2026-01`, `PROPOSED`) documents Cashfree PG/Payouts sandbox & manual UPI reconciliation extension in integer paise.
- **Project Constraints**:
  - **Timeline**: 15-week academic semester schedule.
  - **Team**: 4 CSE undergraduates (Team 07).
  - **Budget**: Zero commercial budget (100% open-source stack: Next.js, TypeScript, Prisma, SQLite).
  - **Hardware**: Standard Ubuntu 24.04 LTS lab machines (8–16 GB RAM).

---

## S0.6: Feasibility Study & Initial Risk Register (`R1`–`R8`)

- **Feasibility Verdict**: **GO** across Technical (Next.js/Prisma/SQLite/Node Crypto), Operational (4-role dashboard), Schedule (15-week phased workstreams), and Resource (zero-cost OSS) dimensions.
- **Initial Risk Register**:
  - **R1**: Milestone acceptance criteria ambiguity (Owner: Vaibhav) $\to$ Mandatory structured checklists & RAG drafting templates.
  - **R2**: FSM deadlock during dispute review (Owner: Darshan) $\to$ Strict `KeyedMutex` + 7-day timeout watchdog + terminal state guards.
  - **R3**: Evidence upload tampering/loss (Owner: Purvi) $\to$ Mandatory 64-char SHA-256 checksums + Merkle `EvidenceTree` verification.
  - **R4**: Unauthorized access to escrow/dispute actions (Owner: Vaishnavi) $\to$ 100% server-side RBAC + HMAC-SHA256 session cookies.
  - **R5**: Team illness/schedule conflicts (Owner: Vaibhav) $\to$ Independent 4-engine decomposition.
  - **R6**: Database migration inconsistency (Owner: Darshan) $\to$ Authoritative `prisma/schema.prisma` + versioned migrations.
  - **R7**: Scope creep into real banking compliance (Owner: Purvi) $\to$ Strict baseline boundary + gated `SCOPE-AMD-2026-01`.
  - **R8**: Responsive UI defects (Owner: Vaishnavi) $\to$ Tailwind CSS 4 responsive grid (`360px`–`1920px`) + Vitest component tests.
