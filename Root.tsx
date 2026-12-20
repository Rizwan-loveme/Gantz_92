import React from 'react';
import {Audio, Composition, Series, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import bgm from './bgm.mp3';
import {FPS, fullFrames, sceneFrames, scenes} from './data';
import {MetaProps, SceneComp, SceneView} from './Scene';

const dims = (ratio: MetaProps['ratio']) =>
  ratio === '9:16' ? {width: 720, height: 1280} : {width: 1280, height: 720};

const defaults: MetaProps = {title: 'Gantz', chapter: '', ratio: '16:9'};

const BGM_VOLUME = 0.15; // light background music
const BGM_FADE = 30; // frames

// bgm.mp3 (first 16s of the song) loops until the whole video ends
const Bgm: React.FC = () => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  // fade is computed from the outer frame so it is not repeated on every loop
  const fade = interpolate(
    frame,
    [0, BGM_FADE, durationInFrames - BGM_FADE, durationInFrames],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  return <Audio src={bgm} loop volume={BGM_VOLUME * fade} />;
};

const Full: React.FC<MetaProps> = ({title, chapter}) => (
  <>
    <Bgm />
    <Series>
    {scenes.map((s) => (
      <Series.Sequence key={s.id} durationInFrames={sceneFrames(s)}>
        <SceneView sceneId={s.id} title={title} chapter={chapter} />
      </Series.Sequence>
    ))}
    </Series>
  </>
);

export const Root: React.FC = () => (
  <>
    <Composition
      id="Full"
      component={Full}
      durationInFrames={fullFrames}
      fps={FPS}
      width={1280}
      height={720}
      defaultProps={defaults}
      calculateMetadata={({props}) => dims(props.ratio)}
    />
    {scenes.map((s) => (
      <Composition
        key={s.id}
        id={s.id}
        component={SceneComp}
        durationInFrames={sceneFrames(s)}
        fps={FPS}
        width={1280}
        height={720}
        defaultProps={{sceneId: s.id, ...defaults}}
        calculateMetadata={({props}) => dims(props.ratio)}
      />
    ))}
  </>
);
