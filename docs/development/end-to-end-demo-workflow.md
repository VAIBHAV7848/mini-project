# GigaFlow — End-to-End Live Workflow Playbook (All 4 Roles)

> **Institution:** KLE Technological University (Dr. M. S. Sheshgiri College of Engineering & Technology, Belagavi)
> **Department:** Computer Science and Engineering | **Theme 01 · Team 07**
> **Live Production Platform:** [https://giga-flow.vercel.app](https://giga-flow.vercel.app)
> **Local Development URL:** `http://localhost:3000` (`npm run dev`)
> **Repository:** [https://github.com/VAIBHAV7848/mini-project](https://github.com/VAIBHAV7848/mini-project)

---

## 1. Team & Engine Ownership Mapping

| Team Member | Roll | Core Engine | Technical Focus Demonstrated Live |
| :--- | :---: | :--- | :--- |
| **Vaishnavi Modekar** | 21 | **Engine 01 (OS)** | `KeyedMutex` critical-section locking, Escrow FSM transitions, 7-day Review Watchdog (`REVIEW_TIMEOUT`), FR-12 sequential guard |
| **Darshan Kittur** | 18 | **Engine 02 (DSA & SE)** | N-ary Merkle `EvidenceTree` ($O(V+E)$), streaming SHA-256 tamper detection, Hybrid Vector RAG + Groq `qwen/qwen3.8-27b`, 100% RTM (`17/17`) |
| **Purvi Sammatshetti** | 11 | **Engine 03 (DBMS)** | BCNF PostgreSQL/SQLite schemas, double-entry integer-`paise` ACID ledger, UPI top-up UTR verification, replay-safe settlements |
| **Vaibhav Chavanpatil** | 04 | **Engine 04 (Web)** | Next.js App Router, HMAC session security, 4-role RBAC enforcement, append-only SHA-256 hash-chained Audit Log, Mascot Login & Responsive UI |

---

## 2. Demo Credentials & Environment Rules

| Role | Name | Email | Password | Pre-Seeded Starting State |
| :--- | :--- | :--- | :--- | :--- |
| **CLIENT** | Alice Chen | `client1@escrow.local` | `Password123!` | `₹10,000.00` wallet balance, 2 Open Projects, Contracts 1–6 |
| **FREELANCER** | Charlie Vance | `dev1@escrow.local` | `Password123!` | Assigned to Contracts 1–5; pending proposal (`97.2%`) on Merkle Project |
| **FREELANCER** | Dana Developer | `dev2@escrow.local` | `Password123!` | Assigned to pre-seeded Contract 6 (`FUNDED`, ready for `Start Work`) |
| **REVIEWER** | Hon. Justine | `reviewer1@escrow.local` | `Password123!` | Arbitrates Contract 3 (`DISPUTED`) with Merkle Evidence & AI Brief |
| **ADMIN** | Vaibhav Chavanpatil | `admin@escrow.local` | `Password123!` | Approves UPI deposits (`/admin/finance`), settles payouts, audits hash chain (`/audit`) |

### Important: Role Switching on Vercel vs Localhost

- **On Local (`http://localhost:3000`):** Use the top-bar **Workspace Switcher** to switch roles instantaneously in one tab (`x-user-id` dev header enabled in non-production).
- **On Vercel (`https://giga-flow.vercel.app`):** Production disables header spoofing and enforces signed HTTP-only cookies. Use **Sign Out → `/login`** (or open **Regular Chrome** for Client/Admin and an **Incognito Window** for Freelancer/Reviewer) so both roles run cleanly side-by-side without logging out every step.

---

## 3. End-to-End Lifecycle State Map

```text
[OPEN Project + Proposal]
        │  Groq RAG WBS Drafting (qwen/qwen3.8-27b) + Dual Sign-Off
        ▼
[AWAITING_DEPOSIT] ──(DEPOSIT: Wallet → Escrow Vault)──► [FUNDED]
                                                             │  Freelancer: START_WORK
                                                             ▼
[DISPUTED / Frozen] ◄──(RAISE_DISPUTE)─────────────── [IN_PROGRESS]
        │  Reviewer: Merkle Tree + AI Brief + Ruling         │  Freelancer: SUBMIT_DELIVERABLE (SHA-256)
        ▼                                                    ▼
[RELEASED / REFUNDED]                                 [SUBMITTED_FOR_REVIEW]
                                                             │  Client: APPROVE_MILESTONE
                                                             ▼
                                                         [APPROVED]
                                                             │
                    ┌────────────────────────────────────────┴────────────────────────────────────────┐
                    ▼ (Path A: Client Wallet Release)                                                 ▼ (Path B: Admin Bank/UPI Settlement)
            [RELEASE_ESCROW]                                                                   [/admin/finance → Confirm Settlement]
                    │                                                                                 │
                    └──────────────────────────► [RELEASED] + Reconciled Settlement + Unlocks M2 ◄──┘
```

---

## 4. Step-by-Step Live Walkthrough (Phases 1–7)

### Phase 1 — Platform Entry, Telemetry & Authentication (`/`, `/login`)
1. Open `https://giga-flow.vercel.app` to present the 4-Engine overview and live PostgreSQL telemetry strip (`dbLatencyMs`, active FSM state counts, and chained hashes).
2. Click **Login** (`/login`). Show interactive password-privacy masking on the Mascot Sentinel, then sign in as **Client** (`client1@escrow.local` / `Password123!`).

### Phase 2 — AI Hybrid RAG Negotiation & Contract Creation (`/projects`)
1. Navigate to **Projects** (`/projects`).
2. Select the **Open** project **"Merkle Evidence Tree & Tamper Verification Pipeline"** (Charlie Vance's pending proposal: `₹2,100.00`, `97.2%` match).
3. Click **`Launch AI Negotiator`** to open the **Voice, Chat & RAG Contract Architect** modal.
4. Select a negotiation preset (e.g., **`2-Stage Agile Delivery`**) or append a chat message, then click **`Draft Contract Milestones via RAG`**.
   - **Highlight:** Groq `qwen/qwen3.8-27b` (`mode=GROQ_RAG`) retrieves relevant `KnowledgeChunk` WBS precedents and drafts structured milestones.
5. Verify **`✓ Exact Match (±₹0.01)`** (use **`Auto-Balance`** if editing amounts), check the dual sign-off confirmation, and click **`Approve & Create Contract`**.

### Phase 3 — Atomic Escrow Locking & Optional UPI Top-Up (`/dashboard`, `/settings`, `/admin/finance`)
1. Open **Overview** (`/dashboard`). Under **Needs your attention**, locate the new contract (`Awaiting deposit`) or pre-seeded **Contract 5**.
2. Click **`Deposit Escrow Funds`** (or **`Deposit Escrow`**) and confirm.
   - **Highlight:** Wallet balance debits atomically in integer `paise`, Contract transitions `AWAITING_DEPOSIT` → `FUNDED`, and Protected Escrow KPI increases cleanly.
3. *(Optional UPI Rail Demo)* On **Wallet & Settings** (`/settings`), click **`Top-Up via UPI`** → create an order (`₹500`) → submit a 12-digit UTR (e.g. `412345678901`) → log in as **Admin** (`admin@escrow.local`) on `/admin/finance` → click **Approve Deposit** under **Incoming UPI Deposits**.

### Phase 4 — Freelancer Execution & Cryptographic Deliverable Hashing (`/dashboard`, `/contracts`)
1. Switch to / sign in as **Freelancer** (`dev1@escrow.local` / `Password123!`).
2. *(Optional visual)* Open **Contracts** (`/contracts`) → **`Inspect Pipeline`** to show **FR-12 Sequential Guard** keeping Milestone 2 locked until Milestone 1 is settled.
3. On `/dashboard`, click **`Start Work`** on **Milestone 1** (`FUNDED` → `IN_PROGRESS`).
4. Click **`Submit Deliverable`**, attach any local project file (computes real browser **WebCrypto SHA-256** 64-char hex checksum), enter submission notes, and click **`Sign & Submit`** (`IN_PROGRESS` → `SUBMITTED_FOR_REVIEW`).

### Phase 5 — Client Approval & Dual Settlement Release Paths (`/dashboard` or `/admin/finance`)
1. Sign back in as **Client** (`client1@escrow.local`) → `/dashboard`.
2. On the submitted milestone (`SUBMITTED_FOR_REVIEW`), click **`Approve Work`** (`APPROVE_MILESTONE` → status becomes `APPROVED`). *(Quick fallback: pre-seeded Contract 2 is already in `UNDER_REVIEW`.)*
3. Demonstrate either settlement rail (both reconcile automatically without double-debit):
   - **Path A (Direct Wallet Release on `/dashboard`):** Click **`Release Funds`** (`RELEASE_ESCROW`). Funds move from Escrow to Freelancer wallet, Milestone 2 automatically unlocks (`PENDING` → `FUNDED`), and any pending settlement entry reconciles cleanly as `ESCROW_LEDGER`.
   - **Path B (Admin UPI/Bank Payout on `/admin/finance`):** After Client clicks **`Approve Work`**, sign in as **Admin** (`admin@escrow.local`), open `/admin/finance` → **Pending Payout Settlements**, enter a payout UTR reference, and click **`Confirm Settlement`**.

### Phase 6 — Dispute Freeze, Merkle Evidence Tree & Groq Arbitration Brief (`/disputes`)
1. *(Fastest path)* Sign in as **Reviewer** (`reviewer1@escrow.local`) and open **Disputes** (`/disputes`) — pre-seeded **Contract 3** is already in `DISPUTED` with SHA-256 evidence *(or have Client click **`Freeze & Dispute`** on an active `IN_PROGRESS` milestone first)*.
2. Expand the **Merkle Evidence Tree** visualizer to show deterministic SHA-256 leaf-to-root hashing.
3. Click **`Generate AI Brief`** under **RAG Arbitration Copilot** to synthesize an evidence-grounded Groq `qwen/qwen3.8-27b` recommendation.
4. Select **`Release to Freelancer`** or **`Refund to Client`**, enter ruling notes, and submit the binding decision.

### Phase 7 — Hash-Chained Audit Ledger, AI Copilot & 100% RTM Closure (`/audit`, `/rtm`)
1. Sign in as **Admin** (`admin@escrow.local`) and open **Ledger Audit** (`/audit`).
2. Highlight **Integrity: `Valid`** confirming an unbroken SHA-256 chain (`prevHash → verificationHash`).
3. Ask a question in **Audit & Ledger RAG Copilot** (e.g., `"Summarize escrow releases, disputes, and hash chain integrity"`) and click **`Ask Copilot`**.
4. Open **Traceability Matrix** (`/rtm`) to finish with **`100%` (`17/17`) FR/NFR verification** across all four engines.

---

## 5. Pre-Seeded Contracts Quick-Jump Anchors

| Seeded Entity | Starting State | Immediate Live Action Available |
| :--- | :--- | :--- |
| **Open Project:** Merkle Evidence Tree | `OPEN` (Charlie bid `₹2,100`) | Client: `Launch AI Negotiator` → RAG Draft → Create Contract |
| **Contract 1** | `IN_PROGRESS` (M1 `RELEASED`, M2 locked) | Freelancer / Client: Inspect M2 active work & sequential progression |
| **Contract 2** | `UNDER_REVIEW` (M1 submitted w/ SHA-256) | Client: Instant `Approve Work` → `Release Funds` or Admin Settlement |
| **Contract 3** | `DISPUTED` (M1 frozen w/ evidence) | Reviewer: Instant **Merkle Tree** + **`Generate AI Brief`** + Ruling |
| **Contract 4** | `COMPLETED` (`₹3,000` disbursed) | Any: Show completed audit trail and receipts |
| **Contract 5** | `AWAITING_DEPOSIT` | Client: Instant `Deposit Escrow Funds` (`₹10,000` wallet ready) |
| **Contract 6** | `FUNDED` (`$1,500` locked, Dana `dev2`) | Freelancer (`dev2@escrow.local`): Instant `Start Work` |

---

## 6. Operational Scope Notes (Be Honest If Asked)
- **Authentication:** Use **Email/Password** (`Password123!`). Google OAuth (`/api/auth/google`) requires live Supabase OAuth keys and redirects to an inactive Supabase project fallback if clicked.
- **Payment Rails:** **Internal Wallet Ledger** + **UPI Top-Up / Admin UTR Approval** + **Admin Settlement** work end-to-end in both environments. External Cashfree gateway polling requires live `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY` credentials in production.
- **Microphone Capture:** Browser microphone voice capture in `RagContractNegotiatorModal` uses Groq `whisper-large-v3-turbo` (`HTTPS`/localhost secure context required for mic permission); text chat + presets + RAG contract generation always work without a microphone.
