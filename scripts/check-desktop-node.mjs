import { readFile } from 'node:fs/promises';

const expected = (await readFile(new URL('../.node-version', import.meta.url), 'utf8')).trim();
if (process.versions.node !== expected) {
  throw new Error(
    `Desktop builds require Node ${expected}, found ${process.versions.node}. Select frontend/.node-version before building.`,
  );
}
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
if (
  typeof manifest.packageManager !== 'string' ||
  !/^npm@\d+\.\d+\.\d+$/.test(manifest.packageManager)
) {
  throw new Error('frontend/package.json must pin an exact npm packageManager version.');
}
console.log(`Desktop frontend toolchain: Node ${expected}, ${manifest.packageManager}`);
