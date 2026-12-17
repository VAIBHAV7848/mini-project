/** @vitest-environment jsdom */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import { ThemeProvider, useTheme, THEME_PALETTES } from '@/components/theme/ThemeContext';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { ThemePalettePicker } from '@/components/theme/ThemePalettePicker';

function TestConsumer() {
  const { theme, toggleTheme, palette, setPalette } = useTheme();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <span data-testid="current-palette">{palette}</span>
      <button onClick={toggleTheme}>Toggle</button>
      <button onClick={() => setPalette('forge')}>Set Forge</button>
      <button onClick={() => setPalette('emerald')}>Set Emerald</button>
    </div>
  );
}

describe('Engine 04 (Web) — Theme Switching & Persistence (Light / Dark)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.style.colorScheme = '';
    document.documentElement.removeAttribute('data-palette');
    vi.restoreAllMocks();
  });

  it('should initialize with light theme by default when no stored preference exists', async () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('current-theme').textContent).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('should toggle from light to dark theme and update document element classes and localStorage', async () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    const toggleBtn = screen.getByRole('button', { name: /toggle light or dark theme/i });
    expect(toggleBtn).toBeDefined();

    // Toggle to Dark
    act(() => {
      fireEvent.click(toggleBtn);
    });

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('light')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');

    // Toggle back to Light
    act(() => {
      fireEvent.click(toggleBtn);
    });

    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('should restore stored dark theme from localStorage on initial render', async () => {
    localStorage.setItem('theme', 'dark');

    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('current-theme').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('should default to the atelier palette when no stored palette exists', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('current-palette').textContent).toBe('atelier');
    expect(document.documentElement.getAttribute('data-palette')).toBe('atelier');
  });

  it('should switch palettes via setPalette and persist to localStorage', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Set Emerald' }));
    });

    expect(screen.getByTestId('current-palette').textContent).toBe('emerald');
    expect(document.documentElement.getAttribute('data-palette')).toBe('emerald');
    expect(localStorage.getItem('themePalette')).toBe('emerald');

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Set Forge' }));
    });

    expect(screen.getByTestId('current-palette').textContent).toBe('forge');
    expect(document.documentElement.getAttribute('data-palette')).toBe('forge');
    expect(localStorage.getItem('themePalette')).toBe('forge');
  });

  it('should restore stored palette and fall back to atelier for invalid values', () => {
    localStorage.setItem('themePalette', 'amethyst');

    const { unmount } = render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('current-palette').textContent).toBe('amethyst');
    expect(document.documentElement.getAttribute('data-palette')).toBe('amethyst');
    unmount();

    localStorage.setItem('themePalette', 'non-existent-theme');

    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('current-palette').textContent).toBe('atelier');
    expect(document.documentElement.getAttribute('data-palette')).toBe('atelier');
  });

  it('should switch theme palettes via ThemePalettePicker dropdown and close listbox', () => {
    render(
      <ThemeProvider>
        <ThemePalettePicker />
      </ThemeProvider>
    );

    const pickerBtn = screen.getByRole('button', { name: /switch color theme palette/i });
    expect(pickerBtn.getAttribute('aria-expanded')).toBe('false');

    act(() => {
      fireEvent.click(pickerBtn);
    });

    expect(pickerBtn.getAttribute('aria-expanded')).toBe('true');
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(THEME_PALETTES.length);

    const targetPalette = THEME_PALETTES[1];
    const targetOption = options.find((el) => el.textContent?.includes(targetPalette.name));
    expect(targetOption).toBeDefined();

    act(() => {
      fireEvent.click(targetOption!);
    });

    expect(document.documentElement.getAttribute('data-palette')).toBe(targetPalette.id);
    expect(localStorage.getItem('themePalette')).toBe(targetPalette.id);
    expect(pickerBtn.getAttribute('aria-expanded')).toBe('false');
  });
});
