import { PrismaClient } from '@prisma/client';

export const GIGAFLOW_PROJECT_ID = process.env.GIGAFLOW_DB_PROJECT_ID?.trim() || 'db.prisma.io';

/**
 * Resolves the database connection URL with environment isolation and test fallbacks.
 */
export function resolveDatabaseUrl(): string | undefined {
  const isVercel = process.env.VERCEL === '1';
  const isProduction = process.env.NODE_ENV === 'production';

  // 1. In local non-production and test runs, default to SQLite file database
  if (!isVercel && !isProduction) {
    const url = process.env.DATABASE_URL?.trim() || 'file:./dev.db';
    if (!process.env.DATABASE_URL) {
      process.env.DATABASE_URL = url;
    }
    return url;
  }

  // 2. Resolve Vercel / production database URL with provider fallbacks
  const envUrl = (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    process.env.PRISMA_DATABASE_URL
  )?.trim();

  if (envUrl && !process.env.DATABASE_URL) {
    process.env.DATABASE_URL = envUrl;
  }

  // 3. Enforce optional explicit project isolation when configured
  const explicitProjectGuard = process.env.GIGAFLOW_DB_PROJECT_ID?.trim();
  if (
    explicitProjectGuard &&
    envUrl &&
    (envUrl.startsWith('postgres://') || envUrl.startsWith('postgresql://')) &&
    !envUrl.includes(explicitProjectGuard)
  ) {
    throw new Error(
      `[Prisma DB Guard] Provided DATABASE_URL does not belong to configured project (${explicitProjectGuard}). Cross-project connection blocked.`
    );
  }

  return envUrl || undefined;
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  sqliteConfigured?: Promise<void>;
};

const resolvedUrl = resolveDatabaseUrl();

function configureSqlitePragmas(client: PrismaClient, url?: string): Promise<void> {
  if (!url || !url.startsWith('file:')) {
    return Promise.resolve();
  }
  if (!globalForPrisma.sqliteConfigured) {
    globalForPrisma.sqliteConfigured = (async () => {
      try {
        await client.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
        await client.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
        await client.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
        await client.$queryRawUnsafe('PRAGMA temp_store = MEMORY;');
      } catch {
        // Ignore initialization errors when DB file is not yet pushed
      }
    })();
  }
  return globalForPrisma.sqliteConfigured;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: resolvedUrl
      ? {
          db: {
            url: resolvedUrl,
          },
        }
      : undefined,
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

globalForPrisma.prisma = prisma;
void configureSqlitePragmas(prisma, resolvedUrl);

export default prisma;
