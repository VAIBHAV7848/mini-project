# Stage S3: Data Model and API Design (6 Sections)

> **Portal Card (`S3 · GATE 2 — ARCHITECTURE AND INTERFACE DESIGN`)**: *"Design the data model, keys and integrity constraints, and specify APIs, error behaviour and transactions."* (`0 of 6 sections documented`).
> **Authoritative Sources**: `prisma/schema.prisma`, `postgres_freelance_ledger.sql`, `docs/database/*`, `docs/api/*`, `src/app/api/**`, `src/lib/errors.ts`, `src/core/engine-03-dbms/*`.

---

## S3.1: Relational Data Model (20 Prisma Models + Legacy PostgreSQL Reference)

The authoritative runtime schema in `prisma/schema.prisma` (`sqlite`, with identical `12 + 8 = 20` models mirrored in `prisma/schema.postgresql.prisma`) expands the 10 core domain entities into 20 normalized tables supporting escrow, disputes, marketplace gigs, hash-chained audit logs, and dual-rail INR payments:

### Core Escrow, Marketplace & Governance Models (12)
1. **`User` (`users`)**: `id` (UUID PK), `email` (UNIQUE), `passwordHash`, `name`, `role` (`CLIENT | FREELANCER | REVIEWER | ADMIN`), `balance` (`Float`), `balancePaise` (`Int`), `githubProfile?`, `devScore` (`Int`, default `50`), timestamps.
2. **`Project` (`projects`)**: `id` (PK), `clientId` (FK $\to$ `users`), `title`, `description`, `budget` (`Float`), `budgetPaise` (`Int`), `skillTags` (JSON string), `status` (`OPEN | IN_PROGRESS | COMPLETED | CANCELLED`), timestamps.
3. **`Proposal` (`proposals`)**: `id` (PK), `projectId` (FK $\to$ `projects`, `CASCADE`), `freelancerId` (FK $\to$ `users`), `bidAmount`, `bidAmountPaise`, `coverLetter`, `aiMatchScore`, `status` (`PENDING | ACCEPTED | REJECTED`), `createdAt`.
4. **`Contract` (`contracts`)**: `id` (PK), `projectId` (UNIQUE FK $\to$ `projects`), `clientId` (FK $\to$ `users`), `freelancerId` (FK $\to$ `users`), `totalAmount`, `totalAmountPaise`, `escrowBalance`, `escrowBalancePaise`, `status` (default `AWAITING_DEPOSIT`), timestamps.
5. **`Milestone` (`milestones`)**: `id` (PK), `contractId` (FK $\to$ `contracts`), `title`, `description`, `amount`, `amountPaise`, `sequenceOrder` (`Int`), `status` (default `PENDING`), `dueDate`, `reviewDeadline?`, timestamps.
6. **`Deliverable` (`deliverables`)**: `id` (PK), `milestoneId` (UNIQUE FK $\to$ `milestones`), `fileName`, `fileUrl`, `sha256Checksum` (64-char hex), `submissionNotes?`, `submittedAt`.
7. **`Dispute` (`disputes`)**: `id` (PK), `milestoneId` (UNIQUE FK $\to$ `milestones`), `raisedById` (FK $\to$ `users`), `reviewerId?` (FK $\to$ `users`), `reason`, `status` (`OPEN | UNDER_REVIEW | RESOLVED | REJECTED`), `ruling?`, `rulingNotes?`, `createdAt`, `resolvedAt?`.
8. **`DisputeEvidence` (`dispute_evidence`)**: `id` (PK), `disputeId` (FK $\to$ `disputes`, `CASCADE`), `submittedById` (FK $\to$ `users`), `fileUrl`, `sha256Checksum`, `description`, `submittedAt`.
9. **`EscrowTransaction` (`escrow_transactions`)**: `id` (PK), `contractId?`, `milestoneId?`, `fromUserId?`, `toUserId?` (`NULL` = escrow pool / external rail), `amount`, `amountPaise`, `type` (`DEPOSIT | LOCK | RELEASE | REFUND`), `status` (`PENDING | COMPLETED | FAILED`), `providerPaymentId?` (UNIQUE), `createdAt`.
10. **`AuditLog` (`audit_logs`)**: `id` (PK), `actorId`, `entityName`, `entityId`, `action`, `previousState?`, `newState`, `prevHash` (default `GENESIS`), `verificationHash`, `timestamp`.
11. **`Gig` (`gigs`)** & 12. **`Order` (`orders`)**: 3-tier freelancer service catalog (`tiers` JSON string) and client service orders (`tierName`, `amount`, `status`).

