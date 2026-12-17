'use client';

import React, { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

const emptySubscribe = () => () => {};

/**
 * Portals modal overlays to document.body so parent transforms, animations,
 * and sticky z-index contexts never trap fixed positioning or block scrolling.
 */
export function ModalPortal({ children }: { children: React.ReactNode }) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!isClient || typeof document === 'undefined') {
    return null;
  }

  return createPortal(children, document.body);
}
