import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {loadFont as loadBangers} from '@remotion/google-fonts/Bangers';
import {loadFont as loadComic} from '@remotion/google-fonts/ComicNeue';
import {
  Motion,
  SceneDef,
  Sfx,
  TimedLine,
  buildTimeline,
  sceneById,
} from './data';

const bangers = loadBangers();
const comic = loadComic('normal', {weights: ['700']});

const SFX_FONT = `${bangers.fontFamily}, Impact, "Arial Black", sans-serif`;
const TEXT_FONT = `${comic.fontFamily}, "Comic Sans MS", "Trebuchet MS", sans-serif`;

const COLORS = {M: '#4aa3ff', F: '#ff6fb1'} as const;
const LABEL = {M: 'BOY', F: 'GIRL'} as const;

// 16:9 (1280x720) layout
const LAND = {panelW: 1200, panelH: 590, panelTop: 20, capBottom: 22, capMaxW: 1120, capFont: 40};
// 9:16 (720x1280) layout
const PORT = {panelW: 660, panelH: 900, panelTop: 96, capBottom: 64, capMaxW: 660, capFont: 34};

export type MetaProps = {title: string; chapter: string; ratio: '16:9' | '9:16'};

const autoMotion = (s: SceneDef, tall: boolean): Motion => {
  if (s.motion) return s.motion;
  if (tall) return 'panDown';
  if (s.w / s.h > 1.7) return 'panRTL'; // manga reads right → left
  return s.scene % 2 === 1 ? 'zoomIn' : 'zoomOut';
};

const pulseBeat = (frame: number) => {
  const p = frame % 30;
  return (
    Math.max(0, 1 - Math.abs(p - 3) / 6) +
    0.6 * Math.max(0, 1 - Math.abs(p - 14) / 6)
  );
};

const SfxText: React.FC<{sfx: Sfx; k: number; beat: number}> = ({sfx, k, beat}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const delay = 6 + (sfx.delay ?? k * 4);
  const sp = spring({
    frame: frame - delay,
    fps,
    config: {damping: 8, stiffness: 190, mass: 0.6},
  });
  if (frame < delay) return null;
  const scale = (0.2 + 0.8 * sp) * (1 + 0.07 * beat);
  const wobble = Math.sin((frame + k * 7) / 5) * 1.5;
  const content = sfx.vertical
    ? sfx.text.split('').map((c, i) => (
        <div key={i} style={{lineHeight: 0.92}}>
          {c}
        </div>
      ))
    : sfx.text;
  return (
    <div
      style={{
        position: 'absolute',
        left: `${sfx.x}%`,
        top: `${sfx.y}%`,
        transform: `translate(-50%, -50%) rotate(${sfx.rot + wobble}deg) scale(${scale})`,
        fontFamily: SFX_FONT,
        fontSize: sfx.size,
        color: '#fff',
        letterSpacing: 2,
        textAlign: 'center',
        whiteSpace: 'nowrap',
        WebkitTextStroke: `${Math.max(6, sfx.size / 12)}px #000`,
        paintOrder: 'stroke fill',
        textShadow: '5px 6px 0 rgba(0,0,0,0.85)',
        opacity: Math.min(1, sp * 1.4),
        pointerEvents: 'none',
      }}
    >
      {content}
    </div>
  );
};

const Wave: React.FC<{color: string; active: boolean}> = ({color, active}) => {
  const frame = useCurrentFrame();
  return (
    <div style={{display: 'flex', gap: 3, alignItems: 'center', height: 22}}>
      {[0, 1, 2, 3].map((i) => {
        const h = active ? 6 + 14 * Math.abs(Math.sin(frame / 3 + i * 1.7)) : 6;
        return (
          <div
            key={i}
            style={{width: 5, height: h, borderRadius: 3, background: color}}
          />
        );
      })}
    </div>
  );
};