### Payment, Reconciliation & Idempotency Models (8)
13. **`Payment` (`payments`)**: `WALLET_TOPUP | CONTRACT_ESCROW`, `provider` (`UPI | CASHFREE`), `amountPaise`, unique `providerOrderId`, `idempotencyKey`, `upiOrderId`, `upiUtr`.
14. **`PaymentEvent` (`payment_events`)**: Gateway/UPI event audit trail (`Cascade` on `paymentId`).
15. **`WebhookLog` (`webhook_logs`)**: Raw webhook payload, `signature`, `isValid`, `processed` deduplication.
16. **`SettlementTransfer` (`settlement_transfers`)**: Freelancer disbursement records (`grossAmountPaise`, `platformFeePaise`, `netDisbursedPaise`, unique `idempotencyKey` & `gatewayTransferId`, `payoutMode`, `retryCount`, `nextRetryAt`).
17. **`Refund` (`refunds`)**: Refund tracking (`paymentId`, `contractId`, `milestoneId?`, unique `providerRefundId`, `amountPaise`).
18. **`PaymentReconciliation` (`payment_reconciliations`)**: Period rollups (`totalCollectedPaise`, `totalSettledPaise`, `totalRefundedPaise`, `discrepancyPaise`).
19. **`IdempotencyRecord` (`idempotency_records`)**: Request key deduplication with `expiresAt`.
20. **`VendorPayoutProfile` (`vendor_payout_profiles`)**: Unique `userId` and `beneficiaryId` (`vpa`, `accountNumberMasked`, `ifsc`, `status`).

*(Standalone SQL reference: `postgres_freelance_ledger.sql` defines an 8-table PostgreSQL 15+ schema with 6 ENUMs and stored procedure `approve_and_release_payment` using `FOR UPDATE` row locks.)*

---

## S3.2: Keys, Composite Indexes, Integrity Constraints & BCNF Proof

### Primary, Unique & Foreign Keys
- **UUID Primary Keys**: Every model uses single-column surrogate UUIDs (or `idempotency_records.key`), eliminating composite-key partial dependencies.
- **Unique Natural Keys**:
  - `users(email)`
  - `proposals(project_id, freelancer_id)` (1 active proposal per freelancer per project)
  - `contracts(project_id)` (1:1 accepted project-to-contract)
  - `milestones(contract_id, sequence_order)` (strict deterministic milestone sequence)
  - `deliverables(milestone_id)` & `disputes(milestone_id)` (1:1 per milestone)
  - `payments(upi_utr)`, `payments(provider_order_id)`, `payments(idempotency_key)`, `escrow_transactions(provider_payment_id)` (anti-replay / single-use UTR)
  - `settlement_transfers(idempotency_key)` & `settlement_transfers(gateway_transfer_id)`
- **Referential Integrity**: `onDelete: Restrict` on financial/contractual entities (`User`, `Contract`, `Milestone`, `Deliverable`, `Dispute`, `EscrowTransaction`, `Payment`, `SettlementTransfer`, `Refund`) prevents accidental orphan deletion of accounting records; `Cascade` is permitted only on `Proposal -> Project`, `DisputeEvidence -> Dispute`, and `PaymentEvent -> Payment`.

