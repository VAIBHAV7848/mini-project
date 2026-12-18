'use client';

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

export function Dialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
}: DialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const autofocusTarget =
      dialogRef.current?.querySelector<HTMLElement>(
        '[data-autofocus], input:not([type="hidden"]), textarea, select'
      ) ??
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).find((el) => el.getAttribute('aria-label') !== 'Close dialog') ??
      dialogRef.current;

    autofocusTarget?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const focusables = dialogRef.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        ) as NodeListOf<HTMLElement>;

        if (!focusables || focusables.length === 0) return;

        const firstElement = focusables[0];
        const lastElement = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && document.body.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain">
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-300"
          onClick={onClose}
          aria-hidden="true"
        />
        <div className="min-h-full flex items-center justify-center p-3 sm:p-6">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            aria-describedby={description ? "dialog-description" : undefined}
            tabIndex={-1}
            className={`relative z-10 w-full ${maxWidthClass} bg-[var(--color-surface)] border border-[var(--color-border-default)] rounded-lg shadow-2xl flex flex-col max-h-[90dvh] my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-200`}
          >
            <div className="shrink-0 flex items-center justify-between gap-3 p-4 sm:p-5 border-b border-[var(--color-border-subtle)]">
              <div className="min-w-0">
                <h2 id="dialog-title" className="text-lg font-semibold text-paper">{title}</h2>
                {description && <p id="dialog-description" className="text-sm text-[var(--color-text-muted)] mt-1">{description}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="shrink-0 p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-paper hover:bg-[var(--color-surface-elevated)] transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {children}
            </div>
            {footer && (
              <div className="shrink-0 p-4 sm:p-5 border-t border-[var(--color-border-subtle)] rounded-b-lg flex items-center justify-end gap-3 bg-[var(--color-surface)]">
                {footer}
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
