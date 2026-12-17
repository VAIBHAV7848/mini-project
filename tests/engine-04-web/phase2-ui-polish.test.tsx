/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThemeProvider } from '@/components/theme/ThemeContext';
import { RoleProvider } from '@/components/layout/RoleContext';
import DashboardPage from '@/app/dashboard/page';
import { DeliverableInspector } from '@/components/evidence/DeliverableInspector';
import { RagContractNegotiatorModal } from '@/components/contracts/RagContractNegotiatorModal';
import { ProjectProgressCard } from '@/components/milestones/ProjectProgressCard';
import { getMilestoneLifecycleActions } from '@/lib/dashboard-lifecycle';
import { autoBalanceMilestones, validateMilestoneAmounts } from '@/lib/negotiator-utils';

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('Engine 04 (Web) — Phase 2 Workspace Polish & Fixes', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('Negotiator 0.01 Tolerance & Auto-Balance', () => {
    it('enforces exact <= 0.01 sum tolerance and rejects <= 0 milestone amounts', () => {
      // Previously < 0.05 accepted 0.04 delta which backend rejects
      const offByFourCents = validateMilestoneAmounts([{ amount: 500 }, { amount: 499.96 }], 1000);
      expect(offByFourCents.isWithinTolerance).toBe(false);
      expect(offByFourCents.isBalanced).toBe(false);

      // Exact 0.01 rounding boundary (including IEEE-754 float edge case 100.01 vs 100.00) is allowed
      const withinPenny = validateMilestoneAmounts([{ amount: 333.33 }, { amount: 666.66 }], 1000);
      expect(withinPenny.isWithinTolerance).toBe(true);
      expect(withinPenny.isBalanced).toBe(true);

      const floatEdge = validateMilestoneAmounts([{ amount: 100.01 }], 100.0);
      expect(floatEdge.delta).toBe(0.01);
      expect(floatEdge.isWithinTolerance).toBe(true);
      expect(floatEdge.isBalanced).toBe(true);

      // Non-positive milestone fails even if sum happens to equal target
      const withZeroOrNegative = validateMilestoneAmounts([{ amount: 1200 }, { amount: -200 }], 1000);
      expect(withZeroOrNegative.allPositive).toBe(false);
      expect(withZeroOrNegative.isBalanced).toBe(false);
    });

    it('autoBalanceMilestones fixes negative and drifted milestones to exact bid amount', () => {
      const rebalanced = autoBalanceMilestones(
        [
          { title: 'M1', amount: 1200 },
          { title: 'M2', amount: -200 },
        ],
        1000
      );
      expect(rebalanced.every((m) => m.amount > 0)).toBe(true);
      const summary = validateMilestoneAmounts(rebalanced, 1000);
      expect(summary.totalAmount).toBe(1000);
      expect(summary.isBalanced).toBe(true);
    });

    it('RagContractNegotiatorModal renders WBS templates, rejects 0.04 variance, and supports Auto-Balance', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            milestones: [
              {
                title: 'Phase 1 Architecture',
                description: 'Core architecture and schema design',
                amount: 600,
                dueDate: '2026-12-10T00:00:00.000Z',
                acceptanceChecklist: ['Schema verified'],
              },
              {
                title: 'Phase 2 Delivery',
                description: 'Final UI integration and test verification',
                amount: 400,
                dueDate: '2026-12-20T00:00:00.000Z',
                acceptanceChecklist: ['Vitest suite green'],
              },
            ],
            totalAmount: 1000,
            transcriptHash: 'a'.repeat(64),
            retrievedContext: {
              matchedDocuments: [
                {
                  id: 'kb-web',
                  title: 'Full-Stack Web WBS Pattern',
                  category: 'web',
                  similarityScore: 0.88,
                  matchedTokens: ['architecture', 'ui', 'tests'],
                },
              ],
              appliedClauses: ['SHA-256 proof required'],
            },
            modelUsed: 'heuristic-engine-02',
            generationMode: 'DETERMINISTIC_FALLBACK',
            summaryExplanation: 'Structured into two sequential verified milestones.',
          },
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      render(
        <RagContractNegotiatorModal
          isOpen={true}
          onClose={vi.fn()}
          project={{ id: 'proj_12345678', title: 'Escrow Portal', budget: 1000, skillTags: ['nextjs'] }}
          proposal={{
            id: 'prop_12345678',
            freelancerId: 'user_freelancer_1',
            freelancerName: 'Charlie Vance',
            bidAmount: 1000,
            coverLetter: 'Full delivery guarantee',
          }}
          currentUserId="user_client_1"
          onContractCreated={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Draft Contract Milestones via RAG/i }));

      expect(await screen.findByText('Full-Stack Web WBS Pattern')).toBeDefined();
      expect(screen.getByText(/Offline Heuristic Fallback/i)).toBeDefined();
      expect(screen.getByText('88% fit')).toBeDefined();

      // Introduce 0.04 drift (accepted under old < 0.05 bug, rejected now)
      const secondAmountInput = screen.getByLabelText('Milestone 2 amount in INR');
      fireEvent.change(secondAmountInput, { target: { value: '399.96' } });

      expect(screen.getByText(/Must match bid \(±₹0\.01\)/i)).toBeDefined();

      // Check dual signoff — Approve must still stay disabled while unbalanced
      const checkbox = screen.getByRole('checkbox', { name: /Two-Party Verification Sign-Off/i });
      fireEvent.click(checkbox);
      const approveBtn = screen.getByRole('button', { name: /Approve & Create Contract/i }) as HTMLButtonElement;
      expect(approveBtn.disabled).toBe(true);

      // Click Auto-Balance to restore exact ₹1000.00 balance
      const autoBalanceButtons = screen.getAllByRole('button', { name: /Auto-Balance/i });
      fireEvent.click(autoBalanceButtons[0]);

      expect(screen.getByText(/Exact Match \(±₹0\.01\)/i)).toBeDefined();
      expect((screen.getByRole('button', { name: /Approve & Create Contract/i }) as HTMLButtonElement).disabled).toBe(
        false
      );
    });
  });

  describe('Dashboard Lifecycle Actions, Error Surfacing & Visibility-Aware Polling', () => {
    it('surfaces Freelancer REVIEW_TIMEOUT claim and RAISE_DISPUTE actions matching backend RBAC', () => {
      const timeoutActions = getMilestoneLifecycleActions(
        'FUNDED',
        { id: 'm1', status: 'REVIEW_TIMEOUT', sequenceOrder: 1 },
        'FREELANCER'
      );
      expect(timeoutActions.map((a) => a.action)).toEqual(['RELEASE_ESCROW', 'RAISE_DISPUTE']);
      expect(timeoutActions[0].label).toBe('Claim Timeout Release');

      const inProgressActions = getMilestoneLifecycleActions(
        'FUNDED',
        { id: 'm1', status: 'IN_PROGRESS', sequenceOrder: 1 },
        'FREELANCER'
      );
      expect(inProgressActions.map((a) => a.action)).toEqual(['SUBMIT_DELIVERABLE', 'RAISE_DISPUTE']);

      const adminDepositActions = getMilestoneLifecycleActions(
        'AWAITING_DEPOSIT',
        { id: 'm1', status: 'PENDING', sequenceOrder: 1 },
        'ADMIN'
      );
      expect(adminDepositActions).toEqual([]);
    });

    it('ProjectProgressCard sorts milestones and renders Claim Timeout Release for Freelancer', () => {
      const onAction = vi.fn();
      render(
        <ProjectProgressCard
          contractId="c1"
          contractStatus="FUNDED"
          projectTitle="Escrow Suite"
          totalAmount={1000}
          escrowBalance={1000}
          userRole="FREELANCER"
          onAction={onAction}
          milestones={[
            { id: 'm2', title: 'Second Task', amount: 500, status: 'PENDING', sequenceOrder: 2 },
            { id: 'm1', title: 'First Task', amount: 500, status: 'REVIEW_TIMEOUT', sequenceOrder: 1 },
          ]}
        />
      );

      const claimBtn = screen.getByRole('button', { name: /Claim Timeout Release/i });
      fireEvent.click(claimBtn);
      expect(onAction).toHaveBeenCalledWith('RELEASE_ESCROW', 'm1');
    });

    it('pauses 5s polling when document is hidden, sends x-user-id header, and surfaces fetch errors cleanly', async () => {
      vi.useFakeTimers();
      localStorage.setItem('activeRole', 'FREELANCER');

      let visibilityState: DocumentVisibilityState = 'visible';
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => visibilityState,
      });

      const pollCalls: Array<{ url: string; headers: HeadersInit | undefined }> = [];
      let failNextPoll = false;

      const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/session') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { balance: 2500, role: 'FREELANCER' } }),
          });
        }
        if (url === '/api/contracts') {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: [
                {
                  id: 'contract_001',
                  status: 'FUNDED',
                  totalAmount: 1000,
                  escrowBalance: 1000,
                  project: { title: 'Audit Engine UI', budget: 1000 },
                  client: { name: 'Alice Client' },
                  freelancer: { name: 'Charlie Developer' },
                  milestones: [
                    {
                      id: 'ms_001',
                      title: 'Deliver Architecture',
                      amount: 1000,
                      status: 'REVIEW_TIMEOUT',
                      sequenceOrder: 1,
                    },
                  ],
                },
              ],
            }),
          });
        }
        if (url.includes('/milestones')) {
          pollCalls.push({ url, headers: init?.headers });
          if (failNextPoll) {
            return Promise.resolve({
              ok: false,
              status: 503,
              json: async () => ({ success: false, error: { message: 'Ledger sync timeout' } }),
            });
          }
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: {
                status: 'FUNDED',
                escrowBalance: 1000,
                milestones: [
                  {
                    id: 'ms_001',
                    title: 'Deliver Architecture',
                    amount: 1000,
                    status: 'REVIEW_TIMEOUT',
                    sequenceOrder: 1,
                  },
                ],
              },
            }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
      });

      vi.stubGlobal('fetch', fetchMock);

      await act(async () => {
        render(
          <ThemeProvider>
            <RoleProvider>
              <DashboardPage />
            </RoleProvider>
          </ThemeProvider>
        );
      });

      // Flush initial async fetches
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getAllByText('Audit Engine UI').length).toBeGreaterThan(0);

      // Enable Auto-sync on contract card
      const autoSyncBtn = screen.getByRole('button', { name: 'Enable auto-sync' });
      fireEvent.click(autoSyncBtn);

      // While visible, 5s tick polls with x-user-id header
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(pollCalls.length).toBe(1);
      expect(pollCalls[0].headers).toMatchObject({ 'x-user-id': 'a7a09030-f1c7-4d58-82db-e7a556871fc4' });

      // Hide tab -> 5s tick skips polling cleanly
      visibilityState = 'hidden';
      await act(async () => {
        fireEvent(document, new Event('visibilitychange'));
        await vi.advanceTimersByTimeAsync(10000);
      });
      expect(pollCalls.length).toBe(1);
      expect(screen.getByText(/Paused \(tab hidden\)/i)).toBeDefined();

      // Resume tab -> immediately syncs and surfaces error banner if server fails
      failNextPoll = true;
      visibilityState = 'visible';
      await act(async () => {
        fireEvent(document, new Event('visibilitychange'));
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(pollCalls.length).toBe(2);
      expect(screen.getByText('Ledger sync timeout')).toBeDefined();
      expect(screen.getByRole('button', { name: /Retry Sync/i })).toBeDefined();
    });
  });

  describe('DeliverableInspector Copy & Integrity Feedback', () => {
    it('renders SHA-256 checksum, copies to clipboard with Copied state, and shows artifact link', () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
      });

      const checksum = 'b'.repeat(64);
      render(
        <DeliverableInspector
          expectedChecksum={checksum}
          milestoneTitle="Phase 2: API Engine"
          fileName="api-build.zip"
          fileUrl="https://storage.local/api-build.zip"
        />
      );

      expect(screen.getByText('Inspector: Phase 2: API Engine')).toBeDefined();
      expect(screen.getByText(checksum)).toBeDefined();
      const sourceLink = screen.getByRole('link', { name: /Source URI/i });
      expect(sourceLink.getAttribute('href')).toBe('https://storage.local/api-build.zip');

      const copyBtn = screen.getByRole('button', { name: /Copy registered SHA-256 checksum/i });
      fireEvent.click(copyBtn);

      expect(writeText).toHaveBeenCalledWith(checksum);
      expect(screen.getByText('Copied')).toBeDefined();
    });
  });
});
