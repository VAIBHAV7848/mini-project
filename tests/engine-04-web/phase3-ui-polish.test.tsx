/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import { ThemeProvider } from '@/components/theme/ThemeContext';
import { RoleProvider } from '@/components/layout/RoleContext';
import { syncSha256Hex, calculateTextSha256 } from '@/lib/crypto-hash';
import DisputesPage from '@/app/disputes/page';
import { MerkleTreeVisualizer } from '@/components/disputes/MerkleTreeVisualizer';
import AuditPage from '@/app/audit/page';
import RtmPage from '@/app/rtm/page';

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

describe('Engine 04 (Web) & Engine 02 (DSA/SE) — Phase 3 UI Polish & Cryptographic Fixes', () => {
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
    // Mock navigator.clipboard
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

  // =========================================================================
  // 1. UTF-8 SHA-256 Parity
  // =========================================================================
  describe('UTF-8 Cryptographic SHA-256 Parity (syncSha256Hex)', () => {
    it('produces exact Node.js crypto SHA-256 digest for INR currency symbol (₹)', () => {
      const input = '₹';
      const expected = crypto.createHash('sha256').update(input, 'utf8').digest('hex');
      const actual = syncSha256Hex(input);

      expect(actual).toBe(expected);
      expect(actual).toHaveLength(64);
    });

    it('produces exact Node.js crypto SHA-256 digest for multi-byte Unicode and emojis', () => {
      const testCases = [
        '',
        'milestone-deliverable-sample-text',
        'GigaFlow Protocol ₹50,000 Milestone Release',
        'Cryptographic Merkle Exhibit: 🚀 High-assurance Escrow 🔥',
        'KLE Technological University — Hubballi/Belagavi (Dr. M. S. Sheshgiri)',
        'CJK ideographs: 智能合约托管平台',
      ];

      for (const input of testCases) {
        const expected = crypto.createHash('sha256').update(input, 'utf8').digest('hex');
        const actual = syncSha256Hex(input);
        expect(actual).toBe(expected);
      }
    });

    it('matches async calculateTextSha256 for strings with non-ASCII characters', async () => {
      const input = 'Escrow dispute payment of ₹75,000.50 via UPI';
      const syncResult = syncSha256Hex(input);
      const asyncResult = await calculateTextSha256(input);
      expect(syncResult).toBe(asyncResult);
    });
  });

  // =========================================================================
  // 2. Disputes Portal RBAC & UX
  // =========================================================================
  describe('Disputes Portal RBAC & UX (DisputesPage)', () => {
    const mockDisputeData = [
      {
        id: 'disp-001-abcdef',
        status: 'OPEN',
        reason: 'Freelancer submitted incomplete test suite',
        ruling: null,
        rulingNotes: null,
        createdAt: '2026-11-28T00:00:00.000Z',
        raisedBy: { id: 'u-client', name: 'Alice Client', role: 'CLIENT' },
        reviewer: null,
        evidenceItems: [
          {
            id: 'ev-01',
            fileUrl: 'https://storage.local/ev1.log',
            sha256Checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
            description: 'CI failure logs exhibit',
            submittedAt: '2026-11-28T01:00:00.000Z',
            submittedBy: { id: 'u-client', name: 'Alice Client' },
          },
        ],
        milestone: {
          id: 'm-01',
          title: 'Frontend Dashboard Delivery',
          amount: 25000,
          contract: {
            id: 'c-01',
            client: { id: 'u-client', name: 'Alice Client' },
            freelancer: { id: 'u-dev', name: 'Charlie Dev' },
          },
        },
      },
    ];

    it('REVIEWER sees Rule action and Arbiter Ruling modal, but NOT Submit Evidence', async () => {
      localStorage.setItem('activeRole', 'REVIEWER');
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/session') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { balance: 0, role: 'REVIEWER', id: 'u-rev-1', name: 'Dave Reviewer' } }),
          });
        }
        if (url === '/api/disputes') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: mockDisputeData }),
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

      // Verify table loaded with dispute
      await waitFor(() => {
        expect(screen.getByText('Frontend Dashboard Delivery')).toBeDefined();
      });

      // REVIEWER should see "Rule" button in table
      const ruleButtons = screen.getAllByRole('button', { name: /rule/i });
      expect(ruleButtons.length).toBeGreaterThan(0);

      // Click "View Case" to open dispute details modal
      const viewButtons = screen.getAllByRole('button', { name: /view case/i });
      fireEvent.click(viewButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Claim Reason')).toBeDefined();
      });

      // In the modal footer, REVIEWER must NOT see "Submit Evidence", but MUST see "Rule on Dispute"
      expect(screen.queryByRole('button', { name: /submit evidence/i })).toBeNull();
      expect(screen.getByRole('button', { name: /rule on dispute/i })).toBeDefined();
    });

    it('CLIENT sees Submit Evidence, but NOT Rule buttons', async () => {
      localStorage.setItem('activeRole', 'CLIENT');
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/session') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { balance: 50000, role: 'CLIENT', id: 'u-client', name: 'Alice Client' } }),
          });
        }
        if (url === '/api/disputes') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: mockDisputeData }),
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
        expect(screen.getByText('Frontend Dashboard Delivery')).toBeDefined();
      });

      // CLIENT should NOT see "Rule" button in table
      expect(screen.queryByRole('button', { name: /^rule$/i })).toBeNull();

      // Open View Case
      const viewButtons = screen.getAllByRole('button', { name: /view case/i });
      fireEvent.click(viewButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Claim Reason')).toBeDefined();
      });

      // CLIENT sees "Submit Evidence", but NOT "Rule on Dispute"
      expect(screen.getByRole('button', { name: /submit evidence/i })).toBeDefined();
      expect(screen.queryByRole('button', { name: /rule on dispute/i })).toBeNull();
    });

    it('empty dispute queue renders clean empty state without fake exhibits and has Sandbox toggle', async () => {
      localStorage.setItem('activeRole', 'CLIENT');
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/session') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { balance: 50000, role: 'CLIENT', id: 'u-client' } }),
          });
        }
        if (url === '/api/disputes') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: [] }),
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
        expect(screen.getByText('No active disputes')).toBeDefined();
      });

      // Should have Sandbox button
      const sandboxBtn = screen.getByRole('button', { name: /open interactive merkle sandbox/i });
      expect(sandboxBtn).toBeDefined();

      // Click Sandbox toggle to open demo Merkle tree
      fireEvent.click(sandboxBtn);

      await waitFor(() => {
        expect(screen.getByText('Sandbox Mode')).toBeDefined();
        expect(screen.getByText('Cryptographic Merkle Evidence Tree')).toBeDefined();
      });
    });
  });

  // =========================================================================
  // 3. MerkleTreeVisualizer
  // =========================================================================
  describe('MerkleTreeVisualizer Component', () => {
    it('renders verified root and supports tamper attack simulation and restoration', async () => {
      render(
        <MerkleTreeVisualizer
          disputeId="DSP-TEST-01"
          milestoneTitle="Delivery Check"
          sandboxMode={true}
        />
      );

      // Initially root verified
      expect(screen.getByText('ROOT VERIFIED')).toBeDefined();
      expect(screen.getByText('VERIFIED 256-BIT')).toBeDefined();

      // Click "Simulate Tamper Attack on L0"
      const tamperBtn = screen.getByRole('button', { name: /simulate tamper attack on l0/i });
      fireEvent.click(tamperBtn);

      // Should transition to TAMPER DETECTED
      await waitFor(() => {
        expect(screen.getByText('TAMPER DETECTED')).toBeDefined();
        expect(screen.getByText('INVALID ROOT')).toBeDefined();
      });

      // Click "Restore Authentic Exhibit"
      const restoreBtn = screen.getByRole('button', { name: /restore authentic exhibit/i });
      fireEvent.click(restoreBtn);

      // Should transition back to ROOT VERIFIED
      await waitFor(() => {
        expect(screen.getByText('ROOT VERIFIED')).toBeDefined();
      });
    });

    it('copies hash to clipboard when copy button is clicked', async () => {
      render(
        <MerkleTreeVisualizer
          disputeId="DSP-TEST-02"
          milestoneTitle="Hash Copy Test"
          sandboxMode={true}
        />
      );

      const copyButtons = screen.getAllByTitle('Copy hash');
      expect(copyButtons.length).toBeGreaterThan(0);

      await act(async () => {
        fireEvent.click(copyButtons[0]);
      });

      expect(navigator.clipboard.writeText).toHaveBeenCalled();
    });

    it('renders clean empty state when no leaves and sandboxMode is false', () => {
      render(
        <MerkleTreeVisualizer
          disputeId="DSP-EMPTY"
          milestoneTitle="Empty Test"
          sandboxMode={false}
          leaves={[]}
        />
      );

      expect(screen.getByText('No Evidence Leaves')).toBeDefined();
    });
  });

  // =========================================================================
  // 4. Audit Log Explorer
  // =========================================================================
  describe('Audit Log Explorer (/audit)', () => {
    it('renders Restricted to Auditors guard when accessed by CLIENT or FREELANCER', async () => {
      localStorage.setItem('activeRole', 'CLIENT');
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/session') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { balance: 10000, role: 'CLIENT', id: 'u-cli' } }),
          });
        }
        return Promise.resolve({ ok: false, status: 403, json: async () => ({}) });
      });
      vi.stubGlobal('fetch', fetchMock);

      render(
        <ThemeProvider>
          <RoleProvider>
            <AuditPage />
          </RoleProvider>
        </ThemeProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Restricted to Auditors')).toBeDefined();
      });
      expect(screen.getByText(/Current Role: CLIENT/)).toBeDefined();
    });

    it('renders integrity banner, stats, and search filtering for REVIEWER', async () => {
      localStorage.setItem('activeRole', 'REVIEWER');
      const mockAuditData = {
        integrity: {
          isValid: true,
          totalVerified: 3,
          tamperedRecordIds: [],
        },
        totalRecords: 3,
        logs: [
          {
            id: 'log-1',
            actorId: 'user-001',
            entityName: 'Milestone',
            entityId: 'm-100',
            action: 'RELEASE_ESCROW',
            previousState: 'APPROVED',
            newState: 'RELEASED',
            prevHash: 'GENESIS',
            verificationHash: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
            timestamp: '2026-11-28T05:00:00.000Z',
          },
          {
            id: 'log-2',
            actorId: 'user-002',
            entityName: 'Contract',
            entityId: 'c-200',
            action: 'DEPOSIT',
            previousState: 'AWAITING_DEPOSIT',
            newState: 'FUNDED',
            prevHash: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
            verificationHash: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
            timestamp: '2026-11-28T04:00:00.000Z',
          },
        ],
      };

      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/session') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { balance: 0, role: 'REVIEWER', id: 'u-rev' } }),
          });
        }
        if (url === '/api/audit-logs') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: mockAuditData }),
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

      // Verify Integrity Banner
      await waitFor(() => {
        expect(screen.getByText(/Chain Integrity: VERIFIED ✓/i)).toBeDefined();
      });

      // Verify Stats
      expect(screen.getByText('Total Records')).toBeDefined();
      expect(screen.getByText('Chain Status')).toBeDefined();

      // Verify Log entries in table
      expect(screen.getAllByText('RELEASE_ESCROW').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('DEPOSIT').length).toBeGreaterThanOrEqual(1);

      // Search filtering: search for "DEPOSIT"
      const searchInput = screen.getByPlaceholderText(/search by entity, action, actor id/i);
      fireEvent.change(searchInput, { target: { value: 'DEPOSIT' } });

      await waitFor(() => {
        expect(screen.getAllByText('DEPOSIT').length).toBeGreaterThanOrEqual(1);
        // The table row for RELEASE_ESCROW should no longer exist in tbody
        expect(screen.queryByRole('cell', { name: 'RELEASE_ESCROW' })).toBeNull();
      });
    });
  });

  // =========================================================================
  // 5. Requirements Traceability Matrix (/rtm)
  // =========================================================================
  describe('Requirements Traceability Matrix Viewer (/rtm)', () => {
    const mockRtmData = {
      timestamp: '2026-11-28T05:00:00.000Z',
      totalRequirements: 17,
      functionalCount: 12,
      nonFunctionalCount: 5,
      coveragePercentage: 100,
      verifiedCount: 17,
      engineDistribution: {
        ENGINE_01_OS: 3,
        ENGINE_02_DSA_SE: 4,
        ENGINE_03_DBMS: 5,
        ENGINE_04_WEB: 5,
      },
      requirements: [
        {
          id: 'FR-01',
          category: 'FUNCTIONAL',
          title: 'Multi-Role Role-Based Access Control (RBAC)',
          description: 'Support 4 distinct authenticated personas: Client, Freelancer, Reviewer, Admin.',
          engineOwner: 'ENGINE_04_WEB',
          acceptanceCriteria: ['Clients can post projects', 'Freelancers can bid'],
          associatedTestSuites: ['tests/engine-04-web/rbac.test.ts'],
          status: 'VERIFIED',
        },
        {
          id: 'FR-02',
          category: 'FUNCTIONAL',
          title: 'Deterministic 5-State Escrow Finite State Machine',
          description: 'Strict transition graph for escrow states.',
          engineOwner: 'ENGINE_01_OS',
          acceptanceCriteria: ['Invalid transitions throw error'],
          associatedTestSuites: ['tests/engine-01-os/escrow-fsm.test.ts'],
          status: 'VERIFIED',
        },
        {
          id: 'NFR-01',
          category: 'NON_FUNCTIONAL',
          title: 'Strict Boundary Validation (Zod 4)',
          description: 'All request bodies validated through Zod.',
          engineOwner: 'ENGINE_04_WEB',
          acceptanceCriteria: ['Invalid inputs rejected with 400'],
          associatedTestSuites: ['tests/engine-04-web/api-rbac-adversarial.test.ts'],
          status: 'VERIFIED',
        },
      ],
    };

    it('renders KPI summary strip, search bar, and filter controls', async () => {
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/session') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { balance: 0, role: 'CLIENT', id: 'u-1' } }),
          });
        }
        if (url === '/api/rtm') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: mockRtmData }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
      });
      vi.stubGlobal('fetch', fetchMock);

      render(
        <ThemeProvider>
          <RoleProvider>
            <RtmPage />
          </RoleProvider>
        </ThemeProvider>
      );

      // Verify Header & KPIs
      await waitFor(() => {
        expect(screen.getByText('Requirements Traceability Matrix (RTM)')).toBeDefined();
      });

      expect(screen.getByText('Total Requirements')).toBeDefined();
      expect(screen.getByText('Coverage Ratio')).toBeDefined();
      expect(screen.getByText('100% V&V Verified')).toBeDefined();

      // Verify Requirements list
      expect(screen.getByText('FR-01')).toBeDefined();
      expect(screen.getByText('FR-02')).toBeDefined();
      expect(screen.getByText('NFR-01')).toBeDefined();

      // Search filter test: type "Zod"
      const searchInput = screen.getByPlaceholderText(/filter by id/i);
      fireEvent.change(searchInput, { target: { value: 'Zod' } });

      await waitFor(() => {
        expect(screen.getByText('NFR-01')).toBeDefined();
        expect(screen.queryByText('FR-02')).toBeNull();
      });
    });
  });
});
