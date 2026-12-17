import { describe, it, expect, afterEach, vi } from 'vitest';
import { resolveDatabaseUrl } from '@/lib/db';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('resolveDatabaseUrl', () => {
  it('defaults to local SQLite in non-production non-Vercel environments', () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('DATABASE_URL', '');

    const url = resolveDatabaseUrl();
    expect(url).toBe('file:./dev.db');
    expect(process.env.DATABASE_URL).toBe('file:./dev.db');
  });

  it('accepts Prisma Postgres URLs in Vercel production runtime', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('DATABASE_URL', 'postgres://user:pass@db.prisma.io:5432/postgres?sslmode=require');

    expect(resolveDatabaseUrl()).toBe(
      'postgres://user:pass@db.prisma.io:5432/postgres?sslmode=require'
    );
  });

  it('falls back to POSTGRES_URL when DATABASE_URL is absent on Vercel', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('POSTGRES_PRISMA_URL', '');
    vi.stubEnv('POSTGRES_URL', 'postgres://user:pass@db.prisma.io:5432/postgres?sslmode=require');

    const resolved = resolveDatabaseUrl();
    expect(resolved).toBe('postgres://user:pass@db.prisma.io:5432/postgres?sslmode=require');
    expect(process.env.DATABASE_URL).toBe(resolved);
  });

  it('enforces explicit GIGAFLOW_DB_PROJECT_ID guard only when configured', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('GIGAFLOW_DB_PROJECT_ID', 'expected-project-id');
    vi.stubEnv('DATABASE_URL', 'postgres://user:pass@other-host:5432/postgres');

    expect(() => resolveDatabaseUrl()).toThrow(/does not belong to configured project/);
  });
});
