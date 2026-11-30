import { SqlitePersistence, resolveDefaultDbPath } from './sqlite.persistence.ts';
import { PostgresPersistence } from './postgres.persistence.ts';

export interface MigrationResult {
  ok: boolean;
  source: string;
  target: string;
  counts: Record<string, number>;
  message: string;
}

/**
 * One-shot migration: copies the full SQLite working state into PostgreSQL.
 * PostgreSQL must be reachable (DATABASE_URL or PG_* env). The operation is a
 * single ACID transaction on the PG side, so it either fully commits or not.
 */
export async function migrateSqliteToPostgres(
  options: { sqlitePath?: string; databaseUrl?: string } = {},
): Promise<MigrationResult> {
  const sqlitePath = options.sqlitePath ?? resolveDefaultDbPath();
  if (sqlitePath === ':memory:') {
    throw new Error(
      'Cannot migrate from an in-memory SQLite database. Set DB_PATH or pass sqlitePath.',
    );
  }

  const sqlite = new SqlitePersistence(sqlitePath);
  const sourceState = sqlite.loadState();
  if (!sourceState) {
    sqlite.close();
    throw new Error(
      `SQLite database at ${sqlitePath} is not initialized. Start the app once with SQLite first.`,
    );
  }
  sqlite.close();

  const postgres = new PostgresPersistence(options.databaseUrl ?? process.env.DATABASE_URL);
  try {
    await postgres.initialize();
    if (await postgres.loadState()) {
      throw new Error('La base PostgreSQL contient déjà des données TechBoutique ; migration refusée pour éviter leur remplacement.');
    }
    await postgres.saveState(sourceState);
    const counts: Record<string, number> = {
      stores: sourceState.stores.length,
      categories: sourceState.categories.length,
      products: sourceState.products.length,
      variants: sourceState.variants.length,
      stock: sourceState.stock.length,
      customers: sourceState.customers.length,
      orders: sourceState.orders.length,
      payments: sourceState.payments.length,
      staffUsers: sourceState.staffUsers.length,
      clientAccounts: sourceState.clientAccounts.length,
      loyaltyTransactions: sourceState.loyaltyTransactions.length,
      promoCampaigns: sourceState.promoCampaigns.length,
      staffMessages: (sourceState.staffMessages ?? []).length,
      pushSubscriptions: (sourceState.pushSubscriptions ?? []).length,
    };
    return {
      ok: true,
      source: sqlitePath,
      target: 'postgres',
      counts,
      message: `Migrated ${sourceState.products.length} products / ${sourceState.orders.length} orders to PostgreSQL.`,
    };
  } finally {
    await postgres.close();
  }
}

function isMain(): boolean {
  const invoked = process.argv[1] ? process.argv[1] : '';
  return invoked.endsWith('migrate-sqlite-to-postgres.ts') || invoked.endsWith('migrate-sqlite-to-postgres.js');
}

if (isMain()) {
  migrateSqliteToPostgres()
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch((error: unknown) => {
      console.error('Migration failed:', error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
