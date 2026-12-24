import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = process.cwd();
const manifest = resolve(root, 'docs/baseline/BASELINE_MANIFEST.sha256');
const lines = readFileSync(manifest, 'utf8').split(/\r?\n/).filter(Boolean);
let failures = 0;

if (lines.length === 0) {
  console.error('Baseline manifest is empty');
  process.exitCode = 1;
}

for (const line of lines) {
  const entry = /^([a-fA-F0-9]{64}) {2}(.+)$/.exec(line);
  if (!entry) {
    console.error(`Invalid baseline manifest entry: ${line}`);
    failures++;
    continue;
  }

  const [, expected, listedPath] = entry;
  const path = resolve(root, listedPath);
  const withinRoot = !isAbsolute(listedPath) && relative(root, path) !== '..' &&
    !relative(root, path).startsWith(`..${sep}`);
  if (!withinRoot || !listedPath.startsWith('docs/baseline/')) {
    console.error(`${listedPath}: invalid baseline path`);
    failures++;
    continue;
  }
  if (!existsSync(path)) {
    console.error(`${listedPath}: missing file`);
    failures++;
    continue;
  }

  // Windows checkouts can convert line endings; preserve every other byte in the hash input.
  const bytes = readFileSync(path);
  const normalized = Buffer.from(bytes.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
  const actual = createHash('sha256').update(normalized).digest('hex');
  if (actual !== expected.toLowerCase()) {
    console.error(`${listedPath}: checksum mismatch`);
    failures++;
  } else {
    console.log(`${listedPath}: OK`);
  }
}

if (failures > 0) process.exitCode = 1;
else if (lines.length > 0) console.log(`${lines.length}/${lines.length} baseline files verified`);
