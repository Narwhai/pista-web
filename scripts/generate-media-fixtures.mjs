// Synthetic, deterministic pink noise only; no copyrighted recordings.
// Requires a user-installed ffmpeg with the named encoders. Never installs it.
import { mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const directory = process.argv[2];
if (!directory || process.argv.length !== 3) {
  throw new Error('Usage: node scripts/generate-media-fixtures.mjs <NEW-output-directory>');
}
const output = path.resolve(directory);
await mkdir(output); // Refuse an existing directory rather than overwrite fixtures.
const formats = [
  ['01-vbr.mp3', ['-c:a', 'libmp3lame', '-q:a', '2']],
  ['02-lossless.flac', ['-c:a', 'flac']],
  ['03-vorbis.ogg', ['-c:a', 'libvorbis', '-q:a', '5']],
  ['04-aac.m4a', ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart']],
  ['05-alac.m4a', ['-c:a', 'alac', '-movflags', '+faststart']],
  ['06-opus.ogg', ['-c:a', 'libopus', '-b:a', '128k']],
];
const commands = [];
for (const [name, encoder] of formats) {
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-n',
    '-f',
    'lavfi',
    '-i',
    'anoisesrc=color=pink:amplitude=0.05:seed=12345:sample_rate=48000:duration=30',
    '-ac',
    '2',
    ...encoder,
    path.join(output, name),
  ];
  const result = spawnSync('ffmpeg', args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`ffmpeg failed for ${name} (exit ${result.status})`);
  commands.push({ name, args });
}
const version = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
if (version.error) throw version.error;
if (version.status !== 0) throw new Error('Could not record ffmpeg provenance');
await writeFile(
  path.join(output, 'provenance.json'),
  JSON.stringify(
    {
      source: 'Synthetic seeded 30-second stereo pink noise. Generated locally, not a recording.',
      ffmpeg: version.stdout,
      commands,
    },
    null,
    2,
  ),
);
console.log(`Created six media fixtures in ${output}`);