### Performance Indexes
- `projects(status, createdAt desc)`, `proposals(projectId, aiMatchScore desc)` (matcher ranking)
- `milestones(status, reviewDeadline)` (Engine 01 Watchdog sweep)
- `escrow_transactions(contractId, createdAt)` (ledger history)
- `audit_logs(entityName, entityId)` & `audit_logs(timestamp desc)` (NFR-09 audit inspection)

### BCNF Verification (`docs/database/schema.md` §3)
- **1NF/2NF/3NF**: Single-attribute PKs eliminate partial and transitive non-prime dependencies.
- **BCNF**: Every non-trivial functional dependency $X \to Y$ has a superkey on the left-hand side (`id`, `email`, `(projectId, freelancerId)`, `(contractId, sequenceOrder)`, `milestoneId`, `projectId`).
- **Practical Implementation Notes**: `projects.skillTags` and `gigs.tiers` store JSON strings for SQLite simplicity; `balance`/`amount` Float columns coexist with `balancePaise`/`amountPaise` Int columns; range/enum/self-dealing checks and `AuditLog` append-only immutability are enforced in Zod/TypeScript (`LedgerCoordinator`, `AuditLogger`) rather than SQLite `CHECK` DDL in `prisma/schema.prisma`.

---

## S3.3: REST API Specification (40 Route Handlers & Core Contract Protocol)

### 1. Authentication (`/api/auth/*`)
- `POST /api/auth/login` (Public): `{ email, password(>=8) }` $\to$ sets `escrow_session` cookie + `{ token, user }`.
- `POST /api/auth/logout` (Public): Clears session cookie.
- `GET /api/auth/session` (Auth): Returns current authenticated user profile & wallet balance.
- `GET /api/auth/google`, `GET /api/auth/callback`, `POST /api/auth/oauth-callback` (Public): Supabase Google OAuth PKCE flow + interactive first-login role selection.

### 2. Marketplace & Proposals (`/api/projects`, `/api/proposals`, `/api/gigs`, `/api/orders`)
- `GET /api/projects`, `GET /api/projects/[id]` (Public) · `POST /api/projects` (`CLIENT | ADMIN`).
- `GET /api/proposals?projectId=` (Auth-scoped) · `POST /api/proposals` (`FREELANCER | ADMIN`, invokes Engine 02 `HeuristicSemanticMatcher`).
- `GET /api/gigs`, `GET /api/gigs/[id]` (Public, paginated `limit<=100`) · `POST /api/gigs` (`FREELANCER | ADMIN`).
- `GET /api/orders` (Auth-scoped) · `POST /api/orders` (`CLIENT | ADMIN`, validates tier & server-side price).

### 3. Contracts, Milestones, RAG & Voice (`/api/contracts/*`)
- `GET /api/contracts` (Auth-scoped to contract parties / `REVIEWER` / `ADMIN`).
- `POST /api/contracts`: Dual-mode endpoint:
  - **Contract Formation (`CLIENT | ADMIN`)**: `formContractSchema { proposalId, transcriptHash?(64 hex), milestones[] }` $\to$ `201` Contract + Milestones.
  - **Core Contract Action Protocol (`action` present)**: `DEPOSIT`, `START_WORK`, `SUBMIT_DELIVERABLE`, `APPROVE_MILESTONE`, `RELEASE_ESCROW`, `RAISE_DISPUTE`.
- `GET /api/contracts/[id]/milestones`: 5-second polling snapshot (`StatePoller.pollContractState`).
- `POST /api/contracts/[id]/milestones`: Scoped Core Contract Action execution under `globalKeyedMutex`.
- `POST /api/contracts/[id]/fund-from-wallet` (`CLIENT | ADMIN`): Sequential wallet-to-escrow milestone lock (`LOCK`).
- `POST /api/contracts/rag-generate`: Engine 02 `RagContractGenerator` milestone drafting from proposal + transcript.
- `POST /api/contracts/transcribe`: `multipart/form-data` audio ($\le 10\text{ MB}$) $\to$ Groq Whisper transcript + SHA-256 hash.

