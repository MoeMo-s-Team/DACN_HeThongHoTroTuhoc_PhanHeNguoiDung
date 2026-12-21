import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiRoot = dirname(dirname(fileURLToPath(import.meta.url)));
for (const version of ['release1', 'release2', 'teacher-evidence1']) {
  const source = join(apiRoot, 'src', 'ai', 'schemas', version);
  const destination = join(apiRoot, 'dist', 'src', 'ai', 'schemas', version);
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true, force: true });
}
