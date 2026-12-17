# Stage S4: Algorithm and Business Logic Design (6 Sections)

> **Portal Card (`S4 · GATE 2 — ARCHITECTURE AND INTERFACE DESIGN`)**: *"Choose algorithms and data structures, handle boundary cases, and model business rules and state transitions."* (`0 of 6 sections documented`).
> **Authoritative Sources**: `src/core/engine-01-os/*`, `src/core/engine-02-dsa-se/*`, `src/core/engine-03-dbms/*`, `src/lib/crypto-hash.ts`, `src/lib/negotiator-utils.ts`, `docs/architecture/escrow-fsm.md`, `os-concurrency.md`, `dsa-algorithms.md`.

---

## S4.1: Core Algorithms & Data Structures (Engine 02 — DSA & SE)

### 1. Cryptographic Integrity Hashing (`Sha256Hasher` & `crypto-hash.ts`)
- **Server (`src/core/engine-02-dsa-se/hasher.ts`)**: `node:crypto` SHA-256 producing 64-char lowercase hex digests in $O(N)$ bytes; `verifyHashesEqual` checks non-empty strings and `Buffer.byteLength` equality before `crypto.timingSafeEqual` to eliminate timing side-channels.
- **Browser (`src/lib/crypto-hash.ts`)**: Client-side Web Crypto API (`crypto.subtle.digest('SHA-256', ...)`) hashes deliverable/evidence files in memory before submission (`calculateFileSha256`), plus a pure-JS FIPS 180-4 fallback (`syncSha256Hex`) with UTF-8 surrogate-pair encoding.

### 2. N-ary Merkle `EvidenceTree` (`src/core/engine-02-dsa-se/evidence-tree.ts`)
- **Structure**: Hierarchical N-ary tree (`EvidenceNodeType`: `ROOT | CLAIM | DELIVERABLE | TEST_LOG | COMMUNICATION`).
- **Canonical Bottom-Up Merkle Hash (`computeMerkleHashes`)**:
  - Sorts children canonically by `a.id.localeCompare(b.id)` for deterministic root hashes.
  - Leaf node: $\text{merkleHash} = \text{payloadChecksum} = \text{SHA256}(\text{payload})$.
  - Internal/Root node: $\text{merkleHash} = \text{SHA256}(\text{payloadChecksum} + \text{":"} + \text{concat}(\text{child}_1.\text{merkleHash}, \dots, \text{child}_k.\text{merkleHash}))$ (`children.map(c => c.merkleHash).join('')`).
  - Time Complexity: $O(V \log \text{deg} + V + E)$ with cycle detection via `visited` ancestry set.
- **Tamper Localization (`verifyTreeIntegrity`)**: Recomputes hashes post-order in $O(V + E)$, flagging exact `tamperedNodeIds` on mismatch or `CYCLE_DETECTED`.
- **Inclusion Proofs (`generateInclusionProof` / `verifyInclusionProof`)**: Extracts sibling prefix/suffix segments along the root-to-leaf path in $O(d \cdot \text{deg})$ and verifies against `rootHash` via `verifyHashesEqual`.

### 3. Deterministic Heuristic Semantic Proposal Matcher (`src/core/engine-02-dsa-se/matcher.ts`)
Guarantees reproducible proposal scoring (`INV-08`, `ADR-010`) without LLM randomness:
- **Skill Score ($0..100$, weight $0.50$)**: Jaccard similarity over lowercased trimmed skill tokens:
  $$\text{SkillScore} = \frac{|T_{\text{project}} \cap T_{\text{freelancer}}|}{|T_{\text{project}} \cup T_{\text{freelancer}}|} \times 100$$
- **Budget Fit ($0..100$, weight $0.30$)**: Triangular window over $r = \frac{\text{bidAmount}}{\text{project.budget}}$:
  $$\text{BudgetScore} = \begin{cases} \max(0, 100 - |r - 1.0| \times 100) & \text{if } 0.5 \le r \le 1.5 \\ 0 & \text{otherwise} \end{cases}$$
- **Reputation ($0..100$, weight $0.20$)**: $\text{clamp}(\text{devScore}, 0, 100)$.
- **Composite & Ranking**: $\text{Score} = 0.50\cdot\text{Skill} + 0.30\cdot\text{Budget} + 0.20\cdot\text{Rep}$ sorted in $O(M \log M)$ (tie-breakers: `devScore` desc, `submittedAt` asc).

### 4. TF-IDF Vector Space Retriever & RAG Drafting (`rag-knowledge-base.ts`, `rag-contract-generator.ts`)
- Builds smoothed IDF index $\text{IDF}(t) = \ln(1 + N / \text{DF}(t))$ over **9** corpus documents (`MILESTONE_KNOWLEDGE_CORPUS`: **8** domain milestone templates + **1** escrow policy document `kb-escrow-clauses`) plus completed historical contracts, ranks by L2-normalized cosine similarity, redacts PII (emails/phones), invokes Groq LLM (`temperature: 0.1`, 1 JSON-repair retry), and falls back to `generateDeterministicFallback` when offline.

