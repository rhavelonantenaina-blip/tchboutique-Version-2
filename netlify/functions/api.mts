import serverlessHttp from 'serverless-http';

interface ExpressResult {
  statusCode: number;
  headers: Record<string, string>;
  cookies: string[];
  body: string;
  isBase64Encoded: boolean;
}

async function initialize() {
  const { createNestApplication } = await import('../../backend/src/main.ts');
  const { dbStore } = await import('../../backend/src/infrastructure/persistence/techboutique.store.ts');
  const { shouldUsePostgres } = await import('../../backend/src/infrastructure/persistence/postgres.config.ts');
  if (shouldUsePostgres()) {
    const { PostgresPersistence } = await import('../../backend/src/infrastructure/persistence/postgres.persistence.ts');
    const persistence = new PostgresPersistence(process.env.DATABASE_URL);
    try {
      await dbStore.attachPostgres(persistence, { preferRemote: true });
    } catch (error) {
      await persistence.close().catch(() => undefined);
      throw error;
    }
  } else if (process.env.AWS_LAMBDA_FUNCTION_NAME && process.env.NETLIFY_DEV !== 'true') {
    throw new Error('PostgreSQL is required for the deployed API.');
  }

  const app = await createNestApplication({ serveFrontend: false });
  const handle = serverlessHttp(app.getHttpAdapter().getInstance(), { binary: true });
  return { handle, dbStore };
}

let appPromise: ReturnType<typeof initialize> | undefined;

export const config = { path: '/api/*' };

export default async function api(request: Request, context: { ip: string }): Promise<Response> {
  try {
    const { handle, dbStore } = await (appPromise ??= initialize().catch((error: unknown) => {
      appPromise = undefined;
      throw error;
    }));
    const url = new URL(request.url);
    const result = await handle({
      version: '2.0',
      rawPath: url.pathname,
      rawQueryString: url.search.slice(1),
      requestContext: { http: { method: request.method, sourceIp: context.ip } },
      headers: Object.fromEntries(request.headers),
      body: Buffer.from(await request.arrayBuffer()),
    }, {}) as ExpressResult;
    await dbStore.flushRemoteSync();

    const headers = new Headers(result.headers);
    for (const cookie of result.cookies) headers.append('Set-Cookie', cookie);
    const allowsBody = request.method !== 'HEAD' && ![204, 205, 304].includes(result.statusCode);
    const body = allowsBody ? Buffer.from(result.body, result.isBase64Encoded ? 'base64' : 'utf8') : null;
    return new Response(body, { status: result.statusCode, headers });
  } catch (error) {
    console.error('[netlify api] request failed', error instanceof Error ? error.name : 'UnknownError');
    return Response.json({ error: 'Service indisponible.' }, { status: 503 });
  }
}
