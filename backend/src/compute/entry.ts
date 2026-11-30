import service from './techboutique-api.service.mjs';

const input = service.input();
process.env.DATABASE_URL = input.databaseUrl.expose();
process.env.SESSION_SECRET = input.sessionSecret.expose();
process.env.APP_URL = input.appUrl;
process.env.DB_DRIVER = 'postgres';
process.env.NODE_ENV = 'production';
process.env.BACKUP_INTERVAL_MIN = '0';

const { bootstrap } = await import('../main.ts');
await bootstrap({ port: service.port(), serveFrontend: false });
