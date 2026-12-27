import { useEffect, useState } from 'react';
import type { Track } from './api';
import { Button } from './design/primitives';
import { readingGroups, type ReadingSentence } from './reading-spans';

export function ContextReading({
  sentences,
  track,
  busy,
  onDirty,
  onFinish,
}: {
  sentences: ReadingSentence[];
  track: Track;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onFinish: (unknown: string[]) => void;
}) {
  const [unknown, setUnknown] = useState<string[]>([]);
  const dirty = unknown.length > 0;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  return (
    <div className="context-reading bottom-action">
      {sentences.length ? (
        <>
          {sentences.every(({ recognition }) => recognition) && (
            <p>Read the practice words and characters.</p>
          )}
          <p>Select any unknown characters.</p>
          <ol className="context-sentences">
            {sentences.map((sentence) => (
              <li
                key={sentence.id}
                lang={
                  track === 'mandarin-traditional' ? 'zh-Hant-TW' : 'zh-Hans'
                }
              >
                {readingGroups(sentence).map((group) => (
                  <span
                    key={group[0]!.start}
                    className={
                      group.length > 1 ? 'context-character-group' : undefined
                    }
                  >
                    {group.map(({ start, text, span }) =>
                      span ? (
                        <button
                          key={start}
                          type="button"
                          className="context-character"
                          aria-pressed={unknown.includes(span.characterId)}
                          disabled={busy}
                          onClick={() =>
                            setUnknown((ids) =>
                              ids.includes(span.characterId)
                                ? ids.filter((id) => id !== span.characterId)
                                : [...ids, span.characterId],
                            )
                          }
                        >
                          {text}
                        </button>
                      ) : (
                        <span key={start}>{text}</span>
                      ),
                    )}
                  </span>
                ))}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p>No reviewed sentences are available for this bundle.</p>
      )}
      <Button disabled={busy} onClick={() => onFinish([...unknown].sort())}>
        Finish
      </Button>
    </div>
  );
}
