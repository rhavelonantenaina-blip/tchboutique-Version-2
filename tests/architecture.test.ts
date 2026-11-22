import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

test('separates the React frontend from a modular NestJS backend', () => {
  const expectedFiles = [
    'frontend/src/main.tsx',
    'frontend/index.html',
    'backend/src/main.ts',
    'backend/src/app.module.ts',
    'backend/src/modules/catalog/catalog.module.ts',
    'backend/src/modules/catalog/catalog.controller.ts',
    'backend/src/modules/catalog/catalog.service.ts',
    'backend/src/infrastructure/persistence/techboutique.store.ts',
    'backend/src/modules/auth/auth.module.ts',
    'backend/src/modules/auth/auth.controller.ts',
    'backend/src/modules/auth/auth.service.ts',
    'backend/src/modules/auth/dto/staff-login.dto.ts',
    'backend/src/modules/checkout/checkout.module.ts',
    'backend/src/modules/checkout/checkout.controller.ts',
    'backend/src/modules/checkout/checkout.service.ts',
  ];

  for (const file of expectedFiles) {
    assert.equal(fs.existsSync(path.join(root, file)), true, `Missing architecture file: ${file}`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>;
    scripts: Record<string, string>;
  };
  assert.ok(manifest.dependencies['@nestjs/common']);
  assert.ok(manifest.dependencies['@nestjs/core']);
  assert.match(manifest.scripts.dev, /backend\/src\/main\.ts/);
  assert.match(manifest.scripts.server, /backend\/src\/main\.ts/);
});
