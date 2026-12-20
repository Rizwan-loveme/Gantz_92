import raw from './dialogues.json';
import timingRaw from './timing.json';
import {audio} from './audio';
import {images} from './images';

export const FPS = 30;
export const W = 1280;
export const H = 720;

export type Who = 'M' | 'F';
export type Motion = 'zoomIn' | 'zoomOut' | 'panRTL' | 'panLTR' | 'panDown' | 'panUp';
export type Fx = 'pulse' | 'shake' | 'buzz' | 'flash';

export type Line = {who: Who; kind: 'say' | 'think'; text: string; tts?: string};
export type Sfx = {
  text: string;
  x: number;
  y: number;
  size: number;
  rot: number;
  vertical?: boolean;
  delay?: number;
};
export type SceneDef = {
  id: string;
  page: number;
  scene: number;
  image: string;
  w: number;
  h: number;
  lines: Line[];
  sfx: Sfx[];
  fx: Fx[];
  motion?: Motion;
  minSec?: number;
};

export const scenes = (raw as unknown as {scenes: SceneDef[]}).scenes;
export const sceneById: Record<string, SceneDef> = Object.fromEntries(
  scenes.map((s) => [s.id, s]),
);

const timing = timingRaw as Record<string, number>;

const LEAD = 14; // frames before first line
const GAP = 10; // frames between lines
const TAIL = 24; // frames after last line

export type TimedLine = Line & {
  idx: number;
  start: number;
  dur: number;
  audio?: string;
};

export type Timeline = {
  lines: TimedLine[];
  total: number;
  image: string;
};

const estimateSec = (text: string) => text.split(/\s+/).length * 0.38 + 0.7;

export const buildTimeline = (s: SceneDef): Timeline => {
  let t = LEAD;
  const lines: TimedLine[] = s.lines.map((l, i) => {
    const sec = timing[`${s.id}_${i}`] ?? estimateSec(l.text);
    const dur = Math.max(12, Math.ceil(sec * FPS));
    const start = t;
    t += dur + GAP;
    return {...l, idx: i, start, dur, audio: audio[`${s.id}_${i}`]};
  });
  const hasLines = lines.length > 0;
  const body = hasLines ? t - GAP + TAIL : 0;
  const minSec = s.minSec ?? (hasLines ? 2.2 : 3.0);
  return {
    lines,
    total: Math.max(Math.round(minSec * FPS), body),
    image: images[s.id],
  };
};

export const sceneFrames = (s: SceneDef) => buildTimeline(s).total;

export const fullFrames = scenes.reduce((a, s) => a + sceneFrames(s), 0);
