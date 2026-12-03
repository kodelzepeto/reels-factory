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

type SceneBase = { type: string; weight: number; animePrompt?: string; visualPath?: string };
type CaseIntro = SceneBase & { badge: string; title: string; subtitle: string; stamp: string };
type FactCard = SceneBase & { label: string; title: string; bullets: string[] };
type DiagramFlow = SceneBase & { label: string; title: string; nodes: string[]; alertIndex: number; caption: string };
type TerminalLog = SceneBase & { label: string; title: string; lines: string[] };
type MetricCounter = SceneBase & { label: string; prefix: string; targetNumber: number; suffix: string; subMetric: string; caption: string };
type LessonCta = SceneBase & { label: string; question: string; ctaPill: string; handle: string };
export type StoryScene = CaseIntro | FactCard | DiagramFlow | TerminalLog | MetricCounter | LessonCta;

export type TechStoryTemplateProps = {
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
  caseTag?: string;
  scenes: StoryScene[];
  hasVoiceover?: boolean;
  subtitles?: SubtitleWord[];
  hasBgm?: boolean;
  hasSfx?: boolean;
  logoPath?: string;
  showLogoWatermark?: boolean;
  sceneVisuals?: Record<string, string>;
};

const DEFAULT_LOGO_PATH = 'assets/core-dev-group-logo.jpg';

const mono = '"SFMono-Regular", Consolas, "Liberation Mono", monospace';

function Label({ children, accent }: { children: React.ReactNode; accent: string }) {
  return (
    <div style={{ color: accent, fontFamily: mono, fontSize: 24, fontWeight: 800, letterSpacing: 3, textTransform: 'uppercase' }}>
      {children}
    </div>
  );
}

