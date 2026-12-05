import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Loop,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { SubtitleOverlay, SubtitleWord } from './SubtitleOverlay';

export type WebDemoEntry = {
  key: string;
  title: string;
  url: string;
  ok?: boolean;
  image?: string;
  video?: string;
};

export type HybridVtuberScene = {
  weight: number;
  siteKey: string;
  badge: string;
  title: string;
  subtitle?: string;
  url?: string;
  expression?: string;
};

export type HybridVtuberTemplateProps = {
  composition?: string;
  voiceId?: string;
  voiceSettings?: Record<string, unknown>;
  voiceoverScript?: string;
  bgmFile?: string;
  bgmVolume?: number;
  enableSubtitles?: boolean;
  enableSfx?: boolean;
  accentColor?: string;
  secondaryColor?: string;
  logoPath?: string;
  scenes: HybridVtuberScene[];
  hasVoiceover?: boolean;
  subtitles?: SubtitleWord[];
  hasBgm?: boolean;
  hasSfx?: boolean;
  hasVtuberPip?: boolean;
  webDemos?: Record<string, WebDemoEntry>;
};

const DEFAULT_LOGO_PATH = 'assets/core-dev-group-logo.jpg';
const mono = '"SFMono-Regular", Consolas, "Liberation Mono", monospace';
const sans = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

