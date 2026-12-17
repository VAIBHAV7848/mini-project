import { execSync } from 'node:child_process';

const dbUrl = (
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL ||
  process.env.PRISMA_DATABASE_URL ||
  ''
).trim();
const isPostgres =
  dbUrl.startsWith('postgres://') ||
  dbUrl.startsWith('postgresql://') ||
  process.env.VERCEL === '1' ||
  process.env.POSTGRES_PRISMA_URL !== undefined ||
  process.env.PRISMA_DATABASE_URL !== undefined;

const schemaPath = isPostgres
  ? 'prisma/schema.postgresql.prisma'
  : 'prisma/schema.prisma';

const childEnv = { ...process.env };
if (isPostgres && dbUrl) {
  if (!childEnv.DATABASE_URL) {
    childEnv.DATABASE_URL = dbUrl;
  }
  if (!childEnv.DIRECT_URL) {
    childEnv.DIRECT_URL = dbUrl;
  }
}

console.log(`==> [Prisma] Generating client using schema: ${schemaPath} (isPostgres=${isPostgres})`);
execSync(`npx prisma generate --schema=${schemaPath}`, { stdio: 'inherit', env: childEnv });
