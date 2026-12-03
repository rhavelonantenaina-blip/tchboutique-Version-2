import { createNestApplication } from '../backend/src/main.ts';
import { dbStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';
import { PostgresPersistence } from '../backend/src/infrastructure/persistence/postgres.persistence.ts';
import { shouldUsePostgres } from '../backend/src/infrastructure/persistence/postgres.config.ts';

let appPromise: Promise<import('express').Express> | null = null;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      if (process.env.NODE_ENV === 'production' && (process.env.SESSION_SECRET?.trim().length ?? 0) < 32) {
        throw new Error('SESSION_SECRET must be configured in production with at least 32 characters.');
      }
      if (process.env.NODE_ENV === 'production' && !shouldUsePostgres()) {
        throw new Error('PostgreSQL doit être configuré en production.');
      }
      if (shouldUsePostgres()) {
        try {
          await dbStore.attachPostgres(new PostgresPersistence(process.env.DATABASE_URL), { preferRemote: true });
        } catch (error) {
          throw new Error('PostgreSQL indisponible', { cause: error });
        }
      }
      const app = await createNestApplication({ serveFrontend: false });
      return app.getHttpAdapter().getInstance() as import('express').Express;
    })().catch((error) => {
      appPromise = null;
      throw error;
    });
  }
  return appPromise;
}

export default async function handler(req: import('express').Request, res: import('express').Response) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    console.error('[api] init error', err);
    res.status(503).json({ error: 'Service indisponible.' });
  }
}
