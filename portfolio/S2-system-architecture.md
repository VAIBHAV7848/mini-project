# Stage S2: System Architecture Design (7 Sections)

> **Portal Card (`S2 · GATE 2 — ARCHITECTURE AND INTERFACE DESIGN`)**: System Architecture Design (`0 of 7 sections documented`).
> **Authoritative Sources**: `docs/architecture/architecture.md`, `c4-context.md`, `c4-container.md`, `c4-component.md`, `engine-boundaries.md`, `dependency-map.md`, `s1-s2-traceability.md`, `s2-architecture-review.md`, `performance-architecture.md`, `docs/security/security-model.md`, `docs/decisions/ADR-001`..`ADR-011`.

---

## S2.1: Architectural Style & 5-Layer Monolithic Topology (`ADR-001`, `ADR-002`)

The system adopts a **Modular Monolithic Architecture** built on **Next.js 16 (App Router)**, **React 19**, **TypeScript 5**, **Tailwind CSS 4**, **Zod 4**, **Prisma 5.22**, **SQLite 3 (WAL mode)**, and **Node.js `node:crypto`**. Choosing a modular monolith over distributed microservices avoids cross-network two-phase commit overhead while preserving strict academic modularity across the 4 engines inside a single ACID transaction boundary.

```text
+------------------------------------------------------------------------------+
| 1. PRESENTATION LAYER (Engine 04: src/app/**/page.tsx, src/components/)      |
|    Client · Freelancer · Dispute Reviewer · Admin Dashboards + 5s Poller     |
+--------------------------------------+---------------------------------------+
                                       | HTTPS / JSON + HMAC Cookie
                                       v
+------------------------------------------------------------------------------+
| 2. APPLICATION & TRANSPORT LAYER (src/middleware.ts, src/app/api/*)          |
|    Edge HMAC-SHA256 Gate -> SessionService -> RbacEnforcer -> Zod 4 Schemas  |
+--------------------------------------+---------------------------------------+
                                       | Typed Domain Calls
                                       v
+------------------------------------------------------------------------------+
| 3. DOMAIN ENGINE LAYER (src/core/)                                           |
|    Engine 01 (OS): EscrowFsmValidator, KeyedMutex, WatchdogScheduler         |
|    Engine 02 (DSA/SE): Sha256Hasher, EvidenceTreeManager, Matcher, RAG, RTM  |
|    Engine 03 (DBMS): LedgerCoordinator, ContractManager, AuditLogger, Pay    |
+--------------------------------------+---------------------------------------+
                                       | Prisma Client (prisma.$transaction)
                                       v
+------------------------------------------------------------------------------+
| 4. PERSISTENCE LAYER (src/lib/db.ts, prisma/schema.prisma)                   |
|    Prisma 5.22 ORM + SQLite WAL PRAGMAs + 20 Normalized Models               |
+--------------------------------------+---------------------------------------+
                                       | Disk I/O
                                       v
+------------------------------------------------------------------------------+
| 5. STORAGE & INFRASTRUCTURE LAYER                                            |
|    SQLite 3 WAL DB (prisma/dev.db) + Local / Gateway / Groq / OAuth Adapters |
+------------------------------------------------------------------------------+
```

---

## S2.2: C4 Architecture Views (Context, Container & Component)

### C4 Level 1 — System Context
- **Human Actors**: `CLIENT`, `FREELANCER`, `REVIEWER`, `ADMIN`.
- **External Boundaries**:
  - **GitHub REST API** (`api.github.com`): Optional read-only developer reputation signal (neutral fallback `devScore = 50` if unavailable).
  - **Authentication / AI / Payment Providers (Configured Adapters)**: Supabase Google OAuth (`src/app/api/auth/google`), Groq LLM & Whisper (`src/lib/groq.ts`), Cashfree PG/Payouts (`src/lib/cashfree.ts`, `src/core/engine-03-dbms/payments/cashfree-gateway.ts`), and NPCI UPI deep-link QR generation (`upi-payment-service.ts`).

### C4 Level 2 — Containers
1. **Browser Client SPA** (React 19 + Web Crypto API `crypto.subtle` for client-side SHA-256 hashing + 5-second visibility-aware `StatePoller`).
2. **Next.js 16 Node.js Server Runtime** (Edge `middleware.ts`, 40 API Route Handlers, 4 Core Domain Engines).
3. **Relational Persistence Container** (SQLite 3 WAL database `prisma/dev.db` with `busy_timeout = 5000`; PostgreSQL 15+ schema parity via `prisma/schema.postgresql.prisma`).

### C4 Level 3 — Key Components by Route Group
- `/api/auth/*`: `SessionService`, `auth-service.ts`, Supabase OAuth PKCE handler.
- `/api/projects/*`, `/api/proposals`: `HeuristicSemanticMatcher` (E2), Project/Proposal persistence (E3).
- `/api/contracts/*`: `KeyedMutex` (E1), `EscrowFsmValidator` (E1), `LedgerCoordinator` (E3), `ContractManager` (E3), `RagContractGenerator` (E2), `StatePoller` (E4).
- `/api/disputes/*`: `ContractManager` (E3), `EvidenceTreeManager` (E2), `LedgerCoordinator` (E3).
- `/api/audit-logs`, `/api/rtm`: `AuditLogger.verifyAuditChain()` (E3), `RequirementsTraceabilityMatrix` (E2).

---

## S2.3: Four-Engine Decomposition & Unidirectional DAG (`ADR-003`)

To prevent circular dependencies and cross-team regressions, the S2 architecture (`docs/architecture/dependency-map.md`, `ADR-003`) defines a **unidirectional Acyclic Directed Graph (DAG)**:

$$\text{Level 0: Engine 04 (Web)} \longrightarrow \text{Level 1: Engine 01 (OS)} \longrightarrow \text{Level 2: Engine 02 (DSA/SE)} \longrightarrow \text{Level 3: Engine 03 (DBMS)}$$

- **Engine 04 (`src/core/engine-04-web/`)**: Owns HTTP auth (`SessionService`), role enforcement (`RbacEnforcer`), 5s polling (`StatePoller`), and progress view models (`calculateProjectProgress`).
- **Engine 01 (`src/core/engine-01-os/`)**: Owns state-machine legality (`EscrowFsmValidator`), per-key mutual exclusion (`KeyedMutex`), and timeout scheduling (`WatchdogScheduler`).
- **Engine 02 (`src/core/engine-02-dsa-se/`)**: Owns SHA-256 integrity (`Sha256Hasher`), N-ary Merkle trees (`EvidenceTreeManager`), deterministic matching (`HeuristicSemanticMatcher`), TF-IDF RAG milestone drafting (`VectorSpaceRetriever`, `RagContractGenerator`), and RTM (`RequirementsTraceabilityMatrix`).
- **Engine 03 (`src/core/engine-03-dbms/`)**: Owns financial/contract persistence (`LedgerCoordinator`, `ContractManager`, `AuditLogger`, `payments/*`) and `prisma.$transaction` boundaries.
- *(Implementation reality note: `watchdog.ts` imports `globalAuditLogger` from Engine 03 while Engine 03 modules import `KeyedMutex` from Engine 01, and `contract-manager.ts` imports `globalEvidenceTreeManager` from Engine 02.)*

---

## S2.4: Technology Stack & 4-Tier Data Boundary (`ADR-004`)

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Presentation & Routing** | Next.js 16 App Router, React 19, Tailwind CSS 4, Lucide Icons | Unified SSR/CSR routing, zero separate backend deployment |
| **Validation & Typing** | TypeScript 5 (`strict: true`), Zod 4 | Compile-time + runtime allowlist boundary validation |
| **Cryptography** | Node.js `node:crypto` + Browser Web Crypto API | Zero-dependency FIPS 180-4 SHA-256 & HMAC-SHA256 |
| **ORM & Database** | Prisma 5.22 + SQLite 3 (WAL) / PostgreSQL parity | Type-safe queries, ACID `$transaction`, non-blocking reads |
| **Testing & QA** | Vitest 3, Testing Library, `scripts/verify` | Isolated `test.db` runs, unit/integration/security tests |

Per **ADR-004**, data models are cleanly separated across four tiers: **Domain Entities** (`src/types/index.ts`), **DB Models** (`prisma/schema.prisma`), **API DTOs** (`src/lib/validation/*.ts`), and **UI ViewModels** (`src/core/engine-04-web/project-progress.ts`, `src/lib/dashboard-lifecycle.ts`).

---

## S2.5: Security, Authentication & RBAC Architecture (`ADR-006`, `ADR-008`)