function AnimeSceneBackdrop({
  visualPath,
  accent,
  secondaryColor,
  sceneDuration,
  index,
}: {
  visualPath: string;
  accent: string;
  secondaryColor: string;
  sceneDuration: number;
  index: number;
}) {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [0, Math.max(1, sceneDuration - 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const zoom = interpolate(progress, [0, 1], index % 2 === 0 ? [1.03, 1.13] : [1.13, 1.03]);
  const panY = interpolate(progress, [0, 1], index % 2 === 0 ? [-14, 14] : [14, -14]);

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Img
        src={staticFile(visualPath)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `scale(${zoom}) translateY(${panY}px)`,
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(11,17,32,0.45) 0%, rgba(11,17,32,0.52) 45%, rgba(11,17,32,0.92) 78%, rgba(11,17,32,0.98) 100%)',
        }}
      />
      <AbsoluteFill
        style={{
          border: `3px solid ${accent}66`,
          boxShadow: `inset 0 0 54px ${accent}33, inset 0 0 24px ${secondaryColor}26`,
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
}

function SceneShell({ children, accent }: { children: React.ReactNode; accent: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({ frame, fps, config: { damping: 18, stiffness: 150 } });
  return (
    <AbsoluteFill style={{ padding: '180px 80px 440px 80px', boxSizing: 'border-box' }}>
      <div style={{
        opacity: progress,
        transform: `translateY(${interpolate(progress, [0, 1], [36, 0])}px)`,
        height: '100%',
        width: '100%',
        position: 'relative',
      }}>
        {children}
      </div>
      <div style={{ position: 'absolute', right: 80, bottom: 390, width: 180, height: 4, background: 'rgba(148,163,184,.18)' }}>
        <div style={{ width: `${progress * 100}%`, height: '100%', background: accent }} />
      </div>
    </AbsoluteFill>
  );
}

function BrandLogo({ logoPath, accent, size = 88 }: { logoPath: string; accent: string; size?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const scale = interpolate(progress, [0, 1], [0.85, 1]);
  return (
    <div style={{
      opacity: progress,
      transform: `scale(${scale})`,
      width: size,
      height: size,
      borderRadius: Math.round(size * 0.24),
      overflow: 'hidden',
      border: `2px solid ${accent}66`,
      backgroundColor: '#0b1120',
      boxShadow: `0 12px 32px rgba(0,0,0,0.45), 0 0 20px ${accent}22`,
    }}>
      <Img src={staticFile(logoPath)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    </div>
  );
}

function CaseIntroScene({ scene, accent, logoPath }: { scene: CaseIntro; accent: string; logoPath?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = spring({ frame: Math.max(0, frame - 8), fps, config: { damping: 14, stiffness: 120 } });
  return (
    <SceneShell accent={accent}>
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {logoPath ? (
          <div style={{ marginBottom: 28 }}>
            <BrandLogo logoPath={logoPath} accent={accent} size={88} />
          </div>
        ) : null}
        <div style={{ alignSelf: 'flex-start', border: `1px solid ${accent}`, color: accent, fontFamily: mono, fontSize: 24, letterSpacing: 2, padding: '14px 22px', marginBottom: 58 }}>
          {scene.badge}
        </div>
        <h1 style={{ color: '#f8fafc', fontSize: 92, lineHeight: 1.02, letterSpacing: '-0.03em', margin: 0, maxWidth: 900 }}>
          {scene.title}
        </h1>
        <p style={{ color: '#cbd5e1', fontSize: 43, lineHeight: 1.38, maxWidth: 820, margin: '36px 0 0' }}>
          {scene.subtitle}
        </p>
        <div style={{ transform: `rotate(-4deg) scale(${scale})`, alignSelf: 'flex-end', marginTop: 70, border: '3px solid #fb7185', color: '#fb7185', fontFamily: mono, fontSize: 32, fontWeight: 900, letterSpacing: 5, padding: '18px 28px' }}>
          {scene.stamp}
        </div>
      </div>
    </SceneShell>
  );
}

function FactCardScene({ scene, accent }: { scene: FactCard; accent: string }) {
  return (
    <SceneShell accent={accent}>
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <Label accent={accent}>{scene.label}</Label>
        <h2 style={{ color: '#f8fafc', fontSize: 72, lineHeight: 1.08, letterSpacing: '-0.03em', margin: '28px 0 64px' }}>{scene.title}</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {scene.bullets.map((bullet, i) => (
            <div key={bullet} style={{ display: 'flex', alignItems: 'flex-start', gap: 22, borderBottom: '1px solid rgba(148,163,184,.16)', paddingBottom: 24 }}>
              <div style={{ width: 44, height: 44, flex: '0 0 44px', borderRadius: 44, background: i === 0 ? accent : '#1e293b', border: `2px solid ${i === 0 ? accent : '#64748b'}` }} />
              <div style={{ color: i === 0 ? '#fff' : '#dbe5ef', fontSize: 38, lineHeight: 1.28, fontWeight: i === 0 ? 800 : 600 }}>{bullet}</div>
            </div>
          ))}
        </div>
      </div>
    </SceneShell>
  );
}

function DiagramFlowScene({ scene, accent }: { scene: DiagramFlow; accent: string }) {
  const frame = useCurrentFrame();
  return (
    <SceneShell accent={accent}>
      <Label accent={accent}>{scene.label}</Label>
      <h2 style={{ color: '#f8fafc', fontSize: 68, margin: '24px 0 58px', letterSpacing: '-0.03em' }}>{scene.title}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        {scene.nodes.map((node, i) => {
          const entered = interpolate(frame, [i * 12, i * 12 + 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const alert = i === scene.alertIndex;
          return (
            <React.Fragment key={node}>
              <div style={{ opacity: entered, transform: `translateX(${interpolate(entered, [0, 1], [50, 0])}px)`, border: `2px solid ${alert ? '#fb7185' : 'rgba(56,189,248,.45)'}`, background: alert ? 'rgba(244,63,94,.12)' : 'rgba(15,23,42,.72)', color: alert ? '#fecdd3' : '#e2e8f0', fontFamily: mono, fontSize: 31, fontWeight: 800, lineHeight: 1.3, padding: '28px 32px' }}>
                {node}
              </div>
              {i < scene.nodes.length - 1 ? <div style={{ width: 3, height: 28, marginLeft: 54, background: i === 1 ? '#fb7185' : '#38bdf8' }} /> : null}
            </React.Fragment>
          );
        })}
      </div>
      <div style={{ marginTop: 50, borderTop: '1px solid rgba(244,63,94,.55)', color: '#fb7185', fontFamily: mono, fontSize: 26, paddingTop: 22 }}>{scene.caption}</div>
    </SceneShell>
  );
}

function TerminalLogScene({ scene, accent }: { scene: TerminalLog; accent: string }) {
  const frame = useCurrentFrame();
  return (
    <SceneShell accent={accent}>
      <Label accent={accent}>{scene.label}</Label>
      <div style={{ marginTop: 34, background: '#080d18', border: '1px solid rgba(148,163,184,.22)', boxShadow: '0 24px 80px rgba(0,0,0,.38)', height: 820, overflow: 'hidden' }}>
        <div style={{ height: 68, borderBottom: '1px solid rgba(148,163,184,.18)', display: 'flex', alignItems: 'center', padding: '0 24px', color: '#94a3b8', fontFamily: mono, fontSize: 22 }}>
          <span style={{ color: accent, marginRight: 14 }}>●</span>{scene.title}
        </div>
        <div style={{ padding: '34px 30px', fontFamily: mono, fontSize: 29, lineHeight: 1.72 }}>
          {scene.lines.map((line, i) => {
            const visible = frame >= i * 10;
            const isError = line.startsWith('!');
            return (
              <div key={line} style={{ opacity: visible ? 1 : 0, color: isError ? '#fb7185' : line.startsWith('>') ? '#7dd3fc' : '#cbd5e1', marginBottom: 10 }}>{visible ? line : ''}</div>
            );
          })}
        </div>
      </div>
    </SceneShell>
  );
}

function MetricCounterScene({ scene, accent }: { scene: MetricCounter; accent: string }) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const value = Math.round(interpolate(frame, [0, Math.max(1, durationInFrames - 20)], [0, scene.targetNumber], { extrapolateRight: 'clamp' }));
  const progress = spring({ frame: Math.max(0, frame - 6), fps, config: { damping: 16, stiffness: 110 } });
  return (
    <SceneShell accent={accent}>
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
        <Label accent={accent}>{scene.label}</Label>
        <div style={{ marginTop: 74, color: '#f8fafc', fontSize: 176, lineHeight: 1, fontWeight: 900, letterSpacing: '-0.06em', transform: `scale(${0.92 + progress * 0.08})` }}>
          {scene.prefix}{value}{scene.suffix}
        </div>
        <div style={{ color: '#fb7185', fontSize: 44, fontWeight: 800, marginTop: 34 }}>{scene.subMetric}</div>
        <div style={{ color: '#94a3b8', fontSize: 34, marginTop: 40 }}>{scene.caption}</div>
      </div>
    </SceneShell>
  );
}

function LessonCtaScene({ scene, accent, handleColor, logoPath }: { scene: LessonCta; accent: string; handleColor: string; logoPath?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pill = spring({ frame: Math.max(0, frame - 18), fps, config: { damping: 12, stiffness: 130 } });
  return (
    <SceneShell accent={accent}>
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {logoPath ? (
          <div style={{ marginBottom: 32 }}>
            <BrandLogo logoPath={logoPath} accent={accent} size={104} />
          </div>
        ) : null}
        <Label accent={accent}>{scene.label}</Label>
        <h2 style={{ color: '#f8fafc', fontSize: 70, lineHeight: 1.12, letterSpacing: '-0.03em', margin: '42px 0 64px' }}>{scene.question}</h2>
        <div style={{ transform: `scale(${pill})`, alignSelf: 'flex-start', background: accent, color: '#0b1120', borderRadius: 999, padding: '24px 38px', fontSize: 34, fontWeight: 900 }}>{scene.ctaPill}</div>
        <div style={{ marginTop: 54, color: handleColor, fontFamily: mono, fontSize: 34, fontWeight: 800 }}>{scene.handle}</div>
      </div>
    </SceneShell>
  );
}

export const TechStoryTemplate: React.FC<TechStoryTemplateProps> = ({
  scenes,
  bgmFile = 'audio/bgm-default.wav',
  bgmVolume = 0.09,
  enableSubtitles = true,
  enableSfx = true,
  accentColor = '#f43f5e',
  secondaryColor = '#38bdf8',
  caseTag = 'CASE #001',
  hasVoiceover = false,
  subtitles = [],
  hasBgm = false,
  hasSfx = false,
  logoPath = DEFAULT_LOGO_PATH,
  showLogoWatermark = true,
  sceneVisuals = {},
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const totalWeight = Math.max(1, scenes.reduce((sum, scene) => sum + (scene.weight || 0), 0));

  let cursor = 0;
  const sceneRanges = scenes.map((scene, index) => {
    const start = cursor;
    const end = index === scenes.length - 1
      ? durationInFrames
      : Math.round((cursor + ((scene.weight || 0) / totalWeight) * durationInFrames));
    cursor = end;
    return { scene, start, duration: Math.max(1, end - start) };
  });

  const progress = interpolate(frame, [0, durationInFrames - 1], [0, 100], { extrapolateRight: 'clamp' });
  const fadeInFrames = Math.round(0.8 * fps);
  const fadeOutFrames = Math.round(2 * fps);
  const fadeOutStart = Math.max(fadeInFrames, durationInFrames - fadeOutFrames);

  return (
    <AbsoluteFill style={{
      backgroundColor: '#0b1120',
      backgroundImage: 'linear-gradient(rgba(56,189,248,.055) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,.055) 1px, transparent 1px)',
      backgroundSize: '64px 64px',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    }}>
      {hasVoiceover ? <Audio src={staticFile('voiceover.mp3')} volume={1} /> : null}
      {hasBgm ? (
        <Audio src={staticFile(bgmFile)} loop volume={(f) => {
          const fadeIn = interpolate(f, [0, fadeInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const fadeOut = interpolate(f, [fadeOutStart, durationInFrames - 1], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return bgmVolume * fadeIn * fadeOut;
        }} />
      ) : null}

      {enableSfx && hasSfx ? sceneRanges.slice(1).map(({ start }) => (
        <Sequence key={`whoosh-${start}`} from={start} durationInFrames={15}>
          <Audio src={staticFile('audio/whoosh.wav')} volume={0.13} />
        </Sequence>
      )) : null}

      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 16, zIndex: 20, background: 'rgba(148,163,184,.14)' }}>
        <div style={{ height: '100%', width: `${progress}%`, background: `linear-gradient(90deg, ${secondaryColor}, ${accentColor})` }} />
      </div>
      <div style={{ position: 'absolute', top: 46, left: 80, right: 80, zIndex: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ color: '#e2e8f0', fontFamily: mono, fontSize: 23, fontWeight: 800, letterSpacing: 2 }}>{caseTag}</div>
        {showLogoWatermark && logoPath ? (
          <div style={{ width: 64, height: 64, borderRadius: 16, overflow: 'hidden', border: `2px solid ${accentColor}55`, opacity: 0.78, backgroundColor: '#0b1120' }}>
            <Img src={staticFile(logoPath)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        ) : (
          <div style={{ width: 92, height: 92, border: `2px solid ${accentColor}`, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: accentColor, fontFamily: mono, fontSize: 20 }}>DOC</div>
        )}
      </div>

      {sceneRanges.map(({ scene, start, duration }, index) => {
        const visualPath = scene.visualPath || sceneVisuals[String(index)];
        return (
          <Sequence key={`${scene.type}-${index}`} from={start} durationInFrames={duration}>
            {visualPath ? (
              <AnimeSceneBackdrop
                visualPath={visualPath}
                accent={accentColor}
                secondaryColor={secondaryColor}
                sceneDuration={duration}
                index={index}
              />
            ) : null}
            {scene.type === 'case_intro' ? <CaseIntroScene scene={scene as CaseIntro} accent={accentColor} logoPath={logoPath} /> : null}
            {scene.type === 'fact_card' ? <FactCardScene scene={scene as FactCard} accent={accentColor} /> : null}
            {scene.type === 'diagram_flow' ? <DiagramFlowScene scene={scene as DiagramFlow} accent={accentColor} /> : null}
            {scene.type === 'terminal_log' ? <TerminalLogScene scene={scene as TerminalLog} accent={accentColor} /> : null}
            {scene.type === 'metric_counter' ? <MetricCounterScene scene={scene as MetricCounter} accent={accentColor} /> : null}
            {scene.type === 'lesson_cta' ? <LessonCtaScene scene={scene as LessonCta} accent={accentColor} handleColor={secondaryColor} logoPath={logoPath} /> : null}
          </Sequence>
        );
      })}

      {enableSubtitles && subtitles.length > 0 ? <SubtitleOverlay words={subtitles} accentColor={accentColor} /> : null}
    </AbsoluteFill>
  );
};
