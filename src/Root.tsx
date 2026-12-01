import React from 'react';
import { CalculateMetadataFunction, Composition, staticFile } from 'remotion';
import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { ReelsTemplate, ReelsTemplateProps } from './ReelsTemplate';
import defaultContent from '../content.json';

const FPS = 30;
const DEFAULT_DURATION_FRAMES = 450;

const calculateMetadata: CalculateMetadataFunction<ReelsTemplateProps> = async ({
  props,
}) => {
  try {
    const durationSec = await getAudioDurationInSeconds(
      staticFile('voiceover.mp3')
    );
    return {
      durationInFrames: Math.ceil((durationSec + 0.6) * FPS),
      props: {
        ...props,
        hasVoiceover: true,
      },
    };
  } catch {
    return {
      durationInFrames: DEFAULT_DURATION_FRAMES,
      props: {
        ...props,
        hasVoiceover: false,
      },
    };
  }
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ReelsTemplate"
      component={ReelsTemplate}
      durationInFrames={DEFAULT_DURATION_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
      calculateMetadata={calculateMetadata}
      defaultProps={defaultContent as ReelsTemplateProps}
    />
  );
};