const Caption: React.FC<{line: TimedLine; bottom: number; maxW: number; font: number}> = ({
  line,
  bottom,
  maxW,
  font,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const local = frame - line.start;
  const sp = spring({frame: local, fps, config: {damping: 14, stiffness: 200}});
  const exit = interpolate(local, [line.dur + 2, line.dur + 8], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const color = COLORS[line.who];
  const think = line.kind === 'think';
  const words = line.text.split(/\s+/);
  const progress = Math.min(1, Math.max(0, local / line.dur));
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom,
        display: 'flex',
        justifyContent: 'center',
        opacity: Math.min(1, sp) * exit,
        transform: `translateY(${(1 - sp) * 28}px) scale(${0.92 + 0.08 * sp})`,
      }}
    >
      <div
        style={{
          maxWidth: maxW,
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          padding: '12px 30px',
          background: 'rgba(12,12,18,0.86)',
          border: `4px ${think ? 'dashed' : 'solid'} ${color}`,
          borderRadius: think ? 44 : 18,
          boxShadow: `0 0 28px ${color}66`,
        }}
      >
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4}}>
          <div
            style={{
              fontFamily: SFX_FONT,
              fontSize: 22,
              letterSpacing: 2,
              color: '#0c0c12',
              background: color,
              padding: '2px 12px',
              borderRadius: 8,
            }}
          >
            {LABEL[line.who]}
          </div>
          <Wave color={color} active={local >= 0 && local <= line.dur} />
        </div>
        <div
          style={{
            fontFamily: TEXT_FONT,
            fontWeight: 700,
            fontSize: font,
            lineHeight: 1.2,
            fontStyle: think ? 'italic' : 'normal',
            color: '#fff',
          }}
        >
          {think ? '( ' : ''}
          {words.map((w, i) => {
            const on = i / words.length <= progress;
            return (
              <span key={i} style={{color: on ? '#ffe45c' : '#ffffff'}}>
                {w}
                {i < words.length - 1 ? ' ' : ''}
              </span>
            );
          })}
          {think ? ' )' : ''}
        </div>
      </div>
    </div>
  );
};

