'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export type Role = 'CLIENT' | 'FREELANCER' | 'REVIEWER' | 'ADMIN';

export const PERSONAS = {
  CLIENT: { id: '9d640d0c-137c-47dd-a118-084d7e2ec807', name: 'Alice Client', email: 'client1@escrow.local' },
  FREELANCER: { id: 'a7a09030-f1c7-4d58-82db-e7a556871fc4', name: 'Charlie Developer', email: 'dev1@escrow.local' },
  REVIEWER: { id: '54da6e71-a111-49f9-ac18-e25817066cbf', name: 'Judge Reviewer', email: 'reviewer1@escrow.local' },
  ADMIN: { id: '233616fd-2260-4131-882a-bb9e50f295b1', name: 'Vaibhav Chavanpatil (VAIBHAV)', email: 'admin@escrow.local' },
};

interface RoleContextType {
  role: Role;
  setRole: (role: Role) => void;
  currentPersona: { id: string; name: string; email: string };
  walletBalance: number | null;
  isBalanceLoading: boolean;
  refreshSession: () => Promise<void>;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<Role>('CLIENT');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [isBalanceLoading, setIsBalanceLoading] = useState(false);
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const fetchPersonaSession = useCallback(async (targetRole: Role) => {
    if (typeof fetch !== 'function') return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setIsBalanceLoading(true);
    try {
      const res = await fetch('/api/auth/session', {
        headers: { 'x-user-id': PERSONAS[targetRole].id },
        signal: controller.signal,
      });
      if (!res?.ok || seq !== seqRef.current || controller.signal.aborted) return;
      const payload = await res.json();
      if (seq !== seqRef.current || controller.signal.aborted) return;
      if (typeof payload?.data?.balance === 'number') {
        setWalletBalance(payload.data.balance);
      }
    } catch {
      // Ignore abort or isolated test environment errors
    } finally {
      if (seq === seqRef.current && !controller.signal.aborted) {
        setIsBalanceLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('activeRole') as Role;
    if (saved && PERSONAS[saved]) {
      setRoleState(saved);
      fetchPersonaSession(saved);
      return () => {
        abortRef.current?.abort();
      };
    }

    if (typeof fetch !== 'function') return;
    if (typeof window !== 'undefined') {
      const p = window.location?.pathname || '';
      if (p === '/login' || p === '/auth/callback') {
        setIsBalanceLoading(false);
        return;
      }
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;
    setIsBalanceLoading(true);

    fetch('/api/auth/session', { signal: controller.signal })
      .then((res) => (res?.ok ? res.json() : null))
      .then((data) => {
        if (seq !== seqRef.current || controller.signal.aborted) return;
        const sessionRole = data?.data?.role as Role | undefined;
        if (sessionRole && PERSONAS[sessionRole]) {
          setRoleState(sessionRole);
          localStorage.setItem('activeRole', sessionRole);
        }
        if (typeof data?.data?.balance === 'number') {
          setWalletBalance(data.data.balance);
        }
      })
      .catch(() => {
        // Ignore abort or isolated component test errors
      })
      .finally(() => {
        if (seq === seqRef.current && !controller.signal.aborted) {
          setIsBalanceLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [fetchPersonaSession]);

  const setRole = useCallback(
    (newRole: Role) => {
      setRoleState(newRole);
      setWalletBalance(null);
      localStorage.setItem('activeRole', newRole);
      fetchPersonaSession(newRole);
    },
    [fetchPersonaSession]
  );

  const refreshSession = useCallback(async () => {
    await fetchPersonaSession(role);
  }, [fetchPersonaSession, role]);

  return (
    <RoleContext.Provider
      value={{
        role,
        setRole,
        currentPersona: PERSONAS[role],
        walletBalance,
        isBalanceLoading,
        refreshSession,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const context = useContext(RoleContext);
  if (!context) throw new Error('useRole must be used within RoleProvider');
  return context;
}
