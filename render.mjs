// Usage: node render.mjs [full|scenes|both]
// Options via env (or --title= --chapter= --ratio=):
//   TITLE (default "Gantz"), CHAPTER (default ""),
//   RATIO ("16:9" | "9:16" | "both", default "both" -> renders every video in both ratios)
// Output files carry the ratio: manga_full_16x9.mp4, scene_p01s01_9x16.mp4 ...
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv[2] ?? 'full';
const arg = (k) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : undefined;
};
const title = arg('title') ?? process.env.TITLE ?? 'Gantz';
const chapter = arg('chapter') ?? process.env.CHAPTER ?? '';
const ratioOpt = arg('ratio') ?? process.env.RATIO ?? 'both';
const ratios = ratioOpt === '16:9' || ratioOpt === '9:16' ? [ratioOpt] : ['16:9', '9:16'];
console.log('Options:', JSON.stringify({title, chapter, ratios}));
const outDir = path.resolve('out');
fs.mkdirSync(outDir, {recursive: true});

console.log('Bundling...');
const serveUrl = await bundle({entryPoint: path.resolve('index.ts')});

const renderOne = async (id, base, ratio) => {
  const meta = {title, chapter, ratio};
  const file = `${base}_${ratio.replace(':', 'x')}.mp4`;
  const inputProps = id === 'Full' ? meta : {sceneId: id, ...meta};
  const composition = await selectComposition({serveUrl, id, inputProps});
  console.log(`Rendering ${id} (${composition.durationInFrames} frames) -> ${file}`);
  await renderMedia({
    composition,
    serveUrl,
    inputProps,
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

for (const ratio of ratios) {
  if (mode === 'full' || mode === 'both') {
    await renderOne('Full', 'manga_full', ratio);
  }

  if (mode === 'scenes' || mode === 'both') {
    const dialogues = JSON.parse(fs.readFileSync('dialogues.json', 'utf8'));
    for (const s of dialogues.scenes) {
      await renderOne(s.id, `scene_${s.id}`, ratio);
    }
  }
}

console.log('All done.');
