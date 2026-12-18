/** @vitest-environment jsdom */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { AppShell } from '@/components/layout/AppShell';
import { Dialog } from '@/components/ui/Dialog';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { RoleProvider } from '@/components/layout/RoleContext';
import { ThemeProvider } from '@/components/theme/ThemeContext';

// We need to mock next/navigation usePathname and useRouter
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
}));

describe('Engine 04 (Web) - UI Components', () => {
  describe('AppShell', () => {
    it('should render the correct navigation items for CLIENT role', () => {
      // Set localStorage to force CLIENT initially
      localStorage.setItem('activeRole', 'CLIENT');
      render(
        <ThemeProvider>
          <RoleProvider>
            <AppShell>
              <div>Content</div>
            </AppShell>
          </RoleProvider>
        </ThemeProvider>
      );

      expect(screen.getAllByText('Projects').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Gigs').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Contracts').length).toBeGreaterThan(0);
    });

    it('should call onRoleChange (setRole) when role dropdown is changed', () => {
      localStorage.setItem('activeRole', 'CLIENT');
      const { container } = render(
        <ThemeProvider>
          <RoleProvider>
            <AppShell>
              <div>Content</div>
            </AppShell>
          </RoleProvider>
        </ThemeProvider>
      );

      const selects = screen.getAllByRole('combobox');
      fireEvent.change(selects[0], { target: { value: 'FREELANCER' } });

      // Since context updates state, the UI should now show Freelancer items including Projects
      expect(screen.getAllByText('Projects').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Gigs').length).toBeGreaterThan(0);
      expect(screen.getAllByText('My Contracts').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Wallet & Settings').length).toBeGreaterThan(0);

      // Switch to Reviewer Workspace and verify Ledger Audit link is exposed
      fireEvent.change(selects[0], { target: { value: 'REVIEWER' } });
      expect(screen.getAllByText('Dispute Cases').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Ledger Audit').length).toBeGreaterThan(0);
    });

    it('should open custom workspace dropdown when trigger button is clicked and allow role selection', () => {
      localStorage.setItem('activeRole', 'CLIENT');
      render(
        <ThemeProvider>
          <RoleProvider>
            <AppShell>
              <div>Content</div>
            </AppShell>
          </RoleProvider>
        </ThemeProvider>
      );

      const triggerBtn = screen.getByRole('button', { name: /Switch workspace role/i });
      expect(triggerBtn).toBeDefined();

      // Click to open dropdown
      fireEvent.click(triggerBtn);

      // Dropdown menu should be visible with options
      const listbox = screen.getByRole('listbox');
      expect(listbox).toBeDefined();
      expect(within(listbox).getByText('Engineer Workspace')).toBeDefined();
      expect(within(listbox).getByText('Reviewer Workspace')).toBeDefined();
      expect(within(listbox).getByText('Admin Console')).toBeDefined();

      // Click Engineer Workspace option
      const engineerOption = within(listbox).getByRole('option', { name: /Engineer Workspace/i });
      fireEvent.click(engineerOption);

      // UI should now reflect Freelancer persona and navigation
      expect(screen.getAllByText('Gigs').length).toBeGreaterThan(0);
      expect(screen.getAllByText('My Contracts').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Charlie Developer').length).toBeGreaterThan(0);
    });

    it('should close dropdown when Escape key is pressed', () => {
      render(
        <ThemeProvider>
          <RoleProvider>
            <AppShell>
              <div>Content</div>
            </AppShell>
          </RoleProvider>
        </ThemeProvider>
      );

      const triggerBtn = screen.getByRole('button', { name: /Switch workspace role/i });
      fireEvent.click(triggerBtn);
      expect(screen.getByRole('listbox')).toBeDefined();

      // Press Escape
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('listbox')).toBeNull();
    });
  });

  describe('Dialog Transaction UX', () => {
    it('should not render when isOpen is false', () => {
      render(
        <Dialog isOpen={false} onClose={vi.fn()} title="Test Dialog">
          <div>Dialog Content</div>
        </Dialog>
      );
      expect(screen.queryByText('Test Dialog')).toBeNull();
    });

    it('should trap focus and display correctly when isOpen is true', () => {
      const onClose = vi.fn();
      render(
        <Dialog isOpen={true} onClose={onClose} title="Release Escrow">
          <div>Are you sure?</div>
        </Dialog>
      );

      expect(screen.getByText('Release Escrow')).toBeDefined();
      expect(screen.getByText('Are you sure?')).toBeDefined();
    });

    it('should portal to document.body, trigger onClose on backdrop click, and restore body overflow', () => {
      const onClose = vi.fn();
      document.body.style.overflow = 'auto';
      const { container, rerender } = render(
        <div className="transformed-parent">
          <Dialog
            isOpen={true}
            onClose={onClose}
            title="Close Me"
            footer={<button type="button">Confirm</button>}
          >
            <div>Scrollable Content</div>
          </Dialog>
        </div>
      );

      // Must portal to document.body rather than staying trapped inside parent containers
      expect(container.querySelector('[role="dialog"]')).toBeNull();
      const dialog = document.body.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(dialog?.className).toContain('max-h-[90dvh]');
      expect(document.body.style.overflow).toBe('hidden');

      const backdrop = document.body.querySelector('.backdrop-blur-sm');
      expect(backdrop).not.toBeNull();
      fireEvent.click(backdrop!);
      expect(onClose).toHaveBeenCalled();

      rerender(
        <div className="transformed-parent">
          <Dialog isOpen={false} onClose={onClose} title="Close Me">
            <div>Scrollable Content</div>
          </Dialog>
        </div>
      );
      expect(document.body.style.overflow).toBe('auto');
      document.body.style.overflow = '';
    });

    it('should preserve input focus across parent re-renders with new inline onClose callbacks', () => {
      const closeSpy = vi.fn();
      function HostForm() {
        const [title, setTitle] = React.useState('');
        const [budget, setBudget] = React.useState('');
        return (
          <Dialog
            isOpen={true}
            onClose={() => closeSpy()}
            title="Post New Client Project"
          >
            <input
              aria-label="Project Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <input
              aria-label="Total Budget"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </Dialog>
        );
      }

      render(<HostForm />);
      const budgetInput = screen.getByLabelText('Total Budget') as HTMLInputElement;
      budgetInput.focus();
      expect(document.activeElement).toBe(budgetInput);

      fireEvent.change(budgetInput, { target: { value: '2' } });
      fireEvent.change(budgetInput, { target: { value: '2000' } });

      expect(budgetInput.value).toBe('2000');
      expect(document.activeElement).toBe(budgetInput);
      expect(closeSpy).not.toHaveBeenCalled();
    });
  });

  describe('Theme Toggling & Document Contrast State', () => {
    it('should toggle between dark and light themes and update documentElement class', () => {
      localStorage.clear();
      document.documentElement.className = '';

      render(
        <ThemeProvider>
          <ThemeToggle />
        </ThemeProvider>
      );

      const toggleBtn = screen.getByRole('button', { name: /Toggle light or dark theme/i });
      expect(toggleBtn).toBeDefined();

      // Initial theme defaults to light-first
      expect(document.documentElement.classList.contains('light')).toBe(true);

      // Toggle to dark mode
      fireEvent.click(toggleBtn);
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(localStorage.getItem('theme')).toBe('dark');

      // Toggle back to light mode
      fireEvent.click(toggleBtn);
      expect(document.documentElement.classList.contains('light')).toBe(true);
      expect(localStorage.getItem('theme')).toBe('light');
    });
  });
});
