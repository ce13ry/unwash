import type { ReactNode } from 'react';
import { AudioControl } from './design/primitives';
import { usePronunciation } from './use-pronunciation';

export function ReadingAudio({
  audioKey,
  reading,
}: {
  audioKey: string | null;
  reading: ReactNode;
}) {
  const { status, play } = usePronunciation(audioKey);
  return <AudioControl status={status} onPlay={play} reading={reading} />;
}
