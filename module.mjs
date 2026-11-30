import { appRoot } from '@prisma/composer';
import { variable, publicUrl } from '@prisma/composer-prisma-cloud';
import api from './backend/src/compute/techboutique-api.service.mjs';

export default appRoot('techboutique', ({ provision }) => {
  const databaseUrl = provision(variable.secret({ name: 'TECHBOUTIQUE_DATABASE_URL' }));
  const sessionSecret = provision(variable.secret({ name: 'TECHBOUTIQUE_SESSION_SECRET' }));
  const appUrl = provision(variable({ name: 'TECHBOUTIQUE_APP_URL' }));
  const service = provision(api, { input: { databaseUrl, sessionSecret, appUrl } });
  provision(publicUrl({ id: 'publicApi', url: publicUrl.prismaBuild(), target: service.http }));
});