---

## S4.2: Escrow Finite State Machine (`EscrowFsmValidator` — 25 Rules)

Modeled formally in `src/core/engine-01-os/escrow-fsm.ts` as $M = (S, \Sigma, \delta, s_0, F, E)$:
- **States (`EscrowStatus`)**: `AWAITING_DEPOSIT` (aliased from `PENDING`), `FUNDED`, `IN_PROGRESS`, `SUBMITTED`, `UNDER_REVIEW`, `REVIEW_TIMEOUT`, `APPROVED`, `SETTLING`, `REFUND_PENDING`, `DISPUTED`, and absorbing terminal states `F = {RELEASED, REFUNDED}`.

```text
[AWAITING_DEPOSIT] --(DEPOSIT)--> [FUNDED] --(START_WORK)--> [IN_PROGRESS] --(SUBMIT_DELIVERABLE)--> [SUBMITTED]
                                                                    |                                     |
                                                             (RAISE_DISPUTE)            +-----------------+------------------+
                                                                    |                   | (START_REVIEW)                     | (TIMEOUT_WATCHDOG)
                                                                    v                   v                                    v
                                                               [DISPUTED] <------ [UNDER_REVIEW]                       [REVIEW_TIMEOUT]
                                                                 |    |                 |                                    |
                          +--(RESOLVE_REFUND / INITIATE_REFUND)--'    |                 |--(APPROVE_MILESTONE)-----> [APPROVED] --+
                          |                                           |                 |                              |     ^
                          v                                    (RESOLVE_RELEASE)        | (INITIATE_SETTLEMENT)        |     | (SETTLEMENT_FAILED)
                  [REFUND_PENDING]                                    |                 v                              v     |
                          |                                           |             [SETTLING] <-----------------------+-----+
                          v                                           |                 |
                     [REFUNDED]                                       +-----------------+---(RELEASE_ESCROW)---------> [RELEASED]
```

- **Transition Validation (`validateTransition`)**:
  1. Rejects mutations on terminal `RELEASED` / `REFUNDED` (`TERMINAL_STATE_IMMUTABLE`).
  2. Verifies `(currentState, action)` exists in the **25 `RULES`** (`FORBIDDEN_TRANSITION_PATH`).
  3. Verifies `actorRole` is in `allowedRoles` (`UNAUTHORIZED_FSM_ACTOR`).
  4. `assertValidTransition` throws `InvalidStateTransitionError` (`HTTP 400`).

---

## S4.3: Concurrency Control & Timeout Watchdog (Engine 01 — OS)

### 1. In-Memory FIFO `KeyedMutex` (`src/core/engine-01-os/mutex.ts`)
- Maintains `Map<string, Promise<void>>` chaining waiters per resource key (`contract:${contractId}`, `milestoneId`, `dispute:${disputeId}`, `settle:${milestoneId}`, `audit_chain`).
- `acquire(key, timeoutMs = 5000)` (and `runExclusive` default `15000 ms`) races prior lock release against a deadline timer; on timeout, releases its own link so downstream waiters do not starve and throws `KeyedMutex timeout`.

### 2. 7-Day Review Timeout `WatchdogScheduler` (`src/core/engine-01-os/watchdog.ts`)
- `processOverdueMilestones(now = new Date())` queries milestones with `status IN ('UNDER_REVIEW', 'SUBMITTED')` and `reviewDeadline <= now` (avoiding timer interval drift).
- For each candidate: acquires `contract:${milestone.contractId}` mutex $\to$ re-reads `freshMilestone` inside critical section (preventing TOCTOU race with concurrent approval/dispute) $\to$ validates `TIMEOUT_WATCHDOG` via `globalEscrowFsm` $\to$ atomically updates status to `REVIEW_TIMEOUT` and appends `AuditLog` (`SYSTEM_WATCHDOG`), isolating per-milestone failures.

---

## S4.4: Business Rules Across Ledger, Contracts & Payments

