/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThemeProvider } from '@/components/theme/ThemeContext';
import { RoleProvider } from '@/components/layout/RoleContext';
import DisputesPage from '@/app/disputes/page';
import GigsPage from '@/app/gigs/page';
import AuditPage from '@/app/audit/page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/disputes',
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('Engine 04 (Web) & Engine 02 — RAG UI Copilots & Semantic Discovery', () => {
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
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('DisputesPage generates AI Arbitration Brief for REVIEWER and populates ruling draft on click', async () => {
    localStorage.setItem('activeRole', 'REVIEWER');
    const mockDispute = {
      id: 'disp-rag-123456',
      status: 'OPEN',
      reason: 'Deliverable fails SHA-256 verification spec',
      ruling: null,
      rulingNotes: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      raisedBy: { id: 'u-cli', name: 'Alice Client', role: 'CLIENT' },
      reviewer: null,
      evidenceItems: [],
      milestone: {
        id: 'm-1',
        title: 'Escrow Merkle Pipeline',
        amount: 4500,
        contract: {
          id: 'c-1',
          client: { id: 'u-cli', name: 'Alice Client' },
          freelancer: { id: 'u-dev', name: 'Charlie Dev' },
        },
      },
    };

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/auth/session') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { id: 'u-rev', role: 'REVIEWER', name: 'Hon. Justine', balance: 0 } }),
        });
      }
      if (url === '/api/disputes') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: [mockDispute] }),
        });
      }
      if (url === `/api/disputes/${mockDispute.id}/ai-brief`) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              disputeId: mockDispute.id,
              milestoneTitle: 'Escrow Merkle Pipeline',
              projectTitle: 'GigaFlow',
              caseSummary: 'Deliverable hash matches submitted test vector.',
              merkleIntegrity: { rootHash: 'a'.repeat(64), isTampered: false, tamperedNodeIds: [] },
              criteriaAssessment: [
                { criterion: 'SHA-256 proofs pass', status: 'MET', evidenceRef: 'verifier.zip' },
              ],
              precedents: [
                { id: 'prec-1', title: 'Prior Merkle Case', similarityScore: 0.87, ruling: 'RELEASE_TO_FREELANCER', excerpt: '...' },
              ],
              recommendedFocusAreas: ['Verify checksum match'],
              suggestedDirection: 'RELEASE_TO_FREELANCER',
              draftRulingRationale: 'Merkle tree integrity verified with zero tampering; deliverable meets acceptance criteria.',
              generationMode: 'DETERMINISTIC_FALLBACK',
              modelUsed: 'heuristic-arbitration-copilot',
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <RoleProvider>
          <DisputesPage />
        </RoleProvider>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Escrow Merkle Pipeline')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /view case/i }));
    const genBtn = await screen.findByRole('button', { name: /generate ai brief/i });
    fireEvent.click(genBtn);

    expect(await screen.findByText('Deliverable hash matches submitted test vector.')).toBeDefined();
    expect(screen.getByText('SHA-256 proofs pass')).toBeDefined();
    expect(screen.getByText('Prior Merkle Case (87% fit)')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /use draft in decision form/i }));
    const notesBox = await screen.findByPlaceholderText(/detail evidence items reviewed/i) as HTMLTextAreaElement;
    expect(notesBox.value).toContain('Merkle tree integrity verified');
  });

  it('GigsPage supports Semantic AI Search toggle and renders semantic fit badge', async () => {
    localStorage.setItem('activeRole', 'CLIENT');
    let lastGigsUrl = '';

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/auth/session') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { id: 'u-cli', role: 'CLIENT', name: 'Alice Chen', balance: 5000 } }),
        });
      }
      if (url.startsWith('/api/gigs')) {
        lastGigsUrl = url;
        const isSemantic = url.includes('mode=semantic');
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              items: isSemantic
                ? [
                    {
                      id: 'gig-sem-1',
                      title: 'UPI & Cashfree Webhook Billing',
                      description: 'Idempotent checkout reconciliation',
                      category: 'DATABASE',
                      tiers: [{ name: 'Standard', price: 800, deliveryDays: 4, description: 'Full setup' }],
                      freelancer: { id: 'u-dev', name: 'Charlie Vance', devScore: 95 },
                      _count: { orders: 2 },
                      semanticScore: 0.84,
                    },
                  ]
                : [],
              pagination: { total: isSemantic ? 1 : 0, page: 1, limit: 8, totalPages: 1 },
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <RoleProvider>
          <GigsPage />
        </RoleProvider>
      </ThemeProvider>
    );

    const toggleBtn = await screen.findByRole('button', { name: /semantic ai search/i });
    fireEvent.click(toggleBtn);

    const searchInput = screen.getByPlaceholderText(/describe what you need in natural language/i);
    fireEvent.change(searchInput, { target: { value: 'payment gateway checkout' } });

    await waitFor(
      () => {
        expect(lastGigsUrl).toContain('mode=semantic');
        expect(screen.getByText('UPI & Cashfree Webhook Billing')).toBeDefined();
        expect(screen.getByText('84% semantic fit')).toBeDefined();
      },
      { timeout: 2500 }
    );
  });

  it('AuditPage submits Audit RAG Copilot questions and renders cited sources', async () => {
    localStorage.setItem('activeRole', 'ADMIN');
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/auth/session') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { id: 'u-adm', role: 'ADMIN', name: 'Admin', balance: 0 } }),
        });
      }
      if (url === '/api/audit-logs') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              integrity: { isValid: true, totalVerified: 1, tamperedRecordIds: [] },
              totalRecords: 1,
              logs: [],
            },
          }),
        });
      }
      if (url === '/api/audit-logs/ask') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              question: 'Verify hash chain status',
              answer: 'Audit Hash-Chain is VERIFIED with 1 record intact.',
              citations: [
                { sourceType: 'AUDIT', sourceId: 'audit-batch-0', title: 'Audit Ledger Window #1', similarityScore: 0.91 },
              ],
              generationMode: 'DETERMINISTIC_FALLBACK',
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <RoleProvider>
          <AuditPage />
        </RoleProvider>
      </ThemeProvider>
    );

    const input = await screen.findByPlaceholderText(/ask about audit events/i);
    fireEvent.change(input, { target: { value: 'Verify hash chain status' } });
    fireEvent.click(screen.getByRole('button', { name: /ask copilot/i }));

    expect(await screen.findByText('Audit Hash-Chain is VERIFIED with 1 record intact.')).toBeDefined();
    expect(screen.getByText('[AUDIT] Audit Ledger Window #1')).toBeDefined();
  });
});
