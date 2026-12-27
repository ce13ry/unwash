import { useEffect, useRef, useState, type Ref } from 'react';
import { Button } from './design/primitives';

export type EarnedMilestone = {
  id: string;
  goal: string;
  action: string;
  challenge?: {
    text: string;
    language: string;
    prompt: string;
    answer: string;
    sample: boolean;
  } | null;
};

export function MilestoneAbility({
  milestone: { goal, action, challenge },
}: {
  milestone: EarnedMilestone;
}) {
  return (
    <div className="milestone-ability">
      <h3>{goal}</h3>
      <p>{action}</p>
      {challenge && (
        <>
          {challenge.sample && (
            <p>
              <small>Sample · local preview</small>
            </p>
          )}
          <p className="design-han milestone-passage" lang={challenge.language}>
            {challenge.text}
          </p>
          <p>{challenge.prompt}</p>
          <details>
            <summary>Check your answer</summary>
            <p>{challenge.answer}</p>
          </details>
        </>
      )}
    </div>
  );
}

export function MilestoneAchievement({
  achievements,
  heading,
  onExit,
}: {
  achievements: EarnedMilestone[];
  heading: Ref<HTMLHeadingElement>;
  onExit: () => void;
}) {
  const [sound, setSound] = useState<'ready' | 'played' | 'unavailable'>(
    'ready',
  );
  const player = useRef<AudioContext | null>(null);
  useEffect(
    () => () => {
      const audio = player.current;
      player.current = null;
      if (audio) void audio.close();
    },
    [],
  );

  async function playSound() {
    if (player.current || sound !== 'ready') return;
    try {
      const audio = new AudioContext();
      player.current = audio;
      await audio.resume();
      if (player.current !== audio) return;
      const oscillator = audio.createOscillator();
      const volume = audio.createGain();
      const start = audio.currentTime;
      oscillator.frequency.value = 640;
      volume.gain.setValueAtTime(0.001, start);
      volume.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      oscillator.connect(volume).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.18);
      setSound('played');
    } catch {
      if (player.current) void player.current.close();
      player.current = null;
      setSound('unavailable');
    }
  }

  return (
    <div className="lesson-session lesson-session--study milestone-achievement">
      <h2 ref={heading} tabIndex={-1}>
        Milestone reached
      </h2>
      {achievements.map((milestone) => (
        <MilestoneAbility key={milestone.id} milestone={milestone} />
      ))}
      {sound !== 'unavailable' && (
        <Button
          variant="secondary"
          disabled={sound === 'played'}
          onClick={() => void playSound()}
        >
          Play celebration sound
        </Button>
      )}
      {sound === 'unavailable' && (
        <p role="status">Celebration sound is unavailable.</p>
      )}
      <Button onClick={onExit}>Return Home</Button>
    </div>
  );
}