export const SceneView: React.FC<{sceneId: string} & Partial<MetaProps>> = ({
  sceneId,
  title = 'Gantz',
  chapter = '',
}) => {
  const {width: W, height: H} = useVideoConfig();
  const portrait = H > W;
  const L = portrait ? PORT : LAND;
  const PANEL_MAX_W = L.panelW;
  const PANEL_MAX_H = L.panelH;
  const s = sceneById[sceneId];
  const tl = buildTimeline(s);
  const frame = useCurrentFrame();
  const total = tl.total;

  const tall = !portrait && s.h / s.w > 1.45;
  let bw: number;
  let bh: number;
  if (tall) {
    bw = 780;
    bh = PANEL_MAX_H;
  } else {
    const k = Math.min(PANEL_MAX_W / s.w, PANEL_MAX_H / s.h);
    bw = s.w * k;
    bh = s.h * k;
  }
  const motion = autoMotion(s, tall);

  const p = interpolate(frame, [0, total], [0, 1], {
    easing: Easing.inOut(Easing.sin),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // ---- camera ----
  let scale = 1;
  let ox = 50;
  let oy = 50;
  let objY = 50;
  switch (motion) {
    case 'zoomIn':
      scale = 1 + 0.14 * p;
      oy = 42;
      break;
    case 'zoomOut':
      scale = 1.16 - 0.16 * p;
      break;
    case 'panRTL':
      scale = 1.22;
      ox = 100 - 100 * p;
      break;
    case 'panLTR':
      scale = 1.22;
      ox = 100 * p;
      break;
    case 'panDown':
      scale = tall ? 1 + 0.06 * p : 1.22;
      oy = 100 * p;
      objY = 100 * p;
      break;
    case 'panUp':
      scale = tall ? 1 + 0.06 * p : 1.22;
      oy = 100 - 100 * p;
      objY = 100 - 100 * p;
      break;
  }

  // ---- effects ----
  const fx = s.fx;
  const beat = fx.includes('pulse') ? pulseBeat(frame) : 0;
  scale *= 1 + 0.03 * beat;

  let shakeX = 0;
  let shakeY = 0;
  if (fx.includes('shake') && frame > 8) {
    const amp = 16 * Math.exp(-(frame - 8) / 9);
    shakeX = Math.sin(frame * 2.7) * amp;
    shakeY = Math.cos(frame * 3.3) * amp * 0.7;
  }
  if (fx.includes('buzz')) {
    shakeX += Math.sin(frame * 1.9) * 2.4;
    shakeY += Math.cos(frame * 2.3) * 2.0;
  }
  const flash = fx.includes('flash')
    ? interpolate(frame, [7, 9, 18], [0, 0.9, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  const fade = interpolate(frame, [0, 10, total - 10, total], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const intro = interpolate(frame, [0, 18], [0.94, 1], {
    easing: Easing.out(Easing.cubic),
    extrapolateRight: 'clamp',
  });

  const activeLine = tl.lines.find(
    (l) => frame >= l.start && frame <= l.start + l.dur + 8,
  );

  return (
    <AbsoluteFill style={{background: '#08080c', opacity: fade}}>
      {/* blurred backdrop */}
      <AbsoluteFill style={{overflow: 'hidden'}}>
        <Img
          src={tl.image}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'blur(34px) brightness(0.45)',
            transform: `scale(${1.25 + 0.04 * p})`,
          }}
        />
      </AbsoluteFill>
      {/* halftone dots */}
      <AbsoluteFill
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.10) 1.2px, transparent 1.4px)',
          backgroundSize: '9px 9px',
          mixBlendMode: 'overlay',
        }}
      />

      {/* panel */}
      <div
        style={{
          position: 'absolute',
          left: (W - bw) / 2,
          top: L.panelTop + (PANEL_MAX_H - bh) / 2,
          width: bw,
          height: bh,
          transform: `translate(${shakeX}px, ${shakeY}px) scale(${intro})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            background: '#fff',
            border: '5px solid #f4f1ea',
            boxShadow: '0 0 0 4px #000, 0 24px 60px rgba(0,0,0,0.65)',
            boxSizing: 'border-box',
          }}
        >
          <Img
            src={tl.image}
            style={{
              width: '100%',
              height: '100%',
              objectFit: tall ? 'cover' : 'fill',
              objectPosition: `50% ${objY}%`,
              transformOrigin: `${ox}% ${oy}%`,
              transform: `scale(${scale})`,
            }}
          />
          {beat > 0 && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at center, transparent 45%, rgba(190,0,30,${0.35 * beat}) 100%)`,
              }}
            />
          )}
          <AbsoluteFill
            style={{
              background: 'radial-gradient(ellipse at center, transparent 62%, rgba(0,0,0,0.38) 100%)',
            }}
          />
          <AbsoluteFill style={{background: '#fff', opacity: flash}} />
        </div>
        {/* SFX overlay (not clipped) */}
        <div style={{position: 'absolute', inset: 0}}>
          {s.sfx.map((sf, k) => (
            <SfxText key={k} sfx={sf} k={k} beat={beat} />
          ))}
        </div>
      </div>

      {/* title / chapter chip */}
      <div
        style={{
          position: 'absolute',
          top: 18,
          left: 22,
          right: 22,
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          fontFamily: SFX_FONT,
          fontSize: portrait ? 28 : 24,
          letterSpacing: 2,
        }}
      >
        {title.trim() !== '' && (
          <div
            style={{
              color: '#fff',
              background: 'rgba(0,0,0,0.6)',
              padding: '4px 14px',
              borderRadius: 8,
            }}
          >
            {title}
          </div>
        )}
        {chapter.trim() !== '' && (
          <div
            style={{
              color: '#ffe45c',
              background: 'rgba(0,0,0,0.6)',
              padding: '4px 14px',
              borderRadius: 8,
            }}
          >
            {chapter}
          </div>
        )}
      </div>

      {/* captions */}
      {activeLine && (
        <Caption
          key={activeLine.idx}
          line={activeLine}
          bottom={L.capBottom}
          maxW={L.capMaxW}
          font={L.capFont}
        />
      )}

      {/* audio */}
      {tl.lines.map(
        (l) =>
          l.audio && (
            <Sequence key={l.idx} from={l.start} durationInFrames={l.dur + 10} layout="none">
              <Audio src={l.audio} volume={l.kind === 'think' ? 0.9 : 1} />
            </Sequence>
          ),
      )}
    </AbsoluteFill>
  );
};

export const SceneComp: React.FC<{sceneId: string} & MetaProps> = ({
  sceneId,
  title,
  chapter,
}) => <SceneView sceneId={sceneId} title={title} chapter={chapter} />;

