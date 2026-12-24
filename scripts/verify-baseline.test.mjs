import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = join(dirname(fileURLToPath(import.meta.url)), 'verify-baseline.mjs');
const manifestPath = 'docs/baseline/BASELINE_MANIFEST.sha256';
const documentPath = 'docs/baseline/example.md';

function fixture(t, content = '# Baseline\r\nBody\r\n') {
  const root = mkdtempSync(join(tmpdir(), 'dacn-baseline-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'docs/baseline'), { recursive: true });
  writeFileSync(join(root, documentPath), content);
  const expected = createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex');
  writeFileSync(join(root, manifestPath), `${expected}  ${documentPath}\r\n`);
  return root;
}

test('accepts CRLF checkout of an LF-hashed baseline without modifying files', (t) => {
  const root = fixture(t);
  const documentBefore = readFileSync(join(root, documentPath));
  const manifestBefore = readFileSync(join(root, manifestPath));
  const output = execFileSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  assert.match(output, /1\/1 baseline files verified/);
  assert.deepEqual(readFileSync(join(root, documentPath)), documentBefore);
  assert.deepEqual(readFileSync(join(root, manifestPath)), manifestBefore);
});

test('rejects a changed baseline file', (t) => {
  const root = fixture(t, '# Baseline\r\nChanged body\r\n');
  writeFileSync(join(root, documentPath), '# Baseline\r\nChanged again\r\n');
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /checksum mismatch/);
});

test('rejects a missing baseline file', (t) => {
  const root = fixture(t);
  rmSync(join(root, documentPath));
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing file/);
});
