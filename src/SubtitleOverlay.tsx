import React, { useMemo } from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';

export type SubtitleWord = {
  word: string;
  start: number;
  end: number;
};

type WordGroup = {
  words: SubtitleWord[];
  start: number;
  end: number;
};

function groupWords(words: SubtitleWord[]): WordGroup[] {
  const groups: WordGroup[] = [];
  let current: SubtitleWord[] = [];
  let charCount = 0;

  for (let i = 0; i < words.length; i++) {
    const item = words[i];
    const nextLen = charCount + (current.length > 0 ? 1 : 0) + item.word.length;

    if (current.length > 0 && (current.length >= 4 || nextLen > 24)) {
      groups.push({
        words: current,
        start: current[0].start,
        end: current[current.length - 1].end,
      });
      current = [];
      charCount = 0;
    }

    current.push(item);
    charCount += (current.length > 1 ? 1 : 0) + item.word.length;

    if (/[.?!,]$/.test(item.word) || current.length >= 4) {
      groups.push({
        words: current,
        start: current[0].start,
        end: current[current.length - 1].end,
      });
      current = [];
      charCount = 0;
    }
  }

  if (current.length > 0) {
    groups.push({
      words: current,
      start: current[0].start,
      end: current[current.length - 1].end,
    });
  }

  return groups;
}

export const SubtitleOverlay: React.FC<{
  words: SubtitleWord[];
  accentColor: string;
}> = ({ words, accentColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;

  const groups = useMemo(() => groupWords(words), [words]);

  const activeGroup = groups.find(
    (g) => currentTime >= g.start - 0.05 && currentTime <= g.end + 0.15
  );

  if (!activeGroup) {
    return null;
  }

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 240,
        left: 72,
        right: 72,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 8,
      }}
    >
      <div
        style={{
          backgroundColor: 'rgba(15, 23, 42, 0.78)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          borderRadius: 28,
          padding: '20px 32px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '10px 14px',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.35)',
        }}
      >
        {activeGroup.words.map((w, idx) => {
          const isActive =
            currentTime >= w.start && currentTime <= w.end + 0.08;
          const wordStartFrame = Math.floor(w.start * fps);
          const pop = isActive
            ? spring({
                frame: Math.max(0, frame - wordStartFrame),
                fps,
                config: { damping: 14, stiffness: 220 },
              })
            : 0;
          const scale = 1 + pop * 0.08;

          return (
            <span
              key={`${w.start}-${idx}`}
              style={{
                fontSize: 44,
                fontWeight: 800,
                lineHeight: 1.25,
                textAlign: 'center',
                color: isActive ? '#0f172a' : '#f8fafc',
                backgroundColor: isActive ? accentColor : 'transparent',
                padding: isActive ? '4px 14px' : '4px 4px',
                borderRadius: 14,
                transform: `scale(${scale})`,
                display: 'inline-block',
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};
