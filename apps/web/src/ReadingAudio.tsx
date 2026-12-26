import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AudioControl } from './design/primitives';

export function ReadingAudio({
  audioKey,
  reading,
}: {
  audioKey: string | null;
  reading: ReactNode;
}) {
  const [status, setStatus] = useState<
    'ready' | 'loading' | 'playing' | 'unavailable'
  >('ready');
  const player = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      player.current?.pause();
      player.current = null;
    },
    [],
  );

  function play() {
    if (!audioKey || player.current) return;
    const audio = new Audio('https://unwash-audio.ubcguessr.com/' + audioKey);
    player.current = audio;
    setStatus('loading');
    function finish(next: 'ready' | 'unavailable') {
      if (player.current !== audio) return;
      player.current = null;
      setStatus(next);
    }
    audio.addEventListener('ended', () => finish('ready'), { once: true });
    audio.addEventListener('error', () => finish('unavailable'), {
      once: true,
    });
    void audio.play().then(
      () => {
        if (player.current === audio) setStatus('playing');
      },
      () => finish('unavailable'),
    );
  }

  return (
    <AudioControl
      status={audioKey ? status : 'unavailable'}
      onPlay={play}
      reading={reading}
    />
  );
}