function BrowserDemoCard({
  scene,
  demo,
  accent,
  secondaryColor,
  sceneDuration,
}: {
  scene: HybridVtuberScene;
  demo?: WebDemoEntry;
  accent: string;
  secondaryColor: string;
  sceneDuration: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120, mass: 0.9 } });
  const slideY = interpolate(enter, [0, 1], [36, 0]);
  const scale = interpolate(enter, [0, 1], [0.95, 1]);
  const opacity = interpolate(frame, [0, 8, Math.max(9, sceneDuration - 8), sceneDuration], [0, 1, 1, 0.25], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const panY = interpolate(frame, [0, Math.max(1, sceneDuration)], [0, -45], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const displayUrl = scene.url || demo?.url || 'https://core-dev-group.my.id';
  const hasVideo = Boolean(demo?.video);
  const hasImage = Boolean(demo?.image);

  return (
    <AbsoluteFill
      style={{
        padding: '108px 44px 0 44px',
        opacity,
        transform: `translateY(${slideY}px) scale(${scale})`,
      }}
    >
      {/* Kinetic Header */}
      <div style={{ marginBottom: 20 }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 18px',
            borderRadius: 999,
            background: `${accent}22`,
            border: `1.5px solid ${accent}88`,
            color: accent,
            fontFamily: mono,
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: 2,
            textTransform: 'uppercase',
            marginBottom: 12,
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: accent,
              boxShadow: `0 0 12px ${accent}`,
            }}
          />
          {scene.badge}
        </div>
        <div
          style={{
            fontFamily: sans,
            fontSize: 48,
            fontWeight: 900,
            lineHeight: 1.12,
            color: '#f8fafc',
            letterSpacing: -0.5,
            textShadow: '0 4px 18px rgba(0,0,0,0.6)',
          }}
        >
          {scene.title}
        </div>
        {scene.subtitle ? (
          <div
            style={{
              marginTop: 8,
              fontFamily: sans,
              fontSize: 26,
              fontWeight: 500,
              color: '#cbd5e1',
            }}
          >
            {scene.subtitle}
          </div>
        ) : null}
      </div>

      {/* Browser Mockup Frame */}
      <div
        style={{
          width: 992,
          height: 980,
          borderRadius: 28,
          overflow: 'hidden',
          background: '#0b1220',
          border: `1.5px solid ${secondaryColor}55`,
          boxShadow: `0 24px 60px rgba(2, 6, 23, 0.75), 0 0 36px ${accent}22`,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Browser Chrome Bar */}
        <div
          style={{
            height: 54,
            padding: '0 20px',
            background: 'rgba(15, 23, 42, 0.96)',
            borderBottom: '1px solid rgba(148, 163, 184, 0.18)',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#ef4444' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#f59e0b' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#22c55e' }} />
          </div>
          <div
            style={{
              flex: 1,
              padding: '6px 14px',
              borderRadius: 10,
              background: 'rgba(2, 6, 23, 0.7)',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              color: '#94a3b8',
              fontFamily: mono,
              fontSize: 18,
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
            }}
          >
            {displayUrl}
          </div>
        </div>

        {/* Live Web Recording or Screenshot */}
        <div style={{ position: 'relative', flex: 1, overflow: 'hidden', background: '#0b1120' }}>
          {hasVideo && demo?.video ? (
            <Loop durationInFrames={90}>
              <OffthreadVideo
                src={staticFile(demo.video)}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', backgroundColor: '#0b1120' }}
              />
            </Loop>
          ) : hasImage && demo?.image ? (
            <Img
              src={staticFile(demo.image)}
              style={{
                width: '100%',
                height: '108%',
                objectFit: 'cover',
                transform: `translateY(${panY}px)`,
              }}
            />
          ) : (
            <AbsoluteFill
              style={{
                justifyContent: 'center',
                alignItems: 'center',
                background: 'radial-gradient(circle, #1e293b 0%, #090d16 100%)',
                fontFamily: sans,
                fontSize: 40,
                fontWeight: 800,
                color: '#e2e8f0',
              }}
            >
              {scene.badge}
            </AbsoluteFill>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
}

export const HybridVtuberTemplate: React.FC<HybridVtuberTemplateProps> = ({
  bgmFile = 'audio/bgm-default.wav',
  bgmVolume = 0.08,
  enableSubtitles = true,
  enableSfx = true,
  accentColor = '#38bdf8',
  secondaryColor = '#6366f1',
  logoPath = DEFAULT_LOGO_PATH,
  scenes = [],
  hasVoiceover = false,
  subtitles = [],
  hasBgm = false,
  hasSfx = false,
  hasVtuberPip = false,
  webDemos = {},
}) => {
  const { durationInFrames } = useVideoConfig();
  const safeScenes = scenes.length > 0
    ? scenes
    : [{ weight: 1, siteKey: 'coredev', badge: 'CORE DEV GROUP', title: 'Studio Software & Automasi Digital' }];

  const totalWeight = safeScenes.reduce((acc, s) => acc + (s.weight > 0 ? s.weight : 1), 0);
  let cursor = 0;
  const allocated = safeScenes.map((scene, index) => {
    const isLast = index === safeScenes.length - 1;
    const w = scene.weight > 0 ? scene.weight : 1;
    const dur = isLast
      ? Math.max(1, durationInFrames - cursor)
      : Math.max(1, Math.round((w / totalWeight) * durationInFrames));
    const from = cursor;
    cursor += dur;
    return { scene, from, durationInFrames: dur, index };
  });

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 20% 15%, #172554 0%, #0f172a 48%, #050811 100%)',
        color: '#f8fafc',
      }}
    >
      {/* Subtle Cyber Grid Overlay */}
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(56, 189, 248, 0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.04) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          pointerEvents: 'none',
        }}
      />

      {/* Audio Layers */}
      {hasVoiceover ? <Audio src={staticFile('voiceover.mp3')} /> : null}
      {hasBgm ? <Audio src={staticFile(bgmFile)} volume={bgmVolume} loop /> : null}

      {/* Main Web Showcase Scenes */}
      {allocated.map(({ scene, from, durationInFrames: dur, index }) => (
        <Sequence key={`${scene.siteKey}-${index}`} from={from} durationInFrames={dur}>
          {hasSfx && enableSfx && index > 0 ? <Audio src={staticFile('audio/whoosh.wav')} volume={0.22} /> : null}
          <BrowserDemoCard
            scene={scene}
            demo={webDemos[scene.siteKey]}
            accent={accentColor}
            secondaryColor={secondaryColor}
            sceneDuration={dur}
          />
        </Sequence>
      ))}

      {/* Top-Right Brand Watermark */}
      <div
        style={{
          position: 'absolute',
          top: 44,
          right: 44,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '8px 14px',
          borderRadius: 999,
          background: 'rgba(15, 23, 42, 0.78)',
          border: '1px solid rgba(148, 163, 184, 0.25)',
        }}
      >
        <Img
          src={staticFile(logoPath)}
          style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }}
        />
        <span style={{ fontFamily: mono, fontSize: 18, fontWeight: 700, color: '#e2e8f0' }}>
          @coredev.group
        </span>
      </div>

      {/* 3D VTuber Presenter Transparent Overlay (Grounded Bottom-Right, No Box/Frame) */}
      {hasVtuberPip ? (
        <div
          style={{
            position: 'absolute',
            right: -12,
            bottom: 0,
            width: 520,
            height: 618,
            pointerEvents: 'none',
            filter: 'drop-shadow(0 12px 24px rgba(0, 0, 0, 0.55))',
            zIndex: 10,
          }}
        >
          <OffthreadVideo
            src={staticFile('generated/vtuber-pip.webm')}
            muted
            transparent
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        </div>
      ) : null}

      {/* Word-Synced Indonesian Subtitles */}
      {enableSubtitles && subtitles.length > 0 ? (
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: hasVtuberPip ? 340 : 0,
            pointerEvents: 'none',
            zIndex: 20,
          }}
        >
          <SubtitleOverlay words={subtitles} accentColor={accentColor} />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
