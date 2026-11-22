import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();

function read(relativePath: string): string {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('uses Nest 11-compatible wildcard paths for public write throttling', () => {
  const appModule = read('backend/src/app.module.ts');

  assert.match(appModule, /api\/v1\/public\/\{\*path\}/);
  assert.match(appModule, /api\/v1\/webhooks\/\{\*path\}/);
  assert.doesNotMatch(appModule, /api\/v1\/(?:public|webhooks)\/\*/);
});

test('refuses an Android release build without a dedicated release keystore', () => {
  const gradle = read('android/app/build.gradle');

  assert.match(gradle, /throw new GradleException\(/);
  assert.doesNotMatch(gradle, /signingConfig keystorePropertiesFile\.exists\(\) \? signingConfigs\.release : signingConfigs\.debug/);
});

test('ships an installable PWA shell and registers its service worker only on the web', () => {
  assert.ok(fs.existsSync(path.join(root, 'frontend/public/manifest.webmanifest')));
  assert.ok(fs.existsSync(path.join(root, 'frontend/public/service-worker.js')));

  const entry = read('frontend/src/main.tsx');
  assert.match(entry, /serviceWorker\.register\('\/service-worker\.js'\)/);
  assert.match(entry, /!Capacitor\.isNativePlatform\(\)/);
});

test('contains a CI workflow for the mandatory quality gates', () => {
  const workflow = read('.github/workflows/quality.yml');

  assert.match(workflow, /npm ci/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run typecheck/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /npm audit --omit=dev/);
});