### 4. Disputes, Audit, RTM & Telemetry
- `GET /api/disputes`, `POST /api/disputes` (`CLIENT | FREELANCER | ADMIN`): Freeze milestone & contract in `DISPUTED`.
- `GET /api/disputes/[id]`: Returns dispute + Engine 02 Merkle `EvidenceTree` & integrity verification.
- `POST /api/disputes/[id]/evidence` (`CLIENT | FREELANCER | ADMIN` party): Appends 64-char SHA-256 exhibit.
- `POST /api/disputes/[id]/ruling` (`REVIEWER | ADMIN`): Executes `RELEASE_TO_FREELANCER` or `REFUND_TO_CLIENT`.
- `GET /api/audit-logs` (`ADMIN | REVIEWER`): Latest 100 entries + `verifyAuditChain()` integrity status.
- `GET /api/rtm` (Public): Engine 02 live RTM verification JSON.
- `GET /api/telemetry` (Public, rate-limited `429`): Zero-PII protocol metrics snapshot.

### 5. Dual-Rail Payments & Admin Finance (`/api/payments/*`, `/api/admin/*`)
- **Cashfree PG**: `POST /api/payments/create-order`, `GET|POST /api/payments/verify`, `POST /api/payments/webhook`, `POST /api/payments/payout-webhook`, `POST /api/payments/refund-webhook`, `GET|POST /api/payments/payout-settings`.
- **UPI Manual Verification**: `POST /api/payments/upi/create-order`, `POST /api/payments/upi/submit-utr`, `GET /api/payments/upi/status`, `POST /api/payments/upi/webhook`.
- **Unified Payment History**: `GET /api/payments/history` (returns both `CASHFREE` and `UPI` records scoped to user or `ADMIN`).
- **Admin Reconciliation (`ADMIN` only)**: `GET /api/admin/deposits`, `POST /api/admin/deposits/approve`, `POST /api/admin/deposits/reject`, `GET /api/admin/settlements`, `POST /api/admin/settlements/confirm`.

---

## S3.4: Error Behaviour & Standardized Response Envelopes (`src/lib/errors.ts`)

Core domain routes wrap responses in the standard envelope from `src/lib/errors.ts` (note: a few gateway/status routes such as `/api/payments/webhook`, `/api/payments/upi/status`, and `/api/proposals` return simplified `{ success: false, error }` payloads without `meta` or use route-local codes like `VALIDATION_ERROR`, `PARAM_REQUIRED`, `UNAUTHORIZED`, `BAD_REQUEST`):
- **Success**: `{ success: true, data: T, meta: { timestamp, requestId } }`
- **Error**: `{ success: false, error: { code, message, details? }, meta: { timestamp, requestId } }`

| HTTP Status | Error Code | Domain Class / Trigger |
| :---: | :--- | :--- |
| `400` | `VALIDATION_FAILED` / `INVALID_STATE_TRANSITION` | `ValidationError`, `ZodError`, `InvalidStateTransitionError` |
| `401` | `UNAUTHENTICATED` | Missing, tampered, or expired HMAC session token / webhook sig |
| `403` | `FORBIDDEN` | `AuthorizationError` (RBAC role or contract ownership violation) |
| `404` | `RESOURCE_NOT_FOUND` | `NotFoundError` (unknown contract, milestone, dispute, order) |
| `409` | `STATE_MUTEX_LOCKED` / `ESCROW_ALREADY_ALLOCATED` | `ConcurrencyMutexConflictError`, `DoubleAllocationError`, duplicate UTR |
| `422` | `INSUFFICIENT_FUNDS` / `EVIDENCE_TAMPERING_DETECTED` | `InsufficientFundsError`, `EvidenceTamperedException` |
| `429` | `RATE_LIMITED` | Telemetry endpoint throttling |
| `500` | `TRANSACTION_ROLLBACK` / `INTERNAL_SERVER_ERROR` | `TransactionRollbackError` or unhandled exception |
| `503` | `TELEMETRY_UNAVAILABLE` | Telemetry snapshot fallback when DB metrics fail (`/api/telemetry`) |

