/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThemeProvider } from '@/components/theme/ThemeContext';
import { RoleProvider } from '@/components/layout/RoleContext';
import { AppShell } from '@/components/layout/AppShell';
import { EngineArchitectureGrid } from '@/components/showcase/EngineArchitectureGrid';
import { RealisticAiVideoAvatar } from '@/components/auth/RealisticAiVideoAvatar';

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

describe('Engine 04 (Web) — Phase 1 UI Polish', () => {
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
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('NotificationPopover loads real activity for CLIENT, skips admin endpoints, and supports Mark all read', async () => {
    localStorage.setItem('activeRole', 'CLIENT');
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/auth/session') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { balance: 10000, role: 'CLIENT' } }),
        });
      }
      if (url === '/api/contracts') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'c1',
                status: 'FUNDED',
                totalAmount: 15000,
                createdAt: '2026-11-28T05:00:00.000Z',
                project: { title: 'Fintech Escrow Portal' },
                milestones: [
                  {
                    id: 'm1',
                    title: 'API & Schema Signoff',
                    amount: 7500,
                    status: 'SUBMITTED',
                    deliverable: { submittedAt: '2026-11-28T05:10:00.000Z' },
                  },
                ],
              },
            ],
          }),
        });
      }
      if (url === '/api/disputes') {
        return Promise.resolve({ ok: true, json: async () => ({ data: [] }) });
      }
      return Promise.resolve({ ok: false, status: 403, json: async () => ({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <RoleProvider>
          <AppShell>
            <div>Workspace</div>
          </AppShell>
        </RoleProvider>
      </ThemeProvider>
    );

    const bellButtons = screen.getAllByRole('button', { name: 'Notifications' });
    await waitFor(() => {
      expect(screen.getAllByText('1').length).toBeGreaterThan(0);
    });

    // Should never call ADMIN endpoints when acting as CLIENT
    const requestedUrls = fetchMock.mock.calls.map((c) => c[0]);
    expect(requestedUrls).not.toContain('/api/admin/deposits');
    expect(requestedUrls).not.toContain('/api/admin/settlements');

    fireEvent.click(bellButtons[bellButtons.length - 1]);

    const dialog = await screen.findByRole('dialog', { name: 'Recent protocol activity' });
    expect(within(dialog).getByText('API & Schema Signoff')).toBeDefined();
    expect(within(dialog).getByText('₹7,500')).toBeDefined();

    fireEvent.click(within(dialog).getByRole('button', { name: /Mark all read/i }));
    await waitFor(() => {
      expect(within(dialog).getByText(/All caught up/i)).toBeDefined();
    });
  });

  it('EngineArchitectureGrid switches ARIA tabs and exposes valid live app routes without dead test links', () => {
    const { container } = render(<EngineArchitectureGrid />);

    expect(container.textContent).not.toContain('fsm.test.ts');
    expect(container.textContent).not.toContain('mutex.test.ts');
    expect(container.textContent).not.toContain('evidence-tree.test.ts');

    const engine2Tab = screen.getByRole('tab', { name: /Pillar 02/i });
    fireEvent.click(engine2Tab);

    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('Pillar 02: Cryptographic Evidence & Verification')).toBeDefined();
    expect(within(panel).getByRole('link', { name: /Dispute Evidence Inspector/i }).getAttribute('href')).toBe('/disputes');
    expect(within(panel).getByRole('link', { name: /Requirements Matrix/i }).getAttribute('href')).toBe('/rtm');
  });

  it('RealisticAiVideoAvatar renders a single video with preload="metadata" and toggles to lightweight static poster', () => {
    const { container } = render(<RealisticAiVideoAvatar state="idle" />);

    const videos = container.querySelectorAll('video');
    expect(videos.length).toBe(1);
    expect(videos[0].getAttribute('src')).toBe('/avatar/idle.mp4');
    expect(videos[0].getAttribute('preload')).toBe('metadata');

    const toggleBtn = screen.getByRole('button', { name: /Pause avatar video for static mode/i });
    fireEvent.click(toggleBtn);

    expect(container.querySelectorAll('video').length).toBe(0);
    const img = container.querySelector('img[src="/avatar/poster.jpg"]');
    expect(img).not.toBeNull();
  });
});