1. **Edge Gate (`src/middleware.ts`)**: Uses Web Crypto API `verifySessionToken` (HMAC-SHA256 + constant-time signature check + `exp` check) on the HTTP-only `escrow_session` cookie for `/dashboard`, `/projects`, `/gigs`, `/disputes`, `/contracts`, `/audit`, `/settings`, `/admin/*`, injecting `x-user-id`, `x-user-role`, and `x-user-email` headers.
2. **Route-Handler Defense (`SessionService` + `RbacEnforcer`)**: Every protected API handler re-validates session tokens via Node `crypto.timingSafeEqual`, checks role permission (`CLIENT`, `FREELANCER`, `REVIEWER`, `ADMIN`), and verifies resource ownership (`enforceContractAccess` ensures caller is `clientId`, `freelancerId`, `REVIEWER`, or `ADMIN`).
3. **Password & Webhook Security**: Passwords hashed with `bcryptjs` (cost factor 10); Cashfree and UPI webhooks enforce HMAC-SHA256 signature verification with a `300s` timestamp replay window, with `WebhookLog` deduplication enforced on Cashfree PG/payout/refund webhooks (`/api/payments/webhook`, `payout-webhook`, `refund-webhook`).

---

## S2.6: S1 $\to$ S2 Architectural Traceability & ADR Catalog (`ADR-001`–`ADR-011`)

- **Extended RTM (`docs/architecture/s1-s2-traceability.md`)**: Maps 100% of `FR-01`–`FR-12` and `NFR-01`–`NFR-10` to exact engines, components, domain entities, invariants (`INV-01`–`INV-09`), API routes, and verification strategies.
- **Architectural Decision Records (`docs/decisions/`)**:
  - `ADR-001`: Modular Monolith over Microservices.
  - `ADR-002`: Next.js 16 + Prisma + SQLite WAL Stack.
  - `ADR-003`: Unidirectional 4-Engine Acyclic DAG.
  - `ADR-004`: 4-Tier Model Separation (Domain, DB, DTO, ViewModel).
  - `ADR-005`: Dual-Guard Concurrency (`KeyedMutex` + DB Atomic Updates).
  - `ADR-006`: Server-Side Signed HMAC Cookie Auth & RBAC.
  - `ADR-007`: SQLite WAL Mode (`journal_mode = WAL`, `busy_timeout = 5000`).
  - `ADR-008`: Zero-Trust Client UI (never trust UI state hiding).
  - `ADR-009`: N-ary `EvidenceTree` with Bottom-Up Merkle Hashing.
  - `ADR-010`: Deterministic Heuristic Proposal Matching (`0.50` Skill + `0.30` Budget + `0.20` Reputation).
  - `ADR-011`: Non-Custodial Cashfree PG/Payouts Sandbox Extension (`PROPOSED` via `SCOPE-AMD-2026-01`).

---

## S2.7: S2 Adversarial Architecture Review & Performance Design

- **Adversarial Review (`docs/architecture/s2-architecture-review.md`, `2026-10-02`)**: Evaluated 8 findings (`0` unresolved Critical, `3` Major resolved, `2` Minor resolved, `3` Observations governed) $\to$ **Approved for Stage S3 Implementation**:
  - `S2-REV-01` (Circular dependency) $\to$ Enforced $E_4 \to E_1 \to E_2 \to E_3$ DAG.
  - `S2-REV-02` (Release vs. Dispute TOCTOU race) $\to$ `KeyedMutex` + transactional state verification.
  - `S2-REV-03` (Polling vs. writer lock contention) $\to$ SQLite WAL + 5s `busy_timeout`.
  - `S2-REV-04` (Non-deterministic matching) $\to$ Deterministic `HeuristicSemanticMatcher`.
  - `S2-REV-05` (Flat evidence rows) $\to$ In-memory N-ary Merkle `EvidenceTree`.
  - `S2-REV-06` (Timer drift in watchdog) $\to$ Absolute `reviewDeadline <= now` query.
  - `S2-REV-07` (Upload path traversal) $\to$ UUID-keyed storage paths / sanitized metadata.
  - `S2-REV-08` (Client UI spoofing) $\to$ 100% server-side `RbacEnforcer`.
- **Performance Architecture (`docs/architecture/performance-architecture.md`)**: Composite B-Tree indexes (`[status, reviewDeadline]`, `[contractId, createdAt]`, `[timestamp desc]`), visibility-aware 5s polling (`StatePoller`), and selective JSON snapshots keep payloads $\le 5\text{ KB}$ and DB reads $\le 15\text{ ms}$.
