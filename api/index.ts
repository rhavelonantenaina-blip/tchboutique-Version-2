import { createNestApplication } from '../backend/src/main.ts';
import { dbStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';
import { PostgresPersistence } from '../backend/src/infrastructure/persistence/postgres.persistence.ts';
import { shouldUsePostgres } from '../backend/src/infrastructure/persistence/postgres.config.ts';

let appPromise: Promise<import('express').Express> | null = null;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      if (shouldUsePostgres()) {
        try {
          await dbStore.attachPostgres(new PostgresPersistence(process.env.DATABASE_URL), { preferRemote: true });
        } catch {
          // En serverless, l'API répond en mode dégradé si la base est indisponible.
        }
      }
      const app = await createNestApplication({ serveFrontend: false });
      return app.getHttpAdapter().getInstance() as import('express').Express;
    })();
  }
  return appPromise;
}

export default async function handler(req: import('express').Request, res: import('express').Response) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    console.error('[api] init error', err);
    res.status(500).json({ error: 'Service indisponible.' });
  }
}