import { Pool, type QueryResult, type QueryResultRow } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __ajaiaDocsPgPool: Pool | undefined;
}

function shouldUseSsl(connectionString: string): boolean {
  if (process.env.DATABASE_SSL === "true") return true;
  if (process.env.DATABASE_SSL === "false") return false;
  return !/(localhost|127\.0\.0\.1)/i.test(connectionString);
}

export function getPool(): Pool {
  if (globalThis.__ajaiaDocsPgPool) {
    return globalThis.__ajaiaDocsPgPool;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const useSsl = shouldUseSsl(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  if (process.env.NODE_ENV !== "production") {
    globalThis.__ajaiaDocsPgPool = pool;
  }

  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function closePool(): Promise<void> {
  if (globalThis.__ajaiaDocsPgPool) {
    await globalThis.__ajaiaDocsPgPool.end();
    globalThis.__ajaiaDocsPgPool = undefined;
  }
}