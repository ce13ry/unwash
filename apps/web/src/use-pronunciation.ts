import { useEffect, useRef, useState } from 'react';

export function pronunciationUrl(audioKey: string) {
  return (
    ((import.meta.env.DEV && import.meta.env.VITE_UNWASH_PREVIEW_MEDIA) ||
      'https://unwash-audio.ubcguessr.com/') + audioKey
  );
}

export function usePronunciation(audioKey: string | null) {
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
    const audio = new Audio(pronunciationUrl(audioKey));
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

  return { status: audioKey ? status : ('unavailable' as const), play };
}
