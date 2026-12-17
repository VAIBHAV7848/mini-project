/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import LandingPage from '@/app/page';
import { ThemeProvider } from '@/components/theme/ThemeContext';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
}));

describe('Engine 04 (Web) — Hero Landing Page', () => {
  beforeEach(() => {
    pushMock.mockReset();
    localStorage.setItem('theme', 'light');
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
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.style.colorScheme = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps the ambient background video visible in both light and dark modes with a transparent header', () => {
    const { container } = render(
      <ThemeProvider>
        <LandingPage />
      </ThemeProvider>
    );

    const videoEl = container.querySelector('video');
    expect(videoEl).not.toBeNull();
    expect(videoEl?.getAttribute('src')).toBe('/assets/desktop-header.webm');
    expect(videoEl?.className).not.toContain('hidden');
    expect(document.documentElement.classList.contains('light')).toBe(true);

    const headerEl = container.querySelector('header');
    expect(headerEl).not.toBeNull();
    expect(headerEl?.className).toContain('bg-transparent');
    expect(headerEl?.className).toContain('border-transparent');
    expect(headerEl?.className).not.toContain('bg-charcoal/80');

    expect(
      screen.queryByRole('region', {
        name: /Workspace Access and Protocol Telemetry Dock/i,
      })
    ).toBeNull();

    // Toggle theme to dark and verify video remains visible without hidden class
    fireEvent.click(screen.getByRole('button', { name: /toggle light or dark theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(videoEl?.className).not.toContain('hidden');
  });

  it('pauses hero video under prefers-reduced-motion and routes on Enter key when idle', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );

    render(
      <ThemeProvider>
        <LandingPage />
      </ThemeProvider>
    );

    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(pushMock).toHaveBeenCalledWith('/login');
  });
});