1. **Sequential Milestone Locking (FR-12)**: `startMilestoneWork` and `/api/contracts/[id]/fund-from-wallet` verify no preceding milestone (`sequenceOrder < current`) remains non-terminal (`notIn: ['RELEASED', 'REFUNDED']`); `LedgerCoordinator.releaseMilestoneEscrow` automatically promotes milestone $k+1$ (`PENDING` $\to$ `FUNDED`) when remaining `escrowBalance >= next.amount`.
2. **Contract Sum Tolerance**: `ContractManager.createContractFromProposal` and `validateMilestoneAmounts` (`negotiator-utils.ts`) enforce $|\sum \text{milestone.amount} - \text{proposal.bidAmount}| \le 0.01$ in integer cents/paise.
3. **Platform Fee & Paise Conservation**: `SettlementTransfer` applies a `5%` platform fee (`Math.round(grossPaise * 0.05)`, `net = gross - fee`); `DisputeRefundService` `PARTIAL_SPLIT` enforces `clientPercentage + freelancerPercentage === 100` using integer floor + remainder (`freelancerTransferPaise = total - clientRefundPaise`) so zero paise are lost.
4. **Dispute Freeze & Safe Resolution**: `raiseMilestoneDispute` freezes both `Milestone` and `Contract` to `DISPUTED`; `resolveDispute` executes the ledger transfer **before** marking `Dispute.status = 'RESOLVED'` so failed transfers never close a dispute.
5. **Hash-Chained Audit Continuity (`AuditLogger`)**: Computes $H_n = \text{SHA256}(\text{actorId}:\text{entityName}:\text{entityId}:\text{action}:\text{newState}:\text{timestamp}:\text{prevHash})$ with a monotonic `+1ms` clock guard if `lastRecord.timestamp >= now`.

---

## S4.5: Boundary Cases & Edge-Case Handling Matrix

| Component / Scenario | Boundary / Adversarial Input | System Behaviour & Guard |
| :--- | :--- | :--- |
| **Double Escrow Deposit** | Second `DEPOSIT` on already `FUNDED` contract | Throws `DoubleAllocationError` (`409`) before modifying balances |
| **Insufficient Wallet Funds** | `DEPOSIT` when `client.balance < amount` | Throws `InsufficientFundsError` (`422`), full transaction rollback |
| **Release vs. Dispute Race** | Concurrent `RELEASE_ESCROW` + `RAISE_DISPUTE` | Serialized via `KeyedMutex` + transactional status check; loser gets `400` |
| **Terminal State Mutation** | Any action on `RELEASED` or `REFUNDED` | Rejected immediately (`TERMINAL_STATE_IMMUTABLE`, `400`) |
| **Evidence 1-Bit Tamper** | Modified file/exhibit hash in dispute | `verifyTreeIntegrity` flags exact `tamperedNodeIds`; `verifyInclusionProof` returns `false` |
| **Zero-Union Skill Tags** | Empty `projectTags` and `devSkills` | `HeuristicSemanticMatcher` guards `unionSize === 0` $\to$ `skillScore = 0` |
| **Budget Outlier Bid** | Bid $< 0.5\times$ or $> 1.5\times$ project budget | `budgetScore` clamped to `0` (triangular window) |
| **UPI / Cashfree Replay** | Reused UTR or stale webhook ($> 300\text{s}$ drift) | `DuplicateUtrError` / `WebhookLog` dedup / HMAC drift rejection (`401`) |
| **Offline Groq / GitHub** | Missing `GROQ_API_KEY` or unreachable GitHub API | `RagContractGenerator` falls back to deterministic template; `devScore` defaults to `50` |

---

## S4.6: Observed Logic Boundary Gaps (Transparency Notes)

For rigorous Stage S4 review, six subtle implementation edge cases observed in the codebase are documented here:
1. **FSM vs. `ContractManager` Bypass**: `ContractManager` checks roles/statuses inline rather than calling `globalEscrowFsm` for `SUBMIT_DELIVERABLE` (permits `FUNDED` directly) and `RAISE_DISPUTE` (permits `FUNDED`/`APPROVED`/`SETTLING`), whereas `POST /api/contracts` calls `globalEscrowFsm` for `DEPOSIT` (where `ADMIN` is omitted from `EscrowFsmValidator` rules).
2. **Mutex Key Scope Mismatch**: Route handlers lock `milestoneId`, while `WatchdogScheduler` and `LedgerCoordinator` lock `contract:${contractId}` — concurrent safety relies on SQLite ACID transaction isolation in addition to mutexes.
3. **Non-Leaf Inclusion Proof**: `EvidenceTreeManager.generateInclusionProof` uses `payloadChecksum` rather than `merkleHash` for the target, so inclusion proof verification is valid for leaf nodes (deliverables/exhibits) rather than internal subtrees.
4. **Proposal Matcher Input**: `POST /api/proposals` currently supplies `projectSkills.slice(0, 3)` as `freelancerSkills` placeholder instead of reading persisted freelancer profile skills.
5. **RAG Rounding**: `RagContractGenerator.normalizeAndValidateMilestones` subtracts overshoots from the final milestone without re-clamping `>= 1`.
6. **`AuditLogger` inside `tx`**: Passing an active Prisma `tx` bypasses the `audit_chain` mutex, relying on SQLite single-writer serialization to prevent chain forks.
