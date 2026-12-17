# Forensics & Architecture Handoff Audit (`PROJECT_AUDIT.md`)

> **Target Repository**: `/home/nethunter/Desktop/BIG_PROJECT` (`milestone-escrow-workflow` / **GigaFlow Protocol**)  
> **Git `HEAD` at Audit**: `2ced186` (`test: isolate Vitest SQLite state and add security and RAG regressions`)  
> **Working Tree Status**: Dirty (uncommitted landing page & `/api/telemetry` changes; stale local worktree at `.kilo/worktrees/juniper-expansion/`)  
> **Scope & Method**: Strictly read-only forensic code audit of all 125 `src/` TypeScript/TSX files (31,655 LOC across `src/` + `prisma/`), 40 API routes, 20 Prisma models, 35 Vitest test files, 33 scripts, CI configs, and `docs/`. No project files were modified, and no mutating build/test/DB commands were run.

---

# 1. Project Overview & Current State

## What the Project Does
GigaFlow (**Milestone-Based Escrow & Evidence-Based Dispute Resolution Workflow**, KLE Technological University Team 07 academic/capstone project) is a freelance marketplace and sequential milestone-escrow platform built on Next.js App Router, Prisma ORM, and a 4-engine modular monolith:

- **Engine 01 — OS / State & Concurrency (`src/core/engine-01-os/`)**: Deterministic 12-state Finite State Machine (`EscrowFsmValidator`), in-memory per-entity `KeyedMutex`, and a 7-day review timeout scanner (`WatchdogScheduler`).
- **Engine 02 — DSA & SE / Evidence & AI (`src/core/engine-02-dsa-se/`)**: SHA-256 deliverable checksums (`Sha256Hasher`), hierarchical Merkle evidence trees with inclusion proofs (`EvidenceTreeManager`), deterministic multi-attribute proposal matcher (`HeuristicSemanticMatcher`), TF-IDF cosine vector retriever + Groq LLM milestone generator (`VectorSpaceRetriever`, `RagContractGenerator`), and a static Requirements Traceability Matrix (`RequirementsTraceabilityMatrix`).
- **Engine 03 — DBMS / Ledger, Contracts & Payments (`src/core/engine-03-dbms/`)**: Double-entry ACID ledger (`LedgerCoordinator`), contract/milestone/dispute lifecycle coordinator (`ContractManager`), cryptographic hash-chained append-only audit log (`AuditLogger`), and three overlapping payment rails (`UpiPaymentService`, `SettlementService`, `DisputeRefundService`, `CashfreeGateway`).
- **Engine 04 — Web / RBAC, Session & Dashboards (`src/core/engine-04-web/`, `src/app/`, `src/components/`)**: Role-based multi-workspace UI for four personas (**Client**, **Freelancer**, **Reviewer**, **Admin**), edge middleware route protection (`src/middleware.ts`), HMAC-SHA256 cookie sessions (`SessionService`), Whisper audio transcription + RAG scoping modal, and live protocol telemetry.

## Current Maturity Level
**Working Academic / Hackathon MVP Prototype — NOT Production-Ready.**

While the repository has an impressive breadth of domain modules, animations, 40 API endpoints, and academic/viva artifacts, critical production blockers make it unsafe for real money or multi-tenant public deployment:
1. **Split-Brain Payment & Settlement Architecture**: Three mutually incompatible settlement implementations coexist (`ContractManager.approveMilestone` + manual UPI settlement vs `LedgerCoordinator.releaseMilestoneEscrow` vs unreferenced `SettlementService` using raw SQL DDL absent from `prisma/schema.prisma`), alongside dead webhook handlers (`/api/payments/payout-webhook`, `/api/payments/refund-webhook`) that log payloads without invoking domain settlement/refund services.
2. **Broken Migration History & Schema Mismatch**: `prisma/migrations/20261002171926_init/migration.sql` only creates the original 12 tables and omits all 8 payment tables and `*_paise` integer columns present in `prisma/schema.prisma`. CI/setup relies on `prisma db push`, and `src/lib/db.ts:24-31` crashes production startup unless a Postgres `DATABASE_URL` literally contains substring `aktpmfmienqimltzaoyq`.
3. **Dev/Demo Auth Fallbacks & UI Coupling**: Client pages send unauthenticated `'x-user-id'` headers (trusted by `SessionService.getSessionFromHeaders` when `NODE_ENV !== 'production'`), sidebar role switching mutates client state without minting a new session cookie, hardcoded demo credentials (`Password123!`) appear in client JS bundles even in production (`src/app/login/page.tsx:84-137`), and fallback Supabase URL/anon JWT + admin emails are embedded in `src/lib/auth-service.ts`.
4. **No Real File Storage**: Submitted deliverable and dispute evidence files are hashed client-side and posted as synthetic `https://storage.escrow.local/...` URLs; `DELIVERABLES_STORAGE_PATH` is unused by the running app.
5. **Ephemeral In-Memory Primitives**: `KeyedMutex`, `DisputeRefundService.refundRecords`, and telemetry caches/rate-limits reside in Node process memory, breaking concurrency safety on serverless/multi-worker deployments (e.g. Vercel).

## Exact Commands to Install, Run, Build, and Test

| Task | Command | Notes / Source |
|---|---|---|
| **Install dependencies** | `npm install` (or `npm ci`) | Triggers `postinstall`: `node scripts/generate-prisma.mjs` (`package.json:9`). |
| **Generate Prisma client** | `npx prisma generate` (or `node scripts/generate-prisma.mjs`) | `generate-prisma.mjs` selects `prisma/schema.postgresql.prisma` if `DATABASE_URL` starts with `postgres://`/`postgresql://`, `VERCEL === '1'`, or `POSTGRES_PRISMA_URL` is defined; otherwise `prisma/schema.prisma` (SQLite). |
| **Push database schema** | `npx prisma db push` | Required locally (`migrations/` is stale). `npm run prisma:migrate` runs `prisma migrate dev` (`package.json:22`). |
| **Seed / Reset database** | `npm run prisma:seed` (`tsx prisma/seed.ts`) / `npm run clean:db` (`tsx scripts/clean-database.ts`) | `seed.ts` populates 7 personas & 5 contracts; `clean:db` wipes 19 tables and resets 6 core personas to ₹0 balance + genesis audit row. |
| **Run dev server** | `npm run dev` | `next dev` on port `3000` (`package.json:7`). |
| **Build & Start** | `npm run build` && `npm run start` | Runs `node scripts/generate-prisma.mjs && next build` then `next start` (`package.json:8,10`). |
| **Watchdog CLI** | `npx tsx scripts/run-watchdog.ts --once` (or `--daemon --interval 30000`) | Manual standalone scheduler; not triggered automatically by Next.js. |
| **Lint & Security Gate** | `npm run lint` (`./scripts/lint`), `./scripts/security-check`, `npm run verify` (`./scripts/verify`) | Custom shell checks (bash syntax, trailing whitespace, execution bits, committed secrets/env scan, required docs). No ESLint config exists. |
| **Typecheck** | `npm run typecheck` (`tsc --noEmit`) | Uses `tsconfig.json` (`strict: true`, `incremental: true`). |
| **Run tests** | `npm test` (`vitest run`), `npm run test:watch`, `npm run test:engine1`..`test:engine4` | Uses `vitest.config.ts` (`DATABASE_URL=file:./test.db`, `fileParallelism: false`). |
| **Benchmarks** | `npx tsx scripts/benchmark-load.ts`, `benchmark-audit-latency.ts`, `benchmark-nfr10-sync.ts` | Local load, 100k audit log lookup, and polling payload benchmarks. |

> **Verification Execution Note (Read-Only Rule)**: During this audit, only read-only checks `./scripts/lint`, `./scripts/security-check`, and `./scripts/bootstrap` were executed (all exited `0`, confirming host Node `v22.22.0`, npm `10.9.4`, Python `3.14.4`, git `2.53.0`, Docker `29.1.3`, `gh 2.46.0`, and clean shell/secret hygiene). Mutating commands (`npm test`, `npm run build`, `tsc --noEmit`, `prisma db push`) were intentionally **not** run so no tracked/untracked files or `test.db`/`tsconfig.tsbuildinfo` would be altered.

---

# 2. Directory Structure

Generated excluding `node_modules/`, `.git/`, `.next/`, and `.kilo/` (note `.kilo/worktrees/juniper-expansion/` contains an older local git worktree snapshot and `npm run` / `vitest.config.ts:11` explicitly excludes `.kilo/**`):

