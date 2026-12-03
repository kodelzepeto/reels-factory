import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

import { SubtitleOverlay, SubtitleWord } from './SubtitleOverlay';

export type ReelsTemplateProps = {
  badge: string;
  hookTitle: string;
  hookSubtitle: string;
  points: string[];
  ctaTitle: string;
  ctaHandle: string;
  accentColor: string;
  hasVoiceover?: boolean;
  voiceoverScript?: string;
  subtitles?: SubtitleWord[];
  bgmFile?: string;
  bgmVolume?: number;
  enableSubtitles?: boolean;
  enableSfx?: boolean;
  hasBgm?: boolean;
  hasSfx?: boolean;
  logoPath?: string;
  showLogoWatermark?: boolean;
};

const DEFAULT_LOGO_PATH = 'assets/core-dev-group-logo.jpg';

const BrandLogo: React.FC<{
  logoPath: string;
  accentColor: string;
  size?: number;
}> = ({ logoPath, accentColor, size = 104 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const scale = interpolate(progress, [0, 1], [0.85, 1]);

  return (
    <div
      style={{
        opacity: progress,
        transform: `scale(${scale})`,
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.24),
        overflow: 'hidden',
        border: `2px solid ${accentColor}66`,
        backgroundColor: '#0f172a',
        boxShadow: `0 14px 36px rgba(0, 0, 0, 0.45), 0 0 24px ${accentColor}22`,
        flexShrink: 0,
      }}
    >
      <Img
        src={staticFile(logoPath)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
        }}
      />
    </div>
  );
};

const HookSequence: React.FC<{
  badge: string;
  hookTitle: string;
  hookSubtitle: string;
  accentColor: string;
  logoPath?: string;
}> = ({ badge, hookTitle, hookSubtitle, accentColor, logoPath }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const badgeScale = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const titleProgress = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: 16, stiffness: 110 },
  });
  const subtitleProgress = spring({
    frame: Math.max(0, frame - 18),
    fps,
    config: { damping: 18, stiffness: 100 },
  });

  const titleTranslateY = interpolate(titleProgress, [0, 1], [40, 0]);
  const subtitleTranslateY = interpolate(subtitleProgress, [0, 1], [30, 0]);

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'center',
        alignItems: 'flex-start',
        padding: '160px 84px 430px 84px',
      }}
    >
      {logoPath ? (
        <div style={{ marginBottom: 28 }}>
          <BrandLogo logoPath={logoPath} accentColor={accentColor} size={96} />
        </div>
      ) : null}

      <div
        style={{
          transform: `scale(${badgeScale})`,
          backgroundColor: `${accentColor}22`,
          border: `2px solid ${accentColor}`,
          color: accentColor,
          padding: '12px 28px',
          borderRadius: 999,
          fontSize: 28,
          fontWeight: 700,
          letterSpacing: 3,
          marginBottom: 36,
        }}
      >
        {badge}
      </div>

      <h1
        style={{
          opacity: titleProgress,
          transform: `translateY(${titleTranslateY}px)`,
          color: '#f8fafc',
          fontSize: 84,
          fontWeight: 800,
          lineHeight: 1.12,
          margin: 0,
          marginBottom: 32,
        }}
      >
        {hookTitle}
      </h1>

      <p
        style={{
          opacity: subtitleProgress,
          transform: `translateY(${subtitleTranslateY}px)`,
          color: '#cbd5e1',
          fontSize: 42,
          fontWeight: 500,
          lineHeight: 1.4,
          margin: 0,
        }}
      >
        {hookSubtitle}
      </p>
    </AbsoluteFill>
  );
};

const PointsSequence: React.FC<{
  points: string[];
  accentColor: string;
}> = ({ points, accentColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'center',
        padding: '160px 84px 430px 84px',
        gap: 36,
      }}
    >
      {points.slice(0, 3).map((point, index) => {
        const delay = index * 18;
        const progress = spring({
          frame: Math.max(0, frame - delay),
          fps,
          config: { damping: 15, stiffness: 110 },
        });
        const translateX = interpolate(progress, [0, 1], [60, 0]);

        return (
          <div
            key={index}
            style={{
              opacity: progress,
              transform: `translateX(${translateX}px)`,
              display: 'flex',
              alignItems: 'center',
              gap: 28,
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: 28,
              padding: '36px 40px',
            }}
          >
            <div
              style={{
                minWidth: 72,
                height: 72,
                borderRadius: 20,
                backgroundColor: accentColor,
                color: '#0f172a',
                fontSize: 36,
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {index + 1}
            </div>
            <div
              style={{
                color: '#f1f5f9',
                fontSize: 38,
                fontWeight: 600,
                lineHeight: 1.35,
              }}
            >
              {point}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const CtaSequence: React.FC<{
  ctaTitle: string;
  ctaHandle: string;
  accentColor: string;
  logoPath?: string;
}> = ({ ctaTitle, ctaHandle, accentColor, logoPath }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleProgress = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 115 },
  });
  const pillScale = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 12, stiffness: 130 },
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'center',
        alignItems: 'center',
        textAlign: 'center',
        padding: '160px 84px 430px 84px',
      }}
    >
      {logoPath ? (
        <div style={{ marginBottom: 36 }}>
          <BrandLogo logoPath={logoPath} accentColor={accentColor} size={120} />
        </div>
      ) : null}

      <h2
        style={{
          opacity: titleProgress,
          transform: `translateY(${interpolate(titleProgress, [0, 1], [30, 0])}px)`,
          color: '#f8fafc',
          fontSize: 68,
          fontWeight: 800,
          lineHeight: 1.2,
          margin: 0,
          marginBottom: 48,
        }}
      >
        {ctaTitle}
      </h2>

      <div
        style={{
          transform: `scale(${pillScale})`,
          backgroundColor: accentColor,
          color: '#0f172a',
          padding: '24px 56px',
          borderRadius: 999,
          fontSize: 42,
          fontWeight: 800,
          boxShadow: `0 20px 50px ${accentColor}55`,
        }}
      >
        {ctaHandle}
      </div>
    </AbsoluteFill>
  );
};

