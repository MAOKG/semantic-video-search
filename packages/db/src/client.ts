import pg from "pg";

const { Pool } = pg;

export type Db = pg.Pool;

export function createDb(connectionString = process.env.DATABASE_URL): Db {
  if (!connectionString) {
    throw new Error("DATABASE_URL is required");
  }
  return new Pool({ connectionString });
}

let defaultDb: Db | undefined;

export function getDb(connectionString = process.env.DATABASE_URL): Db {
  defaultDb ??= createDb(connectionString);
  return defaultDb;
}

export async function closeDb(): Promise<void> {
  await defaultDb?.end();
  defaultDb = undefined;
}
