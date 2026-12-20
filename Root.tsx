import React from 'react';
import {Composition, Series} from 'remotion';
import {FPS, H, W, fullFrames, sceneFrames, scenes} from './data';
import {SceneComp, SceneView} from './Scene';

const Full: React.FC = () => (
  <Series>
    {scenes.map((s) => (
      <Series.Sequence key={s.id} durationInFrames={sceneFrames(s)}>
        <SceneView sceneId={s.id} />
      </Series.Sequence>
    ))}
  </Series>
);

export const Root: React.FC = () => (
  <>
    <Composition
      id="Full"
      component={Full}
      durationInFrames={fullFrames}
      fps={FPS}
      width={W}
      height={H}
    />
    {scenes.map((s) => (
      <Composition
        key={s.id}
        id={s.id}
        component={SceneComp}
        durationInFrames={sceneFrames(s)}
        fps={FPS}
        width={W}
        height={H}
        defaultProps={{sceneId: s.id}}
      />
    ))}
  </>
);
