import { compute } from '@prisma/composer-prisma-cloud';
import { rawHttpContract } from '@prisma/composer/http';
import { field, secretString } from '@prisma/composer/arktype';
import { type } from 'arktype';
import node from '@prisma/composer/node';

export default compute({
  name: 'api',
  deps: {},
  input: type({
    databaseUrl: secretString(),
    sessionSecret: secretString(),
    appUrl: field(type('string')),
  }),
  build: node({
    module: import.meta.url,
    entry: '../../../dist/compute-api.mjs',
    dependencies: 'bundled',
  }),
  expose: { http: rawHttpContract },
});
