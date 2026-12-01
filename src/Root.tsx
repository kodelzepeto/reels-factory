import React from 'react';
import { Composition } from 'remotion';
import { ReelsTemplate, ReelsTemplateProps } from './ReelsTemplate';
import defaultContent from '../content.json';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ReelsTemplate"
      component={ReelsTemplate}
      durationInFrames={450}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={defaultContent as ReelsTemplateProps}
    />
  );
};
