/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThemeProvider } from '@/components/theme/ThemeContext';
import { RoleProvider } from '@/components/layout/RoleContext';
import { ToastProvider } from '@/components/ui/Toast';
import { AppShell } from '@/components/layout/AppShell';
import ProjectsPage from '@/app/projects/page';
import ContractsPage from '@/app/contracts/page';
import SettingsPage from '@/app/settings/page';

let mockPathname = '/projects';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <RoleProvider>
        <ToastProvider>{ui}</ToastProvider>
      </RoleProvider>
    </ThemeProvider>
  );
}

describe('Engine 04 (Web) — Redesigned Workspace Shell & Split Inspector Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('activeRole', 'FREELANCER');
    mockPathname = '/projects';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('AppShell renders two-tier top command chrome, Cmd+K Command Palette, and max-w-[1440px] canvas', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ data: [] }) }))
    );

    const { container } = renderWithProviders(
      <AppShell>
        <div data-testid="shell-body">Workspace Body</div>
      </AppShell>
    );

    await waitFor(() => {
      expect(screen.getByText('Projects Marketplace')).toBeDefined();
    });
    expect(container.querySelector('.h-14')).not.toBeNull();
    expect(container.querySelector('.h-11')).not.toBeNull();
    expect(container.querySelector('.max-w-\\[1440px\\]')).not.toBeNull();
    expect(screen.getByTestId('shell-body')).toBeDefined();

    // Command Palette open via trigger button and close via Escape
    fireEvent.click(screen.getByRole('button', { name: /Open command palette/i }));
    expect(screen.getByRole('dialog', { name: 'Global Command Palette' })).toBeDefined();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Global Command Palette' })).toBeNull();
  });

  it('ProjectsPage renders live inspector selection, filters by search/status tabs, and toggles grid/list', async () => {
    const sampleProjects = [
      {
        id: 'proj-1',
        title: 'Zero-Knowledge Audit Dashboard',
        description: 'Build a Next.js escrow dashboard with telemetry.',
        budget: 3500,
        status: 'OPEN',
        skillTags: JSON.stringify(['nextjs', 'typescript', 'tailwind']),
        client: { id: 'client-1', name: 'Alice Client' },
        _count: { proposals: 2 },
      },
      {
        id: 'proj-2',
        title: 'Solidity Static Analyzer',
        description: 'Build an AST parser for EVM contracts.',
        budget: 1400,
        status: 'COMPLETED',
        skillTags: JSON.stringify(['solidity', 'ast']),
        client: { id: 'client-1', name: 'Alice Client' },
        _count: { proposals: 1 },
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/projects') {
          return { ok: true, json: async () => ({ success: true, data: sampleProjects }) };
        }
        return { ok: true, json: async () => ({ data: [] }) };
      })
    );

    const { container } = renderWithProviders(<ProjectsPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Zero-Knowledge Audit Dashboard').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Solidity Static Analyzer').length).toBeGreaterThan(0);
    });

    // Live Inspector pane shows on page
    expect(screen.getByText('Live Project Inspector')).toBeDefined();

    // Default layout uses 2-column desktop grid
    const listEl = container.querySelector('ul.grid');
    expect(listEl?.className).toContain('xl:grid-cols-2');

    // Toggle to list layout and back
    fireEvent.click(screen.getByRole('button', { name: 'List view' }));
    expect(container.querySelector('ul.grid')?.className).not.toContain('xl:grid-cols-2');
    fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
    expect(container.querySelector('ul.grid')?.className).toContain('xl:grid-cols-2');

    // Status tab filter
    fireEvent.click(screen.getByRole('button', { name: /Open \(1\)/i }));
    expect(screen.getAllByText('Zero-Knowledge Audit Dashboard').length).toBeGreaterThan(0);
    expect(screen.queryByText('Solidity Static Analyzer')).toBeNull();

    // Keyword search empty state + Clear Filters recovery
    const searchInput = screen.getByRole('textbox', { name: 'Search projects' });
    fireEvent.change(searchInput, { target: { value: 'nonexistent-query' } });
    expect(screen.getByText('No Matching Projects')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(screen.getAllByText('Zero-Knowledge Audit Dashboard').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Solidity Static Analyzer').length).toBeGreaterThan(0);
  });

  it('ContractsPage filters contract pipelines by status pills and search query', async () => {
    mockPathname = '/contracts';
    const sampleContracts = [
      {
        id: 'ctr-active-01',
        status: 'FUNDED',
        totalAmount: 2500,
        escrowBalance: 2500,
        createdAt: '2026-12-01T10:00:00.000Z',
        project: { title: 'Distributed Mutex Coordinator', budget: 2500 },
        client: { id: 'client-1', name: 'Alice Client' },
        freelancer: { id: 'dev-1', name: 'Charlie Developer' },
        milestones: [
          {
            id: 'ms-1',
            title: 'KeyedMutex Core',
            amount: 2500,
            status: 'FUNDED',
            sequenceOrder: 1,
            reviewDeadline: null,
          },
        ],
      },
      {
        id: 'ctr-done-02',
        status: 'RELEASED',
        totalAmount: 1800,
        escrowBalance: 0,
        createdAt: '2026-11-20T10:00:00.000Z',
        project: { title: 'Merkle Evidence Verifier', budget: 1800 },
        client: { id: 'client-1', name: 'Alice Client' },
        freelancer: { id: 'dev-1', name: 'Charlie Developer' },
        milestones: [
          {
            id: 'ms-2',
            title: 'Root Verification',
            amount: 1800,
            status: 'RELEASED',
            sequenceOrder: 1,
            reviewDeadline: null,
          },
        ],
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/contracts') {
          return { ok: true, json: async () => ({ success: true, data: sampleContracts }) };
        }
        return { ok: true, json: async () => ({ data: [] }) };
      })
    );

    renderWithProviders(<ContractsPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Distributed Mutex Coordinator').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Merkle Evidence Verifier').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: /Completed \(1\)/i }));
    expect(screen.queryByText('Distributed Mutex Coordinator')).toBeNull();
    expect(screen.getAllByText('Merkle Evidence Verifier').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /All \(2\)/i }));
    const searchInput = screen.getByRole('textbox', { name: 'Search contracts' });
    fireEvent.change(searchInput, { target: { value: 'Mutex' } });
    expect(screen.getAllByText('Distributed Mutex Coordinator').length).toBeGreaterThan(0);
    expect(screen.queryByText('Merkle Evidence Verifier')).toBeNull();
  });

  it('SettingsPage switches cleanly between Wallet & Ledger, Appearance Studio, and Core Engines tabs', async () => {
    mockPathname = '/settings';
    localStorage.setItem('activeRole', 'CLIENT');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ success: true, data: [] }) }))
    );

    renderWithProviders(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Wallet & Transaction Ledger')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Appearance Studio' }));
    expect(screen.getByText('Appearance & Theme Studio')).toBeDefined();

    fireEvent.click(screen.getByRole('tab', { name: 'Core Engines' }));
    expect(screen.getByText('Runtime & Core Engines')).toBeDefined();
  });
});