export const ReelsTemplate: React.FC<ReelsTemplateProps> = ({
  badge,
  hookTitle,
  hookSubtitle,
  points,
  ctaTitle,
  ctaHandle,
  accentColor,
  hasVoiceover = false,
  subtitles = [],
  bgmFile = 'audio/bgm-default.wav',
  bgmVolume = 0.11,
  enableSubtitles = true,
  enableSfx = true,
  hasBgm = false,
  hasSfx = false,
  logoPath = DEFAULT_LOGO_PATH,
  showLogoWatermark = true,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();

  const hookDuration = Math.round(durationInFrames * 0.25);
  const pointsDuration = Math.round(durationInFrames * 0.55);
  const ctaDuration = Math.max(1, durationInFrames - hookDuration - pointsDuration);
  const pointsStart = hookDuration;
  const ctaStart = hookDuration + pointsDuration;

  const progressWidth = interpolate(
    frame,
    [0, durationInFrames - 1],
    [0, 100],
    { extrapolateRight: 'clamp' }
  );

  const fadeInFrames = Math.max(1, Math.round(0.5 * fps));
  const fadeOutFrames = Math.max(1, Math.round(1.5 * fps));
  const fadeOutStart = Math.max(fadeInFrames, durationInFrames - fadeOutFrames);

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(160deg, #0f172a 0%, #1e293b 100%)',
        fontFamily:
          'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {hasVoiceover ? (
        <Audio src={staticFile('voiceover.mp3')} volume={1} />
      ) : null}

      {hasBgm ? (
        <Audio
          src={staticFile(bgmFile)}
          loop
          volume={(f) => {
            const fadeIn = interpolate(f, [0, fadeInFrames], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const fadeOut = interpolate(
              f,
              [fadeOutStart, durationInFrames - 1],
              [1, 0],
              {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              }
            );
            return bgmVolume * fadeIn * fadeOut;
          }}
        />
      ) : null}

      {enableSfx && hasSfx ? (
        <>
          <Sequence from={pointsStart} durationInFrames={15}>
            <Audio src={staticFile('audio/whoosh.wav')} volume={0.18} />
          </Sequence>
          <Sequence from={ctaStart} durationInFrames={15}>
            <Audio src={staticFile('audio/whoosh.wav')} volume={0.18} />
          </Sequence>
        </>
      ) : null}

      {/* Top Progress Bar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 10,
          backgroundColor: 'rgba(255, 255, 255, 0.12)',
          zIndex: 10,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${progressWidth}%`,
            backgroundColor: accentColor,
          }}
        />
      </div>

      {showLogoWatermark && logoPath ? (
        <div
          style={{
            position: 'absolute',
            top: 42,
            right: 54,
            zIndex: 15,
            opacity: 0.45,
            width: 56,
            height: 56,
            borderRadius: 14,
            overflow: 'hidden',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            backgroundColor: '#0f172a',
          }}
        >
          <Img
            src={staticFile(logoPath)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>
      ) : null}

      <Sequence from={0} durationInFrames={hookDuration}>
        <HookSequence
          badge={badge}
          hookTitle={hookTitle}
          hookSubtitle={hookSubtitle}
          accentColor={accentColor}
          logoPath={logoPath}
        />
      </Sequence>

      <Sequence from={pointsStart} durationInFrames={pointsDuration}>
        <PointsSequence points={points} accentColor={accentColor} />
      </Sequence>

      <Sequence from={ctaStart} durationInFrames={ctaDuration}>
        <CtaSequence
          ctaTitle={ctaTitle}
          ctaHandle={ctaHandle}
          accentColor={accentColor}
          logoPath={logoPath}
        />
      </Sequence>

      {enableSubtitles && subtitles.length > 0 ? (
        <SubtitleOverlay words={subtitles} accentColor={accentColor} />
      ) : null}
    </AbsoluteFill>
  );
};
