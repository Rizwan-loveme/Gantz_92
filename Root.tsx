import React from 'react';
import {Composition, Series} from 'remotion';
import {FPS, fullFrames, sceneFrames, scenes} from './data';
import {MetaProps, SceneComp, SceneView} from './Scene';

const dims = (ratio: MetaProps['ratio']) =>
  ratio === '9:16' ? {width: 720, height: 1280} : {width: 1280, height: 720};

const defaults: MetaProps = {title: 'Gantz', chapter: '', ratio: '16:9'};

const Full: React.FC<MetaProps> = ({title, chapter}) => (
  <Series>
    {scenes.map((s) => (
      <Series.Sequence key={s.id} durationInFrames={sceneFrames(s)}>
        <SceneView sceneId={s.id} title={title} chapter={chapter} />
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
