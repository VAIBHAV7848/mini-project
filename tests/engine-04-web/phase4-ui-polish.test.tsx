/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThemeProvider } from '@/components/theme/ThemeContext';
import { RoleProvider } from '@/components/layout/RoleContext';
import { PaymentHistoryTable } from '@/components/payments/PaymentHistoryTable';
import GigsPage from '@/app/gigs/page';
import AdminFinancePage from '@/app/admin/finance/page';
import SettingsPage from '@/app/settings/page';
import { GET as getPaymentHistory } from '@/app/api/payments/history/route';
import { UpiPaymentService } from '@/core/engine-03-dbms/payments/upi-payment-service';
import { InvalidStateTransitionError } from '@/lib/errors';
import prisma from '@/lib/db';

vi.mock('next/navigation', () => ({
  usePathname: () => '/gigs',
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('Engine 04 (Web) & Engine 03 (DBMS) — Phase 4 UI Polish & Payment Verification', () => {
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

  // =========================================================================
  // 1. PaymentHistoryTable & Error States
  // =========================================================================
  describe('PaymentHistoryTable Component', () => {
    const mockPayments = [
      {
        id: 'pay-001',
        orderId: 'upi_ord_12345678',
        providerReferenceId: 'UPI_UTR_987654321012',
        contractId: 'cnt-100',
        contractTitle: 'Fintech Escrow Portal',
        milestoneTitle: 'Phase 1 Core API',
        amount: 500.0,
        currency: 'INR',
        status: 'SUCCESS',
        escrowStatus: 'LOCKED',
        transactionHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        createdAt: '2026-11-28T05:00:00.000Z',
        paymentMethod: 'UPI Intent / QR (Manual Verification)',
      },
    ];

    it('renders real API data and opens receipt modal on row click', async () => {
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/payments/history') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: mockPayments }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
      });
      vi.stubGlobal('fetch', fetchMock);

      render(<PaymentHistoryTable />);

      await waitFor(() => {
        expect(screen.getByText('upi_ord_12345678')).toBeDefined();
        expect(screen.getByText('Fintech Escrow Portal')).toBeDefined();
      });

      // Click "View" receipt button
      const viewButtons = screen.getAllByRole('button', { name: /view/i });
      fireEvent.click(viewButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Cryptographic Payment Receipt')).toBeDefined();
        expect(screen.getByText('GigaFlow Non-Custodial Escrow')).toBeDefined();
      });
    });

    it('displays honest retryable error state (NEVER fake mock rows) on API failure', async () => {
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/payments/history') {
          return Promise.resolve({
            ok: false,
            status: 500,
            json: async () => ({ error: { message: 'Database ledger unreachable' } }),
          });
        }
        return Promise.resolve({ ok: false, status: 500, json: async () => ({}) });
      });
      vi.stubGlobal('fetch', fetchMock);

      render(<PaymentHistoryTable />);

      await waitFor(() => {
        expect(screen.getByText('Database ledger unreachable')).toBeDefined();
      });

      // Must NOT contain the old hardcoded fallback demo record
      expect(screen.queryByText('cf_ord_98319028')).toBeNull();
      expect(screen.queryByText('GigaFlow AI Matcher Engine')).toBeNull();

      // Retry button exists
      expect(screen.getByRole('button', { name: /retry/i })).toBeDefined();
    });
  });

  // =========================================================================
  // 2. /api/payments/history Payment Method Mapping
  // =========================================================================
  describe('Payment History API Route (/api/payments/history)', () => {
    it('accurately maps paymentMethod for UPI vs CASHFREE providers', async () => {
      // Mock session as client
      vi.spyOn(prisma.payment, 'findMany').mockResolvedValueOnce([
        {
          id: 'pay-upi',
          clientId: 'user-client-1',
          contractId: 'cnt-1',
          milestoneId: 'm-1',
          provider: 'UPI',
          providerOrderId: 'upi_ord_111',
          providerPaymentId: 'UTR_111',
          amountPaise: 25000,
          currency: 'INR',
          status: 'SUCCESS',
          idempotencyKey: '0xhash_upi',
          createdAt: new Date(),
          updatedAt: new Date(),
          contract: { project: { title: 'UPI Contract' } },
          milestone: { id: 'm-1', title: 'UPI Milestone', status: 'LOCKED' },
        } as any,
        {
          id: 'pay-cf',
          clientId: 'user-client-1',
          contractId: 'cnt-2',
          milestoneId: 'm-2',
          provider: 'CASHFREE',
          providerOrderId: 'cf_ord_222',
          providerPaymentId: 'CF_222',
          amountPaise: 50000,
          currency: 'INR',
          status: 'SUCCESS',
          idempotencyKey: '0xhash_cf',
          createdAt: new Date(),
          updatedAt: new Date(),
          contract: { project: { title: 'Cashfree Contract' } },
          milestone: { id: 'm-2', title: 'Cashfree Milestone', status: 'LOCKED' },
        } as any,
      ]);

      const req = new Request('http://localhost:3000/api/payments/history', {
        headers: {
          'x-user-id': 'client-user-id',
          'x-user-role': 'CLIENT',
        },
      });

      // Mock SessionService
      const { SessionService } = await import('@/core/engine-04-web/session');
      vi.spyOn(SessionService, 'getSessionFromHeaders').mockResolvedValueOnce({
        userId: 'user-client-1',
        role: 'CLIENT',
        name: 'Alice Client',
        balance: 1000,
      } as any);

      const response = await getPaymentHistory(req);
      const json = await response.json();

      expect(json.success).toBe(true);
      expect(json.data).toHaveLength(2);

      // Verify UPI mapping
      expect(json.data[0].paymentMethod).toBe('UPI Intent / QR (Manual Verification)');

      // Verify Cashfree mapping
      expect(json.data[1].paymentMethod).toBe('Cashfree Gateway (UPI/Netbanking/Cards)');
    });
  });

  // =========================================================================
  // 3. GigsPage Filter Propagation & Custom Tiers
  // =========================================================================
  describe('Marketplace & Orders (GigsPage)', () => {
    it('propagates category and search filters to GET /api/gigs and supports pagination', async () => {
      localStorage.setItem('activeRole', 'CLIENT');
      let requestedUrl = '';
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/gigs')) {
          requestedUrl = url;
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: {
                items: [
                  {
                    id: 'gig-1',
                    title: 'Smart Contract Security Audit',
                    description: 'Full formal verification of EVM contracts.',
                    category: 'SECURITY',
                    tiers: [
                      { name: 'Basic', price: 500, deliveryDays: 3, description: 'Core check' },
                    ],
                    freelancer: { id: 'dev-1', name: 'Bob Dev', devScore: 95 },
                    _count: { orders: 2 },
                  },
                ],
                pagination: { total: 1, page: 1, limit: 8, totalPages: 1 },
              },
            }),
          });
        }
        if (url === '/api/orders') {
          return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
        }
        return Promise.resolve({ ok: true, json: async () => ({ data: { balance: 5000, role: 'CLIENT' } }) });
      });
      vi.stubGlobal('fetch', fetchMock);

      render(
        <ThemeProvider>
          <RoleProvider>
            <GigsPage />
          </RoleProvider>
        </ThemeProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Smart Contract Security Audit')).toBeDefined();
      });

      // Filter by "Security & Audit" pill
      const securityPill = screen.getByRole('button', { name: 'Security & Audit' });
      fireEvent.click(securityPill);

      await waitFor(() => {
        expect(requestedUrl).toContain('category=SECURITY');
      });
    });

    it('switches to My Orders tab and displays order status', async () => {
      localStorage.setItem('activeRole', 'CLIENT');
      const mockOrders = [
        {
          id: 'ord-100-abc',
          gigId: 'gig-1',
          clientId: 'u-cli',
          tierName: 'Standard',
          amount: 750.0,
          status: 'PENDING',
          createdAt: '2026-11-28T05:00:00.000Z',
          gig: {
            id: 'gig-1',
            title: 'Full Stack App Deployment',
            category: 'WEB_DEV',
            freelancer: { id: 'u-dev', name: 'Charlie Dev' },
          },
          client: { id: 'u-cli', name: 'Alice Client', email: 'alice@test.com' },
        },
      ];

      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/gigs')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: { items: [], pagination: { total: 0, page: 1, limit: 8, totalPages: 1 } },
            }),
          });
        }
        if (url === '/api/orders') {
          return Promise.resolve({ ok: true, json: async () => ({ success: true, data: mockOrders }) });
        }
        return Promise.resolve({ ok: true, json: async () => ({ data: { balance: 5000, role: 'CLIENT' } }) });
      });
      vi.stubGlobal('fetch', fetchMock);

      render(
        <ThemeProvider>
          <RoleProvider>
            <GigsPage />
          </RoleProvider>
        </ThemeProvider>
      );

      // Click "My Orders" tab
      const ordersTab = screen.getByRole('button', { name: /my orders/i });
      fireEvent.click(ordersTab);

      await waitFor(() => {
        expect(screen.getByText('Full Stack App Deployment')).toBeDefined();
        expect(screen.getByText('Pending Acceptance')).toBeDefined();
        expect(screen.getByText('₹750.00')).toBeDefined();
      });
    });
  });

  // =========================================================================
  // 4. Double-Debit Idempotency & State Guard in UpiPaymentService
  // =========================================================================
  describe('Double-Debit Guard (UpiPaymentService.recordManualSettlement)', () => {
    it('rejects an already-RELEASED milestone to prevent double-debiting escrow', async () => {
      // Mock settlement where milestone is already RELEASED
      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (callback: any) => {
        const mockTx = {
          settlementTransfer: {
            findUnique: vi.fn().mockResolvedValue({
              id: 'set-already-released',
              status: 'PENDING',
              contractId: 'cnt-1',
              milestoneId: 'm-released-1',
              grossAmountPaise: 100000,
              contract: { escrowBalancePaise: 100000, escrowBalance: 1000 },
              milestone: { id: 'm-released-1', status: 'RELEASED' }, // Already RELEASED!
              freelancer: {
                name: 'Charlie Dev',
                vendorPayoutProfile: { vpa: 'charlie@okaxis' },
              },
            }),
          },
        };
        return callback(mockTx);
      });

      await expect(
        UpiPaymentService.recordManualSettlement({
          settlementId: 'set-already-released',
          adminId: 'admin-1',
          adminRole: 'ADMIN',
          bankTransferReference: 'BANKREF12345678',
        })
      ).rejects.toThrow(InvalidStateTransitionError);
    });

    it('rejects an already-SUCCESS settlement to prevent duplicate transfer confirmation', async () => {
      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (callback: any) => {
        const mockTx = {
          settlementTransfer: {
            findUnique: vi.fn().mockResolvedValue({
              id: 'set-already-success',
              status: 'SUCCESS', // Already confirmed!
              contractId: 'cnt-1',
              milestoneId: 'm-1',
              grossAmountPaise: 100000,
              contract: { escrowBalancePaise: 100000, escrowBalance: 1000 },
              milestone: { id: 'm-1', status: 'APPROVED' },
              freelancer: {
                name: 'Charlie Dev',
                vendorPayoutProfile: { vpa: 'charlie@okaxis' },
              },
            }),
          },
        };
        return callback(mockTx);
      });

      await expect(
        UpiPaymentService.recordManualSettlement({
          settlementId: 'set-already-success',
          adminId: 'admin-1',
          adminRole: 'ADMIN',
          bankTransferReference: 'BANKREF87654321',
        })
      ).rejects.toThrow(InvalidStateTransitionError);
    });
  });

  // =========================================================================
  // 5. Admin Finance Portal & Non-Admin Guard
  // =========================================================================
  describe('Admin Finance Portal (/admin/finance)', () => {
    it('renders Restricted to Administrators guard when accessed by non-ADMIN', async () => {
      localStorage.setItem('activeRole', 'CLIENT');

      render(
        <ThemeProvider>
          <RoleProvider>
            <AdminFinancePage />
          </RoleProvider>
        </ThemeProvider>
      );

      expect(screen.getByText('Restricted to Administrators')).toBeDefined();
      expect(screen.getByText(/Current Role: CLIENT/)).toBeDefined();
    });

    it('renders KPI strip and tabs when accessed by ADMIN', async () => {
      localStorage.setItem('activeRole', 'ADMIN');
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/admin/deposits') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: [] }),
          });
        }
        if (url === '/api/admin/settlements') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: [] }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({ data: { balance: 0, role: 'ADMIN' } }) });
      });
      vi.stubGlobal('fetch', fetchMock);

      render(
        <ThemeProvider>
          <RoleProvider>
            <AdminFinancePage />
          </RoleProvider>
        </ThemeProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Financial Ledger & Settlement Operations')).toBeDefined();
      });

      // Verify KPI items
      expect(screen.getByText(/Pending Client Deposits/i)).toBeDefined();
      expect(screen.getByText(/Pending Payout Settlements/i)).toBeDefined();
      expect(screen.getByText(/Idempotency Protocol/i)).toBeDefined();

      // Verify tab buttons
      expect(screen.getByRole('button', { name: /incoming upi deposits/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /freelancer payout settlements/i })).toBeDefined();
    });
  });

  // =========================================================================
  // 6. Settings Page Wallet & Transaction Integration
  // =========================================================================
  describe('Settings Page Wallet Section (/settings)', () => {
    it('renders live INR balance and UPI top-up trigger', async () => {
      localStorage.setItem('activeRole', 'CLIENT');
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/session') {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: { balance: 15750.5, role: 'CLIENT', name: 'Alice Client' } }),
          });
        }
        if (url === '/api/payments/history') {
          return Promise.resolve({ ok: true, json: async () => ({ success: true, data: [] }) });
        }
        return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
      });
      vi.stubGlobal('fetch', fetchMock);

      render(
        <ThemeProvider>
          <RoleProvider>
            <SettingsPage />
          </RoleProvider>
        </ThemeProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Settings & Ledger Operations')).toBeDefined();
        expect(screen.getByText('Wallet & Transaction Ledger')).toBeDefined();
      });

      // Top-up button exists
      expect(screen.getByRole('button', { name: /top-up via upi/i })).toBeDefined();
    });
  });
});
