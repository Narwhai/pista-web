// Stage only compiled assets and licence notices, never node_modules or media.
import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(frontend, 'dist/media-spike');
const destination = path.resolve(frontend, '../backend/cmd/media-spike/assets');
await stat(path.join(source, 'browser/index.html'));
await stat(path.join(source, '3rdpartylicenses.txt'));
await mkdir(destination, { recursive: true });
for (const name of await readdir(destination)) {
  if (name !== 'README.md') {
    await rm(path.join(destination, name), { recursive: true, force: true });
  }
}
await cp(path.join(source, 'browser'), destination, { recursive: true });
await cp(path.join(source, '3rdpartylicenses.txt'), path.join(destination, '3rdpartylicenses.txt'));
console.log('Staged Angular media-spike assets for go:embed.');
