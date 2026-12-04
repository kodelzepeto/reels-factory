import React from 'react';
import { CalculateMetadataFunction, Composition, staticFile } from 'remotion';
import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { ReelsTemplate, ReelsTemplateProps } from './ReelsTemplate';
import { SubtitleWord } from './SubtitleOverlay';
import defaultContent from '../content.json';
import { TechStoryTemplate, TechStoryTemplateProps } from './TechStoryTemplate';
import { HybridVtuberTemplate, HybridVtuberTemplateProps, WebDemoEntry } from './HybridVtuberTemplate';
import episodeContent from '../episodes/ep01-knight-capital.json';

const FPS = 30;
const DEFAULT_DURATION_FRAMES = 450;
const TECH_DEFAULT_DURATION_FRAMES = 1800;

async function assetExists(path: string): Promise<boolean> {
  try {
    const res = await fetch(staticFile(path), { method: 'HEAD' });
    if (res.ok) return true;
    const getRes = await fetch(staticFile(path));
    return getRes.ok;
  } catch {
    return false;
  }
}

const calculateMetadata: CalculateMetadataFunction<ReelsTemplateProps> = async ({
  props,
}) => {
  let durationInFrames = DEFAULT_DURATION_FRAMES;
  let hasVoiceover = false;
  let subtitles: SubtitleWord[] = [];

  try {
    const durationSec = await getAudioDurationInSeconds(
      staticFile('voiceover.mp3')
    );
    durationInFrames = Math.ceil((durationSec + 0.6) * FPS);
    hasVoiceover = true;
  } catch {
    durationInFrames = DEFAULT_DURATION_FRAMES;
    hasVoiceover = false;
  }

  try {
    const subRes = await fetch(staticFile('subtitles.json'));
    if (subRes.ok) {
      const parsed = await subRes.json();
      if (Array.isArray(parsed)) {
        subtitles = parsed;
      }
    }
  } catch {
    subtitles = [];
  }

  const bgmPath = props.bgmFile || 'audio/bgm-default.wav';
  const [hasBgm, hasSfx] = await Promise.all([
    assetExists(bgmPath),
    assetExists('audio/whoosh.wav'),
  ]);

  return {
    durationInFrames,
    props: {
      ...props,
      hasVoiceover,
      subtitles,
      hasBgm,
      hasSfx,
    },
  };
};

const calculateTechMetadata: CalculateMetadataFunction<TechStoryTemplateProps> = async ({ props }) => {
  let durationInFrames = TECH_DEFAULT_DURATION_FRAMES;
  let hasVoiceover = false;
  let subtitles: SubtitleWord[] = [];

  try {
    const durationSec = await getAudioDurationInSeconds(staticFile('voiceover.mp3'));
    durationInFrames = Math.ceil((durationSec + 0.8) * FPS);
    hasVoiceover = true;
  } catch {
    durationInFrames = TECH_DEFAULT_DURATION_FRAMES;
  }

  try {
    const subRes = await fetch(staticFile('subtitles.json'));
    if (subRes.ok) {
      const parsed = await subRes.json();
      if (Array.isArray(parsed)) subtitles = parsed;
    }
  } catch {
    subtitles = [];
  }

  let sceneVisuals: Record<string, string> = {};
  try {
    const visRes = await fetch(staticFile('generated/active-manifest.json'));
    if (visRes.ok) {
      const manifest = await visRes.json();
      if (manifest && typeof manifest.scenes === 'object') {
        sceneVisuals = manifest.scenes;
      }
    }
  } catch {
    sceneVisuals = {};
  }

  const bgmPath = props.bgmFile || 'audio/bgm-default.wav';
  const [hasBgm, hasSfx] = await Promise.all([
    assetExists(bgmPath),
    assetExists('audio/whoosh.wav'),
  ]);

  return {
    durationInFrames,
    props: { ...props, hasVoiceover, subtitles, hasBgm, hasSfx, sceneVisuals },
  };
};

const calculateHybridMetadata: CalculateMetadataFunction<HybridVtuberTemplateProps> = async ({ props }) => {
  let durationInFrames = 900;
  let hasVoiceover = false;
  let subtitles: SubtitleWord[] = [];

  try {
    const durationSec = await getAudioDurationInSeconds(staticFile('voiceover.mp3'));
    durationInFrames = Math.ceil((durationSec + 0.8) * FPS);
    hasVoiceover = true;
  } catch {
    durationInFrames = 900;
  }

  try {
    const subRes = await fetch(staticFile('subtitles.json'));
    if (subRes.ok) {
      const parsed = await subRes.json();
      if (Array.isArray(parsed)) subtitles = parsed;
    }
  } catch {
    subtitles = [];
  }

  let webDemos: Record<string, WebDemoEntry> = {};
  try {
    const demoRes = await fetch(staticFile('generated/web-demos/manifest.json'));
    if (demoRes.ok) {
      const parsed = await demoRes.json();
      if (parsed && typeof parsed === 'object') webDemos = parsed;
    }
  } catch {
    webDemos = {};
  }

  const bgmPath = props.bgmFile || 'audio/bgm-default.wav';
  const [hasBgm, hasSfx, hasVtuberPip] = await Promise.all([
    assetExists(bgmPath),
    assetExists('audio/whoosh.wav'),
    assetExists('generated/vtuber-pip.webm'),
  ]);

  return {
    durationInFrames,
    props: { ...props, hasVoiceover, subtitles, hasBgm, hasSfx, hasVtuberPip, webDemos },
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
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
      <Composition
        id="TechStoryTemplate"
        component={TechStoryTemplate}
        durationInFrames={TECH_DEFAULT_DURATION_FRAMES}
        fps={FPS}
        width={1080}
        height={1920}
        calculateMetadata={calculateTechMetadata}
        defaultProps={episodeContent as TechStoryTemplateProps}
      />
      <Composition
        id="HybridVtuberTemplate"
        component={HybridVtuberTemplate}
        durationInFrames={900}
        fps={FPS}
        width={1080}
        height={1920}
        calculateMetadata={calculateHybridMetadata}
        defaultProps={{
          scenes: [
            { weight: 1, siteKey: 'coredev', badge: 'CORE DEV GROUP', title: 'Studio Software & Automasi Digital' },
          ],
        } as HybridVtuberTemplateProps}
      />
    </>
  );
};
