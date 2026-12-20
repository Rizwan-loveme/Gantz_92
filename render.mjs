// Usage: node render.mjs [full|scenes|both]
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv[2] ?? 'full';
const outDir = path.resolve('out');
fs.mkdirSync(outDir, {recursive: true});

console.log('Bundling...');
const serveUrl = await bundle({entryPoint: path.resolve('index.ts')});

const renderOne = async (id, file) => {
  const composition = await selectComposition({serveUrl, id});
  console.log(`Rendering ${id} (${composition.durationInFrames} frames) -> ${file}`);
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    audioCodec: 'aac',
    crf: 20,
    outputLocation: path.join(outDir, file),
    onProgress: ({progress}) => {
      if (Math.round(progress * 100) % 25 === 0) {
        process.stdout.write(`  ${id}: ${Math.round(progress * 100)}%\n`);
      }
    },
  });
};

if (mode === 'full' || mode === 'both') {
  await renderOne('Full', 'manga_full.mp4');
}

if (mode === 'scenes' || mode === 'both') {
  const dialogues = JSON.parse(fs.readFileSync('dialogues.json', 'utf8'));
  for (const s of dialogues.scenes) {
    await renderOne(s.id, `scene_${s.id}.mp4`);
  }
}

console.log('All done.');