---

## S3.5: ACID Transaction Boundaries & Double-Entry Ledger Design

All state-mutating operations pair **Engine 01 `KeyedMutex`** with **Engine 03 `prisma.$transaction(..., { maxWait: 15000, timeout: 30000 })`**:
1. **Escrow Deposit (`LedgerCoordinator.depositEscrow`)**: Acquires `contract:<id>` mutex $\to$ asserts `AWAITING_DEPOSIT` & `escrowBalance == 0` $\to$ debits `client.balance`/`balancePaise` $\to$ credits `contract.escrowBalance`/`escrowBalancePaise` $\to$ promotes Contract & Milestone #1 to `FUNDED` $\to$ inserts `EscrowTransaction(DEPOSIT)` $\to$ appends chained `AuditLog`.
2. **Escrow Release (`LedgerCoordinator.releaseMilestoneEscrow`)**: Asserts milestone in `{APPROVED, DISPUTED, REVIEW_TIMEOUT}` & sufficient escrow $\to$ debits `contract.escrowBalance` $\to$ credits `freelancer.balance` $\to$ marks milestone `RELEASED` $\to$ promotes next sequential `PENDING` milestone to `FUNDED` if covered $\to$ marks contract `RELEASED` when all milestones settle $\to$ logs `EscrowTransaction(RELEASE)` + `AuditLog`.
3. **Escrow Refund (`LedgerCoordinator.refundMilestoneEscrow`)**: Guards against refunding `RELEASED` milestones $\to$ debits `contract.escrowBalance` $\to$ credits `client.balance` $\to$ marks milestone/contract `REFUNDED` + `AuditLog`.
4. **External Gateway Two-Phase Pattern (`SettlementService`, `DisputeRefundService`)**: Designed and unit-tested in Engine 03 so external Cashfree HTTP calls execute strictly **outside** `prisma.$transaction` (preventing SQLite write locks across network I/O), with DB state transitions (`SETTLING` / `REFUND_PENDING`) and webhook finalizations executing inside short atomic transactions; note these two services are not yet wired into live `/api/` routes.
5. **SQLite Concurrency Tuning (`src/lib/db.ts`)**: Configures `PRAGMA journal_mode = WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`, `temp_store = MEMORY` so concurrent 5s polling reads never block atomic writes.

---

## S3.6: API Contract Alignment & Security Controls

- **Idempotency**: `fund-from-wallet`, `approveDepositVerification`, `recordManualSettlement`, `SettlementTransfer.idempotencyKey`, and `WebhookLog` deduplication (on Cashfree PG/payout/refund webhooks) prevent duplicate credits/disbursements on network retries; `IdempotencyRecord` is provisioned in `prisma/schema.prisma` for general request-key deduplication.
- **Anti-Replay & Single-Use UTR**: Manual UPI deposits enforce `UpiPaymentService` bounds (`₹10`–`₹100,000`, 10-min TTL, `/^[A-Z0-9]{8,22}$/`), global UTR uniqueness across `payments.upiUtr` and `escrow_transactions.providerPaymentId`, and strict `ADMIN` approval before wallet credit.
- **Spec-vs-Code Note**: `docs/api/api-design.md` lists legacy planned paths (`/api/auth/register`, `/api/developers`, `/api/analyze-github`, `/api/contracts/{id}`), whereas `src/app/api/` implements `/api/auth/oauth-callback`, `/api/contracts/[id]/milestones`, `/api/contracts/[id]/fund-from-wallet`, RAG/Whisper, payments, and admin routes.