```text
.
├── .editorconfig                             # UTF-8, LF, 2-space (4-space .py) formatting rules
├── .env / .env.local                         # Local runtime env vars (gitignored; values redacted)
├── .env.example                              # Template env vars (PostgreSQL + Session + UPI; omits Cashfree/Supabase/Groq)
├── .github/
│   ├── ISSUE_TEMPLATE/{bug_report,feature_request}.md
│   ├── pull_request_template.md              # Standard PR checklist template
│   ├── PULL_REQUEST_TEMPLATE/pull_request_template.md # Exact duplicate of .github/pull_request_template.md
│   └── workflows/verify-pr.yml               # GitHub Actions CI: shell checks, secret grep, db push, typecheck, vitest
├── .gitignore / .vercelignore / .vercel/project.json # Git ignore, Vercel packaging exclusions, linked Vercel project metadata
├── AGENTS.md                                 # Engineering constitution, 4-engine student ownership, commit & ATHP rules
├── CONTRIBUTING.md / LICENSE / SECURITY.md   # Branching/verify workflow, MIT License, vulnerability reporting policy
├── PROJECT_REBUILD_PROMPT.md                 # 591-line spec prompt describing an idealized 4-engine baseline rebuild
├── README.md                                 # 508-line public overview (lags behind Phase 2 RAG/Whisper/payment additions)
├── next.config.ts / postcss.config.mjs       # Next.js config (`images.unoptimized: true`), Tailwind v4 PostCSS plugin
├── package.json / tsconfig.json / vitest.config.ts # Manifests, TS strict paths (`@/*`, `@/core/*`, etc.), sequential Vitest config
├── postgres_freelance_ledger.sql             # Unrelated/legacy 8-table PostgreSQL DDL with serial integer IDs
├── prisma/
│   ├── migrations/20261002171926_init/migration.sql # Stale initial 12-table migration (missing payments & paise columns)
│   ├── schema.prisma                         # Active SQLite schema (20 models, dual Float + *Paise fields)
│   ├── schema.sqlite.prisma                  # Byte-identical copy of prisma/schema.prisma
│   ├── schema.postgresql.prisma              # Postgres schema mirror (+ directUrl = env("DIRECT_URL"))
│   └── seed.ts                               # Seeds 7 demo personas, 5 contracts, disputes, audit genesis
├── public/                                   # Static branding images, login avatar videos (5x .mp4), 6 HTML posters & defense PDFs
├── assets/                                   # Screenshots, demo MP4/GIF/WebM recordings, Graphviz .dot & PNG diagrams
├── docs/                                     # 60+ markdown specs across api/, architecture/, database/, decisions/ (ADR-000..011),
│                                             # payments/, personal/, requirements/, research/, security/, source-material/, ui-ux/
├── config/ data/ examples/ infrastructure/ tools/ # Empty placeholder directories (.gitkeep only)
├── scratch/                                  # Scratch JSON dumps for DOCX handbook scripts
├── generate_uiux_docs.sh / generate_uiux_docs_part2.sh # Bash generators that emitted initial UI/UX audit markdown files
├── scripts/                                  # 33 files: bash quality gates, Prisma selector, benchmarks, DB reset/seed, watchdog CLI,
│                                             # Playwright demo/PDF capture scripts, and 18 Python PPTX/DOCX/diagram generators
├── tests/                                    # 35 test suites (engine-01..04, integration, security, unit) + setup.ts + smoke.test.ts
└── src/
    ├── middleware.ts                         # Edge HMAC cookie verifier gating protected UI routes & injecting x-user-* headers
    ├── types/index.ts                        # Shared EscrowStatus (12), ContractAction (13), UserRole, DTOs, ApiResponse
    ├── core/
    │   ├── engine-01-os/
    │   │   ├── escrow-fsm.ts                 # Authoritative 12-state transition table & terminal state checks
    │   │   ├── mutex.ts                      # In-memory FIFO KeyedMutex with timeout protection
    │   │   └── watchdog.ts                   # Scans overdue deliverables -> transitions to REVIEW_TIMEOUT
    │   ├── engine-02-dsa-se/
    │   │   ├── evidence-tree.ts              # N-ary Merkle EvidenceTree, tamper detection, inclusion proof & verify
    │   │   ├── hasher.ts                     # Node crypto SHA-256 wrapper + timingSafeEqual hash check
    │   │   ├── matcher.ts                    # Deterministic weighted score (50% Jaccard, 30% budget, 20% devScore)
    │   │   ├── rag-contract-generator.ts     # Groq LLM milestone synthesis + PII redaction + offline fallback
    │   │   ├── rag-knowledge-base.ts         # Curated WBS corpus + TF-IDF cosine VectorSpaceRetriever
    │   │   └── rtm.ts                        # Hardcoded static FR-01..12 / NFR-01..05 traceability catalog
    │   ├── engine-03-dbms/
    │   │   ├── audit-logger.ts               # Append-only SHA-256 hash-chained AuditLog writer & chain verifier
    │   │   ├── contract-manager.ts           # Contract creation, sequential milestone lifecycle, dispute & evidence orchestration
    │   │   ├── ledger.ts                     # ACID double-entry wallet/escrow deposit, release, refund coordinator
    │   │   └── payments/
    │   │       ├── types.ts                  # Payout, Cashfree transfer/refund, settlement, dispute split interfaces
    │   │       ├── cashfree-gateway.ts       # Cashfree Payouts v1 / Refunds PG / Webhook HMAC class (also simulated fallback)
    │   │       ├── upi-payment-service.ts    # Active UPI NPCI QR order creation, UTR submission, admin approve/reject, manual settlement
    │   │       ├── settlement-service.ts     # UNWIRED automated Cashfree disbursement service using raw SQL DDL tables
    │   │       └── dispute-refund-service.ts # UNWIRED Cashfree split/full dispute refund service with in-memory refund Map
    │   └── engine-04-web/
    │       ├── session.ts                    # Node crypto HMAC-SHA256 cookie token creator/verifier + dev x-user-id header bypass
    │       ├── rbac.ts                       # Role & party enforcement guards + ContractAction permission matrix
    │       ├── poller.ts                     # Lightweight contract/milestone snapshot query for polling
    │       └── project-progress.ts           # Weighted milestone progress %, released INR, remaining deliverable counter
    ├── lib/
    │   ├── db.ts                             # PrismaClient singleton, Supabase project ID guard, unawaited SQLite PRAGMAs
    │   ├── auth-service.ts                   # Local bcrypt auth, dev demo persona passwords, Supabase Auth & role sync
    │   ├── cashfree.ts                       # Duplicate static CashfreeGateway for PG Orders API (also simulated fallback)
    │   ├── payments.ts                       # Payment CRUD & WebhookLog deduplication helpers (used by Cashfree PG routes)
    │   ├── groq.ts                           # Raw fetch wrappers for Groq Chat Completions & Whisper audio transcription
    │   ├── telemetry.ts                      # Unauthenticated cached/rate-limited DB telemetry aggregator (uncommitted)
    │   ├── errors.ts                         # DomainError taxonomy (400/401/403/404/409/422/500) + envelope formatters
    │   ├── logger.ts                         # JSON console logger wrapper (`info`/`warn`/`error`)
    │   ├── crypto-hash.ts                    # Web Crypto async SHA-256 + pure-JS ASCII-only synchronous SHA-256 fallback
    │   ├── caret-coords.ts                   # Mirror-div DOM caret pixel measurer for InteractiveMonkeyAvatar
    │   ├── vault-audio.ts                    # Web Audio API synthesizer for MechanicalEscrowVault SFX
    │   └── validation/{index,payments}.ts    # Zod 4 request payload schemas
    ├── hooks/
    │   ├── useCashfreeCheckout.ts            # Dynamically loads sdk.cashfree.com v3 & polls /api/payments/verify
    │   └── useVoiceNegotiation.ts            # MediaRecorder + Web Speech API dual-mode recorder -> /api/contracts/transcribe
    ├── components/
    │   ├── admin/{AdminDepositVerification,AdminSettlementDashboard}.tsx
    │   ├── auth/{InteractiveMonkeyAvatar,MechanicalEscrowVault,RealisticAiVideoAvatar,ReactAiAvatarCoder,ReactAiAvatarOrb,AiAvatarSecurityAgent}.tsx
    │   ├── contracts/RagContractNegotiatorModal.tsx
    │   ├── disputes/MerkleTreeVisualizer.tsx
    │   ├── evidence/DeliverableInspector.tsx
    │   ├── layout/{AppShell,RoleContext}.tsx
    │   ├── milestones/{MilestoneFsmGraph,ProjectProgressCard}.tsx
    │   ├── payments/{UpiTopUpModal,DepositButton,CashfreeCheckoutModal,PaymentHistoryTable,PayoutSettings,ReceiptModal}.tsx # 5/6 orphaned from pages
    │   ├── showcase/{TeamShowcaseHeader,AcademicFooter,EngineArchitectureGrid,InteractiveEscrowPlayground,PersonaQuickLaunchpad}.tsx # 4/5 orphaned
    │   ├── theme/{ThemeContext,ThemeScript,ThemeToggle}.tsx
    │   └── ui/{Dialog,Toast}.tsx
    └── app/
        ├── globals.css / layout.tsx / loading.tsx / error.tsx / not-found.tsx
        ├── page.tsx                          # Public landing hero with ambient video, live telemetry ticker, Enter shortcut
        ├── login/page.tsx / auth/callback/page.tsx
        ├── dashboard/page.tsx / projects/page.tsx / gigs/page.tsx / contracts/page.tsx
        ├── disputes/page.tsx / audit/page.tsx / rtm/page.tsx / settings/page.tsx
        ├── admin/finance/page.tsx
        └── api/                              # 40 Route Handler files (admin, audit-logs, auth, contracts, disputes,
                                              # gigs, orders, payments, payments/upi, projects, proposals, rtm, telemetry)
```

---

# 3. Tech Stack, Dependencies & Integrations

## Languages, Runtime, and Key Packages
Verified directly from `package.json:1-58`, `tsconfig.json:1-56`, `vitest.config.ts:1-28`, and `./scripts/bootstrap`:
- **Runtime & Language**: Node.js `v22.22.0` (npm `10.9.4`), TypeScript `^5.7.0` (`strict: true`, `target: "ES2022"`, `moduleResolution: "bundler"`, `incremental: true`), Python `3.14.4` (for slide/DOCX/diagram utility scripts).
- **Web Framework & Styling**: `next` `^16.0.0` (App Router, `reactStrictMode: true`, `images.unoptimized: true`), `react` & `react-dom` `^19.0.0`, `tailwindcss` `^4.0.0` (`@tailwindcss/postcss`), `lucide-react` `^1.50.0` (optimized import), `gsap` `^3.15.0`.
- **Persistence & Validation**: `prisma` & `@prisma/client` `5.22.0`, `zod` `^4.6.5`.
- **Auth & Utilities**: `bcryptjs` `^3.0.3`, `qrcode` `^1.5.4`, Node.js built-in `node:crypto` & Web Crypto (`crypto.subtle`).
- **Testing & Tooling**: `vitest` `^3.0.0`, `jsdom` `^29.1.1`, `@testing-library/react` `^16.3.3`, `@testing-library/jest-dom` `^7.0.1`, `@testing-library/user-event` `^14.6.7`, `playwright` `^1.63.0`, `tsx` `^4.19.2`.

## External APIs, AI Models, Databases & Services
- **Databases (`prisma/schema.prisma`, `prisma/schema.postgresql.prisma`, `src/lib/db.ts`)**:
  - **Local / Default**: SQLite via Prisma (`DATABASE_URL="file:./dev.db"` fallback, test runner forces `file:./test.db`), configured asynchronously with `WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`, `temp_store = MEMORY`.
  - **Cloud / Production**: PostgreSQL (Supabase Pooler/Direct URLs via `schema.postgresql.prisma`), guarded by hardcoded project ID `GIGAFLOW_PROJECT_ID = 'aktpmfmienqimltzaoyq'` (`src/lib/db.ts:3,25`).
- **Authentication & Identity (`src/lib/auth-service.ts`, `/api/auth/*`)**:
  - Local `bcryptjs` email/password verification + non-production demo persona bypass (`MASTER_DEMO_PASSWORDS`).
  - **Supabase Auth REST API & Google OAuth PKCE** (`/auth/v1/authorize`, `/auth/v1/token?grant_type=password|pkce`, `/auth/v1/user`), syncing remote users into local Prisma `users`.
- **AI & Speech Services (`src/lib/groq.ts`, `src/core/engine-02-dsa-se/`)**:
  - **Groq Cloud LLM (`POST https://api.groq.com/openai/v1/chat/completions`)**: Default model `qwen/qwen3.8-27b` (`GROQ_MODEL`) for RAG contract milestone synthesis (falls back to offline deterministic heuristics on failure/missing key).
  - **Groq Cloud Whisper (`POST https://api.groq.com/openai/v1/audio/transcriptions`)**: Default model `whisper-large-v3-turbo` (`GROQ_WHISPER_MODEL`), complemented browser-side by the **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) in `useVoiceNegotiation.ts`.
- **Payment Gateways (`src/lib/cashfree.ts`, `src/core/engine-03-dbms/payments/`)**:
  - **Cashfree PG v3 Orders & Refunds** (`sandbox.cashfree.com/pg` / `api.cashfree.com/pg`, API `2023-08-01`) + browser Cashfree Dropin SDK v3 (`https://sdk.cashfree.com/js/v3/cashfree.js`).
  - **Cashfree Payouts v1** (`/payout/v1/authorize`, `/requestTransfer`, `/getBalance`) in un-wired `cashfree-gateway.ts`.
  - **NPCI Manual UPI Intent / QR Rail** (`upi://pay?...` URIs + `qrcode` data URLs, manual UTR verification, simulated `UPI_WEBHOOK_SECRET` webhook).

## Environment Variables (Names & Purpose Only — Values Strictly Redacted)

### Present in `.env` / `.env.local`
| Variable | Source | Purpose |
|---|---|---|
| `NODE_ENV` | `.env`, `.env.example` | Controls production guards (`SESSION_SECRET`, `x-user-id` bypass, Supabase/Postgres checks, Cashfree mock fallback, demo password display) |
| `PORT` | `.env`, `.env.example` | HTTP server port |
| `DATABASE_URL` | `.env`, `.env.example`, `vitest.config.ts` | Prisma SQLite file URI or Supabase PgBouncer PostgreSQL URL |
| `NEXT_PUBLIC_SUPABASE_URL` | `.env`, `auth-service.ts:107` | Supabase project REST base URL (falls back to hardcoded GigaFlow Supabase URL) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `.env`, `auth-service.ts:109` | Supabase anonymous public API key (falls back to hardcoded anon JWT) |
| `SESSION_SECRET` | `.env`, `.env.example` | ≥32-char HMAC-SHA256 signing key for `escrow_session` cookie (dev fallback string in non-prod) |
| `DELIVERABLES_STORAGE_PATH` | `.env`, `.env.example` | Intended local deliverables directory (currently **unused** in `src/`, only deleted by `scripts/clean-database.ts:155`) |
| `UPI_RECIPIENT_VPA` | `.env`, `.env.example` | Merchant UPI Virtual Payment Address for QR generation (`upi-payment-service.ts:58`) |
| `UPI_PAYEE_NAME` | `.env`, `.env.example` | Payee display name in `upi://pay` URI |
| `UPI_MERCHANT_MOBILE` | `.env`, `.env.example` | Fallback mobile identifier on UPI merchant metadata |
| `UPI_WEBHOOK_SECRET` | `.env`, `.env.example` | HMAC-SHA256 secret verifying `POST /api/payments/upi/webhook` |
| `GROQ_API_KEY` | `.env`, `groq.ts:46,100` | Bearer token for Groq Chat Completions and Whisper transcription APIs |
| `GROQ_MODEL` | `.env`, `groq.ts:23` | Overrides default `qwen/qwen3.8-27b` LLM identifier |
| `VERCEL_OIDC_TOKEN` | `.env.local` | Vercel CLI/deployment OIDC authentication token |

### Referenced in Code / Documentation (Optional or Deployment-Time)
| Variable | Code Location | Purpose |
|---|---|---|
| `DIRECT_URL` | `.env.example`, `schema.postgresql.prisma` | Direct PostgreSQL connection string for Prisma migrations |
| `POSTGRES_PRISMA_URL` | `scripts/generate-prisma.mjs:8` | Vercel Postgres detection flag to swap Prisma schema to PostgreSQL |
| `VERCEL` | `db.ts:11`, `generate-prisma.mjs:7`, `telemetry.ts:64` | Triggers Postgres schema enforcement (`VERCEL=1`) and `x-vercel-forwarded-for` IP extraction |
| `ADMIN_EMAIL` | `auth-service.ts:255` | Overrides hardcoded lead admin email check |
| `NEXT_PUBLIC_APP_URL` | `create-order/route.ts:148` | Base URL for Cashfree PG return URL (`http://localhost:3000` fallback) |
| `NEXT_PUBLIC_CASHFREE_MODE` | `useCashfreeCheckout.ts:159` | Client SDK mode (`sandbox` vs `production`) |
| `CASHFREE_APP_ID` / `CASHFREE_CLIENT_ID` | `lib/cashfree.ts:41`, `cashfree-gateway.ts:29`, `create-order/route.ts:88` | Cashfree API client identifier (note `create-order` checks env directly alongside `CashfreeGateway`) |
| `CASHFREE_SECRET_KEY` / `CASHFREE_CLIENT_SECRET` | `lib/cashfree.ts:42`, `cashfree-gateway.ts:30`, `create-order/route.ts:89` | Cashfree API secret + webhook HMAC secret |
| `CASHFREE_WEBHOOK_SECRET` | `cashfree-gateway.ts:33` | Optional override for payout/refund webhook verification |
| `CASHFREE_API_VERSION` | `lib/cashfree.ts:43` | Overrides default `2023-08-01` Cashfree PG header version |
| `CASHFREE_ENVIRONMENT` / `CASHFREE_ENV` | `lib/cashfree.ts:44`, `cashfree-gateway.ts:25` | Selects `sandbox` vs `production` Cashfree API base URL |
| `PAYMENT_WEBHOOK_SECRET` | `upi-payment-service.ts:74` | Fallback secret if `UPI_WEBHOOK_SECRET` is unset |
| `GROQ_WHISPER_MODEL` | `groq.ts:24` | Overrides `whisper-large-v3-turbo` audio transcription model |
| `TRUSTED_IP_HEADER` | `telemetry.ts:69` | Optional custom proxy IP header for telemetry rate limiting |
| `QA_BASE_URL` | `scripts/demo-login-mascot.js:13` | Target URL for Playwright mascot recording script |

---

# 4. Architecture & End-to-End Data Flow

## Entry Points
- **Frontend Routes (`src/app/`)**: Public landing page (`/`), login gateway (`/login`), OAuth fragment callback (`/auth/callback`), protected portals (`/dashboard`, `/projects`, `/gigs`, `/contracts`, `/disputes`, `/audit`, `/settings`, `/admin/finance`), and an unprotected RTM viewer (`/rtm`). Root wrapper (`src/app/layout.tsx`) composes `ThemeScript`, `ThemeProvider`, `RoleProvider`, and `ToastProvider`.
- **Edge Security Gate (`src/middleware.ts`)**: Intercepts non-static requests; verifies HMAC-SHA256 cookie `escrow_session` using Web Crypto on `PROTECTED_PREFIXES` (`/dashboard`, `/projects`, `/gigs`, `/disputes`, `/contracts`, `/audit`, `/settings`, `/admin`) and injects `x-user-id`, `x-user-role`, `x-user-email` headers downstream. **Note**: `/api/*` and `/rtm` are not in `PROTECTED_PREFIXES`.
- **Backend REST API (`src/app/api/`)**: 40 Next.js Route Handler files parsing inputs with Zod and calling `SessionService.getSessionFromHeaders` + `RbacEnforcer.enforceRole`.
- **CLI Workers & Scripts (`scripts/`)**: `run-watchdog.ts` (`--once` / `--daemon`), `benchmark-*.ts`, `clean-database.ts`, `create-demo-project.ts`, `generate-prisma.mjs`.

## End-to-End Core Workflows

1. **Authentication & Dual-Mode Session Resolution**:
   - **Credentials / Demo**: `/login` (`src/app/login/page.tsx`) calls `POST /api/auth/login` -> `AuthService.authenticate()` checks non-prod pinned demo personas (`MASTER_DEMO_PASSWORDS`), then local `bcryptjs`, then Supabase `grant_type=password`. On success, sets HTTP-only `escrow_session` cookie (24h TTL, `sameSite: 'lax'`) via `SessionService`.
   - **OAuth**: `/api/auth/google` redirects to Supabase OAuth; `/api/auth/callback` (code flow) or `/auth/callback` page -> `POST /api/auth/oauth-callback` syncs Supabase user via `AuthService.syncSupabaseUser()` into local Prisma `users`.
   - **Downstream Requests**: Browser workspaces wrap every API call using `currentPersona.id` in `'x-user-id'` alongside the cookie. When `NODE_ENV !== 'production'`, `SessionService.getSessionFromHeaders` (`src/core/engine-04-web/session.ts:151-167`) resolves `x-user-id` from DB **before** checking cookies or Bearer tokens; in production, it verifies the `escrow_session` HMAC cookie or Bearer token.

2. **Project -> Proposal Matching -> Voice/RAG Contract Formation**:
   - Client creates project (`POST /api/projects`). Freelancers bid (`POST /api/proposals`), where the server computes `HeuristicSemanticMatcher.calculateMatchScore()` (bug: feeds synthetic `projectSkills.slice(0, 3)`).
   - Client opens `RagContractNegotiatorModal` -> `useVoiceNegotiation` sends audio blobs to `POST /api/contracts/transcribe` (Groq Whisper + PII redaction) -> `POST /api/contracts/rag-generate` combines TF-IDF retrieval (`VectorSpaceRetriever`) + DB completed contracts + Groq LLM to draft milestone splits -> `POST /api/contracts` calls `ContractManager.createContractFromProposal()` creating `Contract` (`AWAITING_DEPOSIT`), sequential `Milestone` rows (`PENDING`, strict `sequenceOrder`), `Proposal` (`ACCEPTED`), and chained `AuditLog`.

3. **Wallet Top-Up & Escrow Deposit (3 Parallel Rails)**:
   - **Wallet Rail (`DEPOSIT` or `/fund-from-wallet`)**: Debits `user.balance`/`balancePaise`, credits `contract.escrowBalance`/`escrowBalancePaise`, sets milestone 1 -> `FUNDED` (`LedgerCoordinator.depositEscrow` or inline route SQL tx).
   - **Manual UPI Rail (`UpiTopUpModal` -> `UpiPaymentService`)**: Client requests UPI QR (`POST /api/payments/upi/create-order`), submits 12-digit UTR (`submit-utr`), Admin approves (`POST /api/admin/deposits/approve`) which atomically credits `user.balance`/`balancePaise` (never contract escrow directly).
   - **Cashfree PG Rail (`create-order` -> `webhook` / `verify`)**: **Orphaned from active UI** (`DepositButton` unused). Webhook/verify updates `Payment` (`SUCCESS`) and auto-transitions linked contract/milestone `AWAITING_DEPOSIT -> FUNDED`.

4. **Sequential Milestone Work, Approval & Divergent Settlement Paths**:
   - Freelancer calls `START_WORK` -> `ContractManager.startMilestoneWork()` enforces FR-12 (`sequenceOrder < N` must be `RELEASED`/`REFUNDED`) and moves `FUNDED -> IN_PROGRESS`.
   - Freelancer computes client-side SHA-256 via `crypto.subtle` and submits synthetic URL via `SUBMIT_DELIVERABLE` -> `ContractManager.submitMilestoneDeliverable()` creates `Deliverable`, starts 7-day `reviewDeadline`, transitions milestone -> `SUBMITTED`.
   - **Divergence Point**:
     - *Path A (Default UI)*: Client calls `APPROVE_MILESTONE` -> `ContractManager.approveMilestone()` sets milestone `APPROVED` and upserts a `SettlementTransfer` (`PENDING`, 5% platform fee, `MANUAL_UPI`). Admin opens `/admin/finance` (`AdminSettlementDashboard`) and confirms bank UTR -> `POST /api/admin/settlements/confirm` -> `UpiPaymentService.recordManualSettlement()` decrements `contract.escrowBalance`, marks milestone `RELEASED`, auto-activates next `PENDING` milestone -> `FUNDED`, **without crediting `freelancer.balance`**.
     - *Path B (Contracts Release API)*: Calling `RELEASE_ESCROW` directly on `/api/contracts` or `/milestones` invokes `LedgerCoordinator.releaseMilestoneEscrow()` (skips `SettlementTransfer`, credits `freelancer.balance` 100% with 0% fee).
     - *Path C (Unused SettlementService)*: `SettlementService.initiateSettlement()` + `finalizeSettlementSuccess()` exist only in tests/code, deduct 100% escrow, credit freelancer 95%, and write to raw SQLite tables incompatible with Prisma `settlement_transfers`.

5. **Disputes, Merkle Evidence Trees & Arbiter Rulings**:
   - Client or Freelancer raises dispute (`POST /api/disputes` or `RAISE_DISPUTE` action) -> milestone -> `DISPUTED`, `Dispute` (`OPEN`) created. Parties attach evidence (`POST /api/disputes/[id]/evidence`).
   - Arbiter (`REVIEWER` or `ADMIN`) opens dispute (`GET /api/disputes/[id]` -> `ContractManager.getDisputeWithEvidenceTree()`) which constructs an in-memory N-ary `EvidenceTree` rooted on `CLAIM` -> `DELIVERABLE` + `DisputeEvidence` leaves and verifies Merkle hashes.
   - Arbiter submits `POST /api/disputes/[id]/ruling` (`RELEASE_TO_FREELANCER` or `REFUND_TO_CLIENT`) -> `ContractManager.resolveDispute()` executes `LedgerCoordinator` release/refund (Tx 1) then closes `Dispute` (Tx 2).

## Complete REST API Endpoints Inventory (40 Route Files)

| Method & Path | Auth / Roles | Request Input / Schema | Success Response / Status |
|---|---|---|---|
| `POST /api/auth/login` | Public | `loginSchema` (`email`, `password >= 8`) | `200` User + sets `escrow_session` cookie; `401` |
| `POST /api/auth/logout` | Public | None | `200` clears `escrow_session` cookie |
| `GET /api/auth/session` | Session optional | Reads cookie / `x-user-id` (non-prod) / Bearer | `200` DB user `{ id, email, name, role, balance, githubProfile, devScore }` |
| `GET /api/auth/google` | Public | `?redirect=...` | `302` to Supabase Google OAuth |
| `GET /api/auth/callback` | Public | `?code=...&next\|redirect=...` | `302` exchanges PKCE code -> sets cookie -> redirects |
| `POST /api/auth/oauth-callback` | Public | `{ code \| accessToken \| supabaseUser, role? }` | `200` sets cookie + `{ user }` |
| `GET /api/projects` | **Public** | None (unpaginated, ignores query) | `200` array of projects + client summary + `_count` |
| `POST /api/projects` | `CLIENT`, `ADMIN` | `createProjectSchema` (`title`, `description`, `budget > 0`, `skillTags[]`) | `201` created Project |
| `GET /api/projects/[id]` | **Public** | Path `id` | `200` project + proposals + contract; `404` |
| `GET /api/proposals` | `CLIENT` owner, `FREELANCER` (self), `ADMIN` | `?projectId=...` | `200` proposals ordered by `aiMatchScore` DESC |
| `POST /api/proposals` | `FREELANCER`, `ADMIN` | `submitProposalSchema` (`projectId`, `bidAmount > 0`, `coverLetter >= 20`) | `201` upserted Proposal with computed `aiMatchScore` |
| `GET /api/gigs` | **Public** | `?category=&search=&page=&limit=` | `200` `{ gigs, pagination }` |
| `POST /api/gigs` | `FREELANCER`, `ADMIN` | `createGigSchema` (`title`, `description`, `category`, `tiers[]`) | `201` created Gig |
| `GET /api/gigs/[id]` | **Public** | Path `id` | `200` gig with parsed `tiers`; `404` |
| `GET /api/orders` | `CLIENT`, `FREELANCER`, `ADMIN` | None (scoped to role) | `200` orders joined with gig |
| `POST /api/orders` | `CLIENT`, `ADMIN` | `placeOrderSchema` (`gigId`, `tierName`, `amount > 0`) | `201` Order (`PENDING`, unbonded — no balance debit!) |
| `GET /api/contracts` | Authenticated (scoped) | None (returns all if `ADMIN`/`REVIEWER`) | `200` contracts + milestones + deliverables + dispute + parties |
| `POST /api/contracts` | Role per `action` / `CLIENT`,`ADMIN` on create | If `body.action`: `contractActionSchema`; else `formContractSchema` (`proposalId`, `milestones[]`, `transcriptHash?`) | `200` (action) or `201` (`RAISE_DISPUTE` / contract create) |
| `GET /api/contracts/[id]/milestones` | Authenticated party / `ADMIN` / `REVIEWER` | Path `id` | `200` `StatePoller` light snapshot |
| `POST /api/contracts/[id]/milestones` | Role per `action` | `contractActionSchema` (`action`, `milestoneId`, `fileUrl`, `sha256Checksum`, etc.) | `200` or `201` (`RAISE_DISPUTE`) |
| `POST /api/contracts/[id]/fund-from-wallet` | `CLIENT` owner, `ADMIN` | `fundFromWalletSchema` (`milestoneId`) | `200` `{ contractId, milestoneId, deductedPaise, remainingBalanceInr }` |
| `POST /api/contracts/transcribe` | `CLIENT`, `FREELANCER`, `ADMIN` | Multipart `audio` (<=10MB), `proposalId`, `speakerRole`, `speakerName?`, `language?` | `200` redacted transcript turn + SHA-256 checksum |
| `POST /api/contracts/rag-generate` | Authenticated party on proposal/project | `generateRagSchema` (`proposalId`, `chatTranscript?`) | `200` milestones, `retrievedTemplates`, `provider` |
| `GET /api/disputes` | `CLIENT` / `FREELANCER` (party) or `REVIEWER` / `ADMIN` (all) | None | `200` disputes + milestone + deliverable + evidenceItems |
| `POST /api/disputes` | `CLIENT`, `FREELANCER`, `ADMIN` | `fileDisputeSchema` (`milestoneId`, `reason >= 15`) | `201` created Dispute |
| `GET /api/disputes/[id]` | Authenticated | Path `id` | `200` `{ dispute, evidenceTree, treeIntegrity }` |
| `POST /api/disputes/[id]/evidence` | `CLIENT`, `FREELANCER`, `ADMIN` | `addEvidenceSchema` (`fileUrl`, `sha256Checksum`, `description`) | `201` created `DisputeEvidence` |
| `POST /api/disputes/[id]/ruling` | `REVIEWER`, `ADMIN` | `disputeRulingSchema` (`ruling`, `rulingNotes >= 20`) | `200` resolved dispute + ledger receipt |
| `GET /api/audit-logs` | `ADMIN`, `REVIEWER` | None (hardcoded `take: 100`) | `200` `{ logs, chainVerification }` |
| `GET /api/rtm` | **Public** | None | `200` static `RequirementsTraceabilityMatrix` report |
| `GET /api/telemetry` | **Public** (60 req/min rate limit) | None | `200` `{ fsmState, fsmTone, frames, hashes, dbLatencyMs, source, checkedAt }`; `429`/`503` |
| `POST /api/payments/create-order` | `CLIENT`, `ADMIN` | `createOrderSchema` (`milestoneId`, optional contact fields) | `201` Cashfree PG `paymentSessionId` (or auto-funds if <1 INR!) |
| `POST` / `GET /api/payments/verify` | `CLIENT` owner, `ADMIN` | Body `verifyOrderSchema` (`orderId`) or `?orderId=` | `200` `{ verified, orderId, status, amountPaise }` |
| `GET /api/payments/history` | Authenticated | None (all rows for `ADMIN`, else `clientId = user`) | `200` formatted payment array |
| `GET` / `POST /api/payments/payout-settings` | Authenticated (`POST`: `FREELANCER`, `ADMIN`) | `payoutSettingsSchema` (discriminated union `'UPI' \| 'BANK_ACCOUNT'`) | `200` payout profile record *(writes to raw SQL table!)* |
| `POST /api/payments/webhook` | Cashfree HMAC-SHA256 | Raw webhook JSON + signature/timestamp headers | `200` processes `PAYMENT_SUCCESS_WEBHOOK` / `FAILED`; `401` invalid sig |
| `POST /api/payments/payout-webhook` | Cashfree HMAC-SHA256 | Raw payout webhook JSON | `200` **only updates `WebhookLog` / `AuditLog`; never calls `SettlementService`** |
| `POST /api/payments/refund-webhook` | Cashfree HMAC-SHA256 | Raw refund webhook JSON | `200` **only updates `Payment` & logs; never calls `DisputeRefundService`** |
| `POST /api/payments/upi/create-order` | `CLIENT`, `ADMIN` | `createUpiOrderBodySchema` (`amountInr > 0`, optional IDs) | `201` `{ paymentId, upiOrderId, upiUri, qrCodeDataUrl, ... }` |
| `POST /api/payments/upi/submit-utr` | `CLIENT` owner, `ADMIN` | `submitUtrSchema` (`orderId`, `utr` 8-22 chars) | `200` sets `PENDING_REVIEW`; `400` duplicate/format |
| `GET /api/payments/upi/status` | `CLIENT` owner, `ADMIN` | `?orderId=...` | `200` payment status (+ lazy `EXPIRED` calc) |
| `POST /api/payments/upi/webhook` | UPI HMAC-SHA256 | Raw JSON `{ eventType, orderId, utr, status }` | `200` updates status to `PENDING_REVIEW` only (never credits wallet) |
| `GET /api/admin/deposits` | `ADMIN` | None | `200` `PENDING`/`PENDING_REVIEW` deposits |
| `POST /api/admin/deposits/approve` | `ADMIN` | `{ orderId, bankUtr, adminNotes? }` | `200` credits user wallet atomically (`balance` + `balancePaise`) |
| `POST /api/admin/deposits/reject` | `ADMIN` | `{ orderId, reason }` | `200` marks payment `FAILED` |
| `GET /api/admin/settlements` | `ADMIN` | None | `200` `PENDING`/`IN_FLIGHT` `SettlementTransfer` records |
| `POST /api/admin/settlements/confirm` | `ADMIN` | `{ settlementId, bankUtr, payoutRail?, adminNotes? }` | `200` marks transfer `SUCCESS`, milestone `RELEASED`, decrements escrow |

## Database Schema Overview (`prisma/schema.prisma`, 438 Lines, 20 Models)

- **Core Marketplace & Escrow (12 tables — in `migrations/20261002171926_init`)**:
  - `users` (`id`, `email`, `password_hash`, `role`, `balance` `Float`, `balance_paise` `Int`, `github_profile`, `dev_score`)
  - `projects` (`id`, `client_id`, `title`, `description`, `budget` `Float`, `budget_paise` `Int`, `skill_tags` JSON text, `status`)
  - `proposals` (`id`, `project_id`, `freelancer_id`, `bid_amount` `Float`, `bid_amount_paise` `Int`, `ai_match_score`, `status`; `@@unique([projectId, freelancerId])`)
  - `contracts` (`id`, `project_id` `@unique`, `client_id`, `freelancer_id`, `total_amount` + `paise`, `escrow_balance` + `paise`, `status`)
  - `milestones` (`id`, `contract_id`, `amount` + `paise`, `sequence_order`, `status`, `due_date`, `review_deadline`; `@@unique([contractId, sequenceOrder])`)
  - `deliverables` (`id`, `milestone_id` `@unique`, `file_name`, `file_url`, `sha256_checksum`, `submission_notes`)
  - `disputes` (`id`, `milestone_id` `@unique`, `raised_by_id`, `reviewer_id`, `reason`, `status`, `ruling`, `ruling_notes`, `resolved_at`)
  - `dispute_evidence` (`id`, `dispute_id`, `submitted_by_id`, `file_url`, `sha256_checksum`, `description`)
  - `escrow_transactions` (`id`, `contract_id`, `milestone_id`, `from_user_id`, `to_user_id`, `amount` + `paise`, `type`, `status`, `provider_payment_id` `@unique`)
  - `audit_logs` (`id`, `actor_id`, `entity_name`, `entity_id`, `action`, `previous_state`, `new_state`, `prev_hash`, `verification_hash`, `timestamp`)
  - `gigs` (`id`, `freelancer_id`, `category`, `tiers` JSON text) & `orders` (`id`, `gig_id`, `client_id`, `tier_name`, `amount` `Float` **missing `amountPaise`**)
- **Payments, Payouts & Idempotency (8 tables — missing from `migrations/`)**:
  - `payments`, `payment_events`, `webhook_logs`, `settlement_transfers`, `refunds`, `payment_reconciliations`, `idempotency_records`, `vendor_payout_profiles`.
- **Shadow Raw-SQL & Legacy Artifacts**:
  - `SettlementService.ensureTablesExist()` (`settlement-service.ts:38-91`) executes raw SQL `CREATE TABLE IF NOT EXISTS` creating `user_payout_methods`, `settlement_admin_alerts` (absent from Prisma), and a **conflicting** `settlement_transfers` table schema missing `payout_mode`, `processed_by_admin_id`, and `admin_notes`.
  - Root `postgres_freelance_ledger.sql` defines an incompatible 8-table schema (`SERIAL` integer PKs, `evidence` instead of `deliverables`) unrelated to Prisma models.

---

# 5. Core Implementation Breakdown

1. **`src/core/engine-01-os/escrow-fsm.ts` (233 lines)** — *Authoritative State Machine*
   - **Exports**: `EscrowFsmValidator`, `globalEscrowFsm`, `TransitionValidationResult`.
   - **Core Logic**: Defines `TERMINAL_STATES = Set(['RELEASED', 'REFUNDED'])` (`L19`) and a declarative `TRANSITIONS` array spanning all 12 `EscrowStatus` values (mapping legacy DB `'PENDING'` -> `'AWAITING_DEPOSIT'` at `L183-184`). `validateTransition(currentState, action, actorRole)` checks terminal lock, matches `from` + `action`, and checks `allowedRoles`. `getAvailableActions()` powers UI action derivation.
   - **Connections**: Imported by `contract-manager.ts`, `ledger.ts`, `watchdog.ts`, `/api/contracts/route.ts`, `/api/contracts/[id]/milestones/route.ts`, and `/api/contracts/[id]/fund-from-wallet/route.ts`.

2. **`src/core/engine-01-os/watchdog.ts` (120 lines) & `mutex.ts` (63 lines)** — *Review Timeout & Mutual Exclusion*
   - **Exports**: `WatchdogScheduler`, `globalWatchdog`, `WatchdogTimeoutResult`; `KeyedMutex`, `globalKeyedMutex`.
   - **Core Logic**: `KeyedMutex` maintains an in-memory `Map<string, Promise<void>>` queue per key with timeout guards (default 5000ms on `acquire()`, 15000ms on `runExclusive()`). `WatchdogScheduler.processOverdueMilestones(now)` queries `milestones` where `status IN ('UNDER_REVIEW', 'SUBMITTED')` and `reviewDeadline <= now`, locks each `milestone.id` via `globalKeyedMutex`, validates `TIMEOUT_WATCHDOG` via `globalEscrowFsm` with role `'SYSTEM'`, updates milestone status to `'REVIEW_TIMEOUT'` (intentionally **not** auto-releasing funds), and logs to `globalAuditLogger`.
   - **Connections**: Triggered only by CLI `scripts/run-watchdog.ts` or Vitest (`tests/engine-01-os/watchdog.test.ts`); creates a circular dependency between Engine 01 and Engine 03 (`watchdog.ts` imports `audit-logger.ts`, while `ledger.ts`/`contract-manager.ts` import Engine 01).

3. **`src/core/engine-02-dsa-se/evidence-tree.ts` (241 lines)** — *Hierarchical Merkle Evidence Tree*
   - **Exports**: `EvidenceTreeManager`, `globalEvidenceTreeManager`, `EvidenceNode`, `TreeVerificationResult`, `MerkleProofStep`, `InclusionProof`.
   - **Core Logic**: Recursive N-ary Merkle tree over node types (`ROOT`, `CLAIM`, `DELIVERABLE`, `TEST_LOG`, `COMMUNICATION`). Leaf nodes bind `merkleHash = payloadChecksum`; internal/root nodes compute `SHA256(payloadChecksum + ":" + children.map(c => c.merkleHash).join("|"))`. Includes `visited` set cycle detection, full-tree tamper pinpointing (`verifyTreeIntegrity`), O(height) sibling inclusion proof generation (`generateInclusionProof`), and verification (`verifyInclusionProof`).
   - **Connections**: Called by `ContractManager.getDisputeWithEvidenceTree()` (`contract-manager.ts:674`) via `Sha256Hasher` (`hasher.ts`). Note frontend `MerkleTreeVisualizer.tsx` implements its own independent browser SHA-256 copy using `syncSha256Hex`.

4. **`src/core/engine-02-dsa-se/rag-contract-generator.ts` (395 lines) & `rag-knowledge-base.ts` (499 lines)** — *Multimodal Contract Synthesis*
   - **Exports**: `RagContractGenerator`, `RagContractInput`, `RagContractGenerationResult`; `VectorSpaceRetriever`, `globalVectorRetriever`, `MILESTONE_KNOWLEDGE_CORPUS`, `tokenizeText`.
   - **Core Logic**: `VectorSpaceRetriever` builds an in-memory TF-IDF inverted vector index over curated software project WBS templates (`MILESTONE_KNOWLEDGE_CORPUS`). `RagContractGenerator.generateMilestones(input)` retrieves top-K templates, redacts Indian phone/email PII from voice transcripts (`redactPii`, `L65`), invokes `callGroqChat()` (`src/lib/groq.ts`), strips `<think>` tags, parses JSON, normalizes milestone amounts/dates (`normalizeAndValidateMilestones`, `L275+`), and falls back to offline heuristic template scaling if Groq errors or lacks an API key.
   - **Connections**: Invoked by `POST /api/contracts/rag-generate` (`src/app/api/contracts/rag-generate/route.ts`).

5. **`src/core/engine-03-dbms/contract-manager.ts` (758 lines)** — *Domain Aggregate Lifecycle Orchestrator*
   - **Exports**: `ContractManager`, `globalContractManager`, and input DTO interfaces.
   - **Core Logic**: Coordinates `createContractFromProposal` (validates proposal, enforces float sum `Math.abs(totalSplit - bidAmount) <= 0.01`, computes `totalAmountPaise`, seeds `Milestone` rows), `startMilestoneWork` (enforces FR-12 sequential ordering across lower `sequenceOrder` rows under `globalKeyedMutex`), `submitMilestoneDeliverable` (stores checksum + sets 7-day `reviewDeadline`), `approveMilestone` (sets `APPROVED` + upserts `SettlementTransfer` for manual UPI payout), `raiseMilestoneDispute` (creates `Dispute`, freezes milestone `DISPUTED`), `resolveDispute` (delegates to `LedgerCoordinator` release/refund then updates `Dispute`), and `getDisputeWithEvidenceTree`.
   - **Connections**: Central bridge used by `/api/contracts/*`, `/api/contracts/[id]/milestones`, `/api/disputes/*`.

6. **`src/core/engine-03-dbms/ledger.ts` (494 lines)** — *ACID Double-Entry Conservation Coordinator*
   - **Exports**: `LedgerCoordinator`, `globalLedgerCoordinator`, `DepositEscrowInput`, `ReleaseEscrowInput`, `RefundEscrowInput`, `TransactionReceipt`.
   - **Core Logic**: Executes `depositEscrow`, `releaseMilestoneEscrow`, and `refundMilestoneEscrow` inside `globalKeyedMutex.runExclusive(contractId)` + `prisma.$transaction`. Updates **both** legacy `Float` (`balance`, `escrowBalance`) and `Int` (`balancePaise`, `escrowBalancePaise`) columns simultaneously, writes append-only `EscrowTransaction` (`DEPOSIT`/`LOCK`/`RELEASE`/`REFUND`), logs via `AuditLogger` inside `tx`, and auto-promotes the next `PENDING` milestone to `FUNDED` upon release when remaining escrow covers it.
   - **Connections**: Called by `ContractManager` and contract API action routes.

7. **`src/core/engine-03-dbms/audit-logger.ts` (169 lines)** — *Hash-Chained Audit Log*
   - **Exports**: `AuditLogger`, `globalAuditLogger`, `AuditEntryInput`, `AuditVerificationResult`.
   - **Core Logic**: `computeRecordHash()` hashes `${actorId}:${entityName}:${entityId}:${action}:${newState}:${timestamp.toISOString()}:${prevHash}` (`L31`). `logAction(entry, tx?)` fetches the newest `AuditLog` (`orderBy: { timestamp: 'desc' }`) to link `prevHash` -> `verificationHash`. `verifyAuditChain()` reads all `audit_logs` into RAM (`findMany`), rebuilds linked-list ordering via a `Map<prevHash, row>`, and recomputes hashes row-by-row.
   - **Connections**: Used across all engines (`watchdog.ts`, `contract-manager.ts`, `ledger.ts`, payment services, `/api/audit-logs`, `create-demo-project.ts`).

8. **`src/core/engine-03-dbms/payments/upi-payment-service.ts` (743 lines)** — *Active UPI Deposit & Manual Settlement Engine*
   - **Exports**: `UpiPaymentService`, `CreateUpiOrderInput`, `UpiOrderResponse`, `UpiDecodedQr`, `DuplicateUtrError`.
   - **Core Logic**: Generates NPCI `upi://pay` URIs & PNG data URLs (`createOrder` for `WALLET_TOPUP` or `CONTRACT_ESCROW`), records client UTR claims without crediting balances (`submitClientUtr`), executes atomic admin deposit approvals crediting `user.balance`/`balancePaise` (`approveDepositVerification`) or rejections (`rejectDepositVerification`), processes manual admin bank payouts (`recordManualSettlement`) which debit contract escrow and transition milestones to `RELEASED`, and verifies HMAC-SHA256 webhook signatures with 300s timestamp window (`verifyWebhookSignature`).
   - **Connections**: Backed directly by `/api/payments/upi/*` and `/api/admin/{deposits,settlements}/*`.

9. **`src/lib/auth-service.ts` (440 lines)** — *Hybrid Auth & Role Synchronization*
   - **Exports**: `AuthService`, `PINNED_PERSONAS`, `AuthenticatedUser`, `AuthSuccessResult`, `DemoPersonaConfig`.
   - **Core Logic**: Defines 7 `PINNED_PERSONAS` (with hardcoded UUIDs and emails) and `MASTER_DEMO_PASSWORDS` (`Password123!`, `VAIBHAV2667`) checked in non-production. Falls back from local `bcryptjs` verification to Supabase password grant (`loginWithSupabase`), then upserts Supabase OAuth users (`syncSupabaseUser`) while mapping known admin emails to `'ADMIN'` and blocking `'ADMIN'`/`'REVIEWER'` privilege escalation in production.
   - **Connections**: Consumed by `/api/auth/{login,callback,oauth-callback,google}`.

10. **`src/middleware.ts` (239 lines)** — *Edge Session Verification & Header Injection*
    - **Exports**: `middleware`, `config`.
    - **Core Logic**: Bypasses static assets (`.svg`, `.png`, `.mp4`, `.webm`, etc.) and `PUBLIC_EXACT_ROUTES` (`/`, `/login`, `/auth/callback`, `/api/telemetry`, `/api/auth/*`). For routes starting with `PROTECTED_PREFIXES` (`/dashboard`, `/projects`, `/gigs`, `/disputes`, `/contracts`, `/audit`, `/settings`, `/admin`), parses cookie `escrow_session`, verifies base64url HMAC-SHA256 signature via Web Crypto `subtle.verify` + `constantTimeEqual`, redirects invalid sessions to `/login?redirect=...`, and forwards `x-user-id`, `x-user-role`, `x-user-email` headers.
    - **Connections**: Works in tandem with `SessionService` (`src/core/engine-04-web/session.ts`) and `RbacEnforcer` (`src/core/engine-04-web/rbac.ts`).

---

# 6. Bugs, Tech Debt, Security & Performance Audit

## Bugs & Edge Cases

1. **Three Incompatible Settlement Flows & Double-Debit Vulnerability**:
   - `ContractManager.approveMilestone` (`src/core/engine-03-dbms/contract-manager.ts:397-425`) sets milestone `APPROVED` and upserts `SettlementTransfer` (`status: 'PENDING'`, `payoutMode: 'MANUAL_UPI'`, 5% platform fee).
   - If the client triggers `RELEASE_ESCROW` via `POST /api/contracts` (`contracts/route.ts:198-217`) or `POST /api/contracts/[id]/milestones` (`milestones/route.ts:148-170`), `LedgerCoordinator.releaseMilestoneEscrow()` (`src/core/engine-03-dbms/ledger.ts:190-350`) credits `freelancer.balance` 100%, decrements `contract.escrowBalance`, sets milestone `RELEASED`, and **leaves the `PENDING` `SettlementTransfer` orphaned**.
   - Conversely, when Admin calls `/api/admin/settlements/confirm` -> `UpiPaymentService.recordManualSettlement()` (`upi-payment-service.ts:536-709`), it **only checks `status === 'DISPUTED'` (`L583`) and never checks `milestone.status === 'RELEASED'`**, nor does it credit `user.balance`. If a contract holds escrow for Milestone 2, confirming the orphaned transfer **double-debits `contract.escrowBalance`**!
   - Meanwhile `SettlementService` (`settlement-service.ts:556-565`) deducts 100% escrow while crediting freelancer 95% (`netDisbursedPaise`), violating zero-sum ledger conservation ($\sum \Delta \ne 0$) and lacks any mutex in `finalizeSettlementSuccess` (`L515-648`).
2. **Dead Payment Webhook Wiring (`payout-webhook` & `refund-webhook`)**:
   - `src/app/api/payments/payout-webhook/route.ts` and `src/app/api/payments/refund-webhook/route.ts` verify signatures and log to `WebhookLog`/`AuditLog`, but **never invoke `SettlementService.finalizeSettlementSuccess()`/`finalizeSettlementFailure()` or `DisputeRefundService.handleRefundWebhook()`**.
3. **Volatile State & Invalid FSM Statuses in Unwired `DisputeRefundService` (`dispute-refund-service.ts`)**:
   - Stores canonical refund records in an in-memory `Map` (`L26`).
   - Writes non-FSM milestone statuses `'PARTIALLY_REFUNDED_PENDING'` (`L163`) and `'REFUND_FAILED'` (`L455`) absent from `EscrowStatus` (`src/types/index.ts:3-15`).
   - Webhook idempotency checks `{ contractId: refundData.order_id, type: 'REFUND', status: 'COMPLETED' }` instead of `providerPaymentId`/`milestoneId`, falsely rejecting legitimate second-milestone refunds on the same contract.
4. **Partial Refund Clobbers Parent Contract & Audit State (`src/core/engine-03-dbms/ledger.ts:444-475`)**:
   - `refundMilestoneEscrow()` sets parent `contract.status = 'REFUNDED'` whenever `updatedContract.escrowBalance <= 0` even when earlier milestones are `'RELEASED'`, and unconditionally writes `newState: 'REFUNDED'` into the contract `AuditLog` even on partial refunds.
5. **Non-Atomic Split Transaction in `ContractManager.resolveDispute` (`contract-manager.ts:520-597`)**:
   - Executes fund release/refund inside `LedgerCoordinator`'s `$transaction` (Tx 1) and updates `dispute.update({ status: 'RESOLVED' })` + audit log in a separate transaction (Tx 2); if Tx 2 fails, funds move while the dispute stays `OPEN`.
6. **Sequential Work Bypass (`contract-manager.ts:311`)**:
   - `submitMilestoneDeliverable` accepts `status === 'FUNDED'`, allowing freelancers to bypass `startMilestoneWork` and its FR-12 sequential prior-milestone dependency guard.
7. **Contract Split Precision & Negative AI Milestone Edge Cases**:
   - `ContractManager.createContractFromProposal` (`contract-manager.ts:109`) accepts float tolerance `Math.abs(totalSplit - proposal.bidAmount) > 0.01`, allowing a 1-paisa discrepancy between `totalAmountPaise` and `sum(milestone.amountPaise)`.
   - `RagContractGenerator` (`L275-315`) absorbs residual rounding into the final milestone (`L307-311`); if LLM allocations exceed `targetTotal` by more than `last.amount`, the final milestone amount turns negative. Modal UI allows `< 0.05` balance drift (`RagContractNegotiatorModal.tsx:274`) while backend rejects `> 0.01`.
8. **Cryptographic Audit Chain Bugs (`src/core/engine-03-dbms/audit-logger.ts`)**:
   - `computeRecordHash` (`L30-31`) omits `previousState` from the SHA-256 input payload.
   - `logAction` skips acquiring `audit_chain` mutex when `tx` is supplied, risking chain forks under concurrent transactions.
   - `verifyAuditChain()` (`L83-166`) does not enforce index 0 `prevHash === 'GENESIS'` and loops `while (byPrevHash.has(currentPrev))` (`L115`) without cycle termination (`visited` guard), risking an infinite hang on corrupt/cyclic `prevHash` data.
9. **FSM vs RBAC vs Route Drift**:
   - `RbacEnforcer.canExecuteContractAction` (`rbac.ts:104-124`) permits `ADMIN` on `DEPOSIT`, `START_WORK`, `SUBMIT_DELIVERABLE`, `APPROVE_MILESTONE`, `RAISE_DISPUTE`, `TIMEOUT_WATCHDOG`, whereas `EscrowFsmValidator` (`escrow-fsm.ts`) omits `'ADMIN'` from `allowedRoles` on all of those transitions; `REVIEW_TIMEOUT -> RELEASE_ESCROW` allows `FREELANCER` in `escrow-fsm.ts` (`L91`) and `/api/contracts/route.ts` (`L198-209`), but `rbac.ts:112-113` denies `FREELANCER` and `/api/contracts/[id]/milestones/route.ts:148` allows `CLIENT` too.
10. **ASCII-Only Client SHA-256 (`src/lib/crypto-hash.ts:34-114`)**:
    - `syncSha256Hex()` iterates raw UTF-16 code units (`ascii.charCodeAt(i)`) without UTF-8 encoding, generating wrong digests whenever input contains non-ASCII text such as `₹` (`InteractiveEscrowPlayground.tsx`, `MerkleTreeVisualizer.tsx`).
11. **OAuth PKCE Missing `code_verifier` & Payment History Misreporting**:
    - `/api/auth/callback` & `/api/auth/oauth-callback` POST `{ auth_code: code }` to Supabase `/auth/v1/token?grant_type=pkce` without `code_verifier`.
    - `GET /api/payments/history` (`history/route.ts:50`) hardcodes `paymentMethod: 'Cashfree Gateway (UPI/Netbanking/Cards)'` even for `provider === 'UPI'`.
    - `GET /api/telemetry` (`src/lib/telemetry.ts:188,211`) groups `APPROVED` and `SETTLING` milestones under `SETTLED:${releasedCount}` and drops `PENDING`/`REFUND_PENDING`/`REFUNDED`.

## Security Risks

1. **Unauthenticated `x-user-id` Impersonation in Non-Production (`src/core/engine-04-web/session.ts:151-167`)**:
   - Whenever `NODE_ENV !== 'production'`, `SessionService.getSessionFromHeaders()` trusts an arbitrary caller-supplied `x-user-id` HTTP header **before** checking the HMAC cookie, querying Prisma and elevating the request to that user (including `ADMIN`/`REVIEWER`). Meanwhile the frontend relies on `x-user-id` for sidebar role switching (`AppShell.tsx`), which breaks completely under `NODE_ENV === 'production'`.
2. **Hardcoded Credentials, Secrets & Supabase Tokens**:
   - `src/app/login/page.tsx:84-137` and orphaned `src/components/showcase/PersonaQuickLaunchpad.tsx:31-84` embed `Password123!` for all 4 demo accounts (including `admin@escrow.local`) in client JS bundles **even in production** (`SHOW_DEMO_CREDENTIALS` only hides the button/footnote on `/login`, not the `PERSONAS` array or auto-login handlers).
   - `src/lib/auth-service.ts:106-110,254-262` hardcodes a fallback Supabase URL, Supabase anon JWT, and personal/demo admin email strings (`FIXED_ADMIN_EMAIL`, `AUTHORIZED_ADMIN_EMAILS`).
   - `src/middleware.ts:10` and `src/core/engine-04-web/session.ts` fall back to a hardcoded 32+ char session secret in non-prod.
3. **Production DB Startup Lock & Fake Payment Fallback (`src/lib/db.ts`, `src/lib/cashfree.ts`)**:
   - `src/lib/db.ts:3,25-31` throws a fatal error in production/Vercel if `DATABASE_URL` lacks the literal Supabase project ID `'aktpmfmienqimltzaoyq'`.
   - `src/lib/cashfree.ts:69-78,124-137` returns simulated `PAID` / `SUCCESS` gateway responses in non-production whenever Cashfree env vars are unset.
4. **Public Telemetry IP-Spoof Rate-Limit DoS (`src/lib/telemetry.ts:63-119`, `src/app/api/telemetry/route.ts`)**:
   - Outside Vercel (`VERCEL !== '1'` and `TRUSTED_IP_HEADER` unset), `extractTelemetryClientIp()` trusts client-controlled `x-real-ip` and `x-forwarded-for`. An attacker sending 1,024 requests with spoofed IPs fills `RATE_LIMIT_MAX_BUCKETS (1024)` and triggers global `429` DoS for all legitimate landing-page visitors for up to 60 seconds.
5. **Cross-Tenant Data Exfiltration to External LLM (`src/app/api/contracts/rag-generate/route.ts:69-77`)**:
   - Fetches completed contracts globally (`where: { status: { in: ['RELEASED', 'COMPLETED'] } }` with **no** tenant/user scoping) and injects other users' `project.title`, `description`, and `milestones` directly into outbound Groq Cloud prompts.
6. **Privilege Escalation, IDOR & Replay Gaps**:
   - `POST /api/auth/oauth-callback` (`L94`) permits self-assigning `REVIEWER` in non-production.
   - `SettlementService.registerPayoutMethod` (`settlement-service.ts:177-184`) contains a `NODE_ENV === 'test'` backdoor clearing an existing user's `beneficiaryId` on collision instead of throwing.
   - `POST /api/payments/upi/webhook` (`upi/webhook/route.ts`) verifies HMAC/timestamp (`verifyWebhookSignature`) but has **no webhook event deduplication/replay table check** (unlike Cashfree webhooks).
   - `POST /api/orders` creates `Order` rows without checking `User.balance` or escrow.
   - `src/middleware.ts` does not gate `/rtm` (`PROTECTED_PREFIXES` omits `/rtm`) or `/api/*` directly (API auth relies entirely on every route calling `getSessionFromHeaders`).

## Performance Bottlenecks

1. **`AuditLogger.verifyAuditChain()` Full-Table Memory Load (`audit-logger.ts:83-166`)**:
   - Calls `prisma.auditLog.findMany()` with no pagination or limit on every `GET /api/audit-logs` request (`audit-logs/route.ts`), loading the entire history into JS memory and rebuilding an ordered map in O(N) RAM.
2. **Continuous Client Polling Without Visibility Pause or Slim Snapshot**:
   - `src/app/dashboard/page.tsx:154,171` polls `GET /api/contracts` (full nested contracts/milestones/deliverables/parties payload for *all* contracts) every 5 seconds regardless of `document.hidden`, bypassing the lightweight single-contract `StatePoller` endpoint `GET /api/contracts/[id]/milestones`.
3. **Unawaited Async SQLite PRAGMAs (`src/lib/db.ts:76`)**:
   - `void configureSqlitePragmas(...)` fires `PRAGMA journal_mode = WAL`, `busy_timeout = 5000`, etc. concurrently without awaiting before the first Prisma query executes; also omits `PRAGMA foreign_keys = ON`.
4. **Heavy Asset Preloads & Multiple Animation Loops**:
   - `/login` mounts multiple video clips (`RealisticAiVideoAvatar`: 5 `<video>` tags), GSAP/rAF loops (`InteractiveMonkeyAvatar`, `MechanicalEscrowVault`), and `public/` + `assets/` carry large unoptimized media/PDF/HTML artifacts.
5. **Non-Distributed Locking & Rate-Limiting**:
   - `KeyedMutex` (`mutex.ts`), `DisputeRefundService.refundRecords`, and `telemetry.ts` in-memory `Map`s cannot coordinate across multiple Node workers or serverless Vercel invocations.

## Code Quality & Maintainability

- **`TODO` / `FIXME` / `XXX` / `HACK` / Type Suppressions**:
  - Word-boundary grep across `src/`, `tests/`, `scripts/`, `.github/`, `docs/` found **0** `TODO`/`FIXME`/`XXX`/`HACK` comments.
  - Found **1** TypeScript suppression: `// @ts-expect-error dynamic style assignment` at `src/lib/caret-coords.ts:62`.
- **Orphaned & Duplicate Code**:
  - **8 orphaned components** never imported by any active page: `DepositButton.tsx`, `PaymentHistoryTable.tsx`, `PayoutSettings.tsx` (plus their transitive-only children `CashfreeCheckoutModal.tsx`, `ReceiptModal.tsx`), and landing showcase widgets `AcademicFooter.tsx`, `EngineArchitectureGrid.tsx`, `InteractiveEscrowPlayground.tsx`, `PersonaQuickLaunchpad.tsx`.
  - **2 duplicate Cashfree clients**: `src/lib/cashfree.ts` (static methods) vs `src/core/engine-03-dbms/payments/cashfree-gateway.ts` (instance methods).
  - **Duplicate contract action dispatchers**: `POST /api/contracts/route.ts` and `POST /api/contracts/[id]/milestones/route.ts` duplicate the same `switch (action)` state transitions with divergent RBAC rules.
  - **Duplicate PR templates**: `.github/pull_request_template.md` and `.github/PULL_REQUEST_TEMPLATE/pull_request_template.md`.
- **Hardcoded Paths & Documentation/Spec Drift**:
  - Multiple docs (`AGENTS.md:11`, `docs/development/project-status.md:4`, `docs/source-material/README.md:30-31`), 5 Python scripts (`generate_gate1_presentation.py:286`, `generate_presentation_diagrams.py:17`, `generate_light_diagrams.py:17`, `generate_engine04_diagram.py:11`, `generate_simple_architecture_diagram.py:11`), and 1 JS script (`generate-pdf.js:971`) hardcode stale `/home/nethunter/Collage/BIG_PROJECT` (or space-typo `/home/nethunter/Collage /BIG_PROJECT/`) paths or Desktop export paths.
  - **Severe Docs-vs-Code Drift**:
    - `README.md` (`L77,353-384`), `AGENTS.md` (`L64`), and `project-status.md` (`L31`) claim real payment gateways, RAG contract drafting, and integer paise guards are "Out-of-Scope" / "YET TO BE IMPLEMENTED", whereas `ADR-011` (`Proposed`) and `REAL-PAYMENT-COMPLETION-REPORT.md` claim simulated wallets were "completely removed" in favor of real-only Cashfree. Reality is a 3-rail hybrid where both Cashfree PG and simulated wallets remain live, while Cashfree Payouts (`SettlementService`) & Refunds (`DisputeRefundService`) are un-wired.
    - `docs/api/openapi.yaml` & `docs/api/api-design.md` specify 4 non-existent endpoints (`POST /api/auth/register`, `GET /api/contracts/[id]`, `GET /api/developers`, `POST /api/analyze-github`), omit ~22 implemented payment/admin/AI/auth routes, specify wrong cookie names (`session_token`, `SameSite=Strict` vs `escrow_session`, `lax`), wrong deliverable payload keys (`deliverableUrl` vs `fileUrl` + `sha256Checksum`), and `Idempotency-Key` header support not present in `/api/contracts`.
    - `src/core/engine-02-dsa-se/rtm.ts` FR-01..12 / NFR-01..05 numbering contradicts `docs/development/implementation-audit.md` and `docs/requirements/requirements.md` FR-01..12 / NFR-01..10 numbering; `rtm.ts` also hardcodes 100% pass metrics statically.
    - `EngineArchitectureGrid.tsx:53-85` links to nonexistent test filenames (`fsm.test.ts`, `mutex.test.ts`, `evidence-tree.test.ts`, `rtm.test.ts`).
- **Misleading / Self-Referential Tests**:
  - `tests/unit/payments/amount-conversion.test.ts:9-96` defines `class AmountConverter` locally inside the test file and tests that mock class instead of any `src/` module.
  - `tests/integration/payments/webhook.test.ts:8-102` tests a local `class PaymentWebhookProcessor` rather than `src/app/api/payments/webhook/route.ts`.
  - `tests/engine-04-web/api-rbac-adversarial.test.ts:9` imports `disputes/[id]/ruling/route` without ever invoking it; `tests/security/payment-security.test.ts:198-201` tests native `JSON.parse` rather than an API handler; `tests/engine-04-web/ui-interactions.test.tsx:127` skips actual focus-trap verification.

---

# 7. Gaps & Missing Pieces

1. **Unfinished Core Infrastructure**:
   - **No File Upload / Storage Pipeline**: Frontend pages (`dashboard/page.tsx:329`, `disputes/page.tsx:216`) fabricate `https://storage.escrow.local/...` URLs after hashing files in-browser; there is no `/api/upload` endpoint, multipart streaming, size/MIME check, or local/S3 object storage (`DELIVERABLES_STORAGE_PATH` is dead config).
   - **Missing Documented Endpoints**: `POST /api/auth/register` (`registerSchema` exists in `src/lib/validation/index.ts:14-19` with no route handler), `GET /api/contracts/[id]`, `GET /api/developers`, `POST /api/analyze-github`, and `GET /api/projects` pagination/search filtering.
   - **Unwired Cashfree Payouts & Refunds**: `SettlementService`, `DisputeRefundService`, `/api/payments/payout-webhook`, `/api/payments/refund-webhook`, `DepositButton.tsx`, `CashfreeCheckoutModal.tsx`, `PaymentHistoryTable.tsx`, and `PayoutSettings.tsx` exist in isolation and are disconnected from active pages or domain settlement execution.
   - **Watchdog Automation & Escrow-Free Orders**: No Vercel Cron / background trigger invokes `WatchdogScheduler` automatically (and its auto-release step claimed in docs is unimplemented); `POST /api/orders` creates unbonded gig orders with no wallet debit or escrow contract creation; `IdempotencyRecord` is never checked in `/api/contracts`.
   - **Real Skill Matching**: `User` has no `skills` column; `POST /api/proposals:106` fabricates `projectSkills.slice(0, 3)` as the freelancer's skills.
   - **Unimplemented Phase 2 Roadmap Items**: Browser-native WebRTC P2P video calls documented in `README.md` do not exist (`useVoiceNegotiation` records local microphone clips for `/api/contracts/transcribe` instead).

2. **UI/UX Error States & Flow Gaps**:
   - `src/components/payments/PaymentHistoryTable.tsx` silently injects fabricated mock transactions when the API request fails.
   - `src/app/dashboard/page.tsx` does not surface freelancer `REVIEW_TIMEOUT` claim or `RAISE_DISPUTE` actions, and background polling swallows failures.
   - `src/app/gigs/page.tsx` hardcodes Basic/Premium tier prices and delivery days on creation and exposes no search/category/pagination UI despite API support; `/api/orders` has no UI order management page.
   - `src/app/disputes/page.tsx` renders `MerkleTreeVisualizer` with hardcoded demo exhibits when no dispute is active (`L365`) and renders `Submit Evidence` controls to `REVIEWER` (`L395`).
   - `src/components/layout/AppShell.tsx` notification bell/badge is static decoration, and its sidebar role switcher only works under non-prod `x-user-id` spoofing.

3. **Test Coverage & CI/CD Gaps**:
   - **67 of 125 `src/` files (53.6%) are completely unreferenced by any test** (plus `2` imported/mocked without exercising real runtime behavior: `disputes/[id]/ruling/route.ts` and `lib/groq.ts`): **26 of 40 API routes** (25 unimported + `ruling/route.ts`), **all 15 untested App Router page/layout/error files** (only `src/app/page.tsx` has a UI test), **24 of 31 UI components**, `src/hooks/*`, and `src/lib/vault-audio.ts` have zero effective automated test coverage.
   - **No Live Browser E2E Suite**: Playwright (`1.63.0`) is used only for demo/PDF scripts (`scripts/demo-login-mascot.js`, `generate-pdf.js`, `capture-zapier-workflow.js`), not automated regression tests.
   - **CI Gaps (`.github/workflows/verify-pr.yml`)**: Does not run `npm run build` (SSR/RSC/bundling failures go uncaught in PRs), `./scripts/lint`, `./scripts/security-check`, or ESLint, and uses `prisma db push --skip-generate` instead of valid versioned Prisma migrations.
