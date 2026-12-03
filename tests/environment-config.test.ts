import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

function assertDotenvSyntax(fileName: string): void {
  const lines = fs.readFileSync(path.join(root, fileName), 'utf8').split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    assert.match(line, /^[A-Za-z_][A-Za-z0-9_]*=.*/, `${fileName}:${index + 1} must be KEY=value`);
  }
}

test('environment files are dotenv-compatible and the template contains no database credentials', () => {
  assertDotenvSyntax('.env');
  assertDotenvSyntax('.env.example');

  const template = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  assert.doesNotMatch(template, /postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]+@/i);
  assert.doesNotMatch(template, /\b(?:cat|chmod)\b\s/);
});
