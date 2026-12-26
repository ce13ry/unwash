import { useEffect, useRef, useState } from 'react';
import { v7 } from 'uuid';
import { AccountRequestError, requestAccountProcedure } from './api';
import { Button } from './design/primitives';

const sections = ['warmup', 'learn', 'review', 'read'] as const;
type Section = (typeof sections)[number];
const sectionNames = {
  warmup: 'Warmup',
  learn: 'Learn',
  review: 'Review',
  read: 'Read',
};
type Checkpoint = { section: Section; revision: string | null };
type Move =
  | { action: 'complete_warmup' }
  | { action: 'back'; section: Section; confirmed: true };

export type LessonSessionData = {
  action: 'lesson';
  lesson: Checkpoint & { id: string; localDate: string; completed: boolean };
  items: { characterId: string; position: number }[];
};

export function LessonSession({
  initial,
  getToken,
  onExit,
}: {
  initial: LessonSessionData;
  getToken: () => Promise<string | null>;
  onExit: () => void;
}) {
  const { lesson, items } = initial;
  const [checkpoint, setCheckpoint] = useState<Checkpoint>(lesson);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState('');
  const [issue, setIssue] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const current = sections.indexOf(checkpoint.section);

  useEffect(() => {
    heading.current?.focus();
  }, [checkpoint.section]);

  async function move(input: Move) {
    if (inFlight.current) return;
    inFlight.current = true;
    const key = JSON.stringify([checkpoint.revision, input]);
    const operationId =
      pending.current?.key === key ? pending.current.id : v7();
    pending.current = { key, id: operationId };
    setWorking(true);
    setNotice('');
    setIssue('');
    try {
      const next = await requestAccountProcedure<Checkpoint>(
        getToken,
        'moveCheckpoint',
        {
          ...input,
          operationId,
          lessonId: lesson.id,
          revision: checkpoint.revision,
        },
      );
      pending.current = null;
      setCheckpoint(next);
    } catch (error) {
      if (
        error instanceof AccountRequestError &&
        (error.status === 409 || error.appCode === 'OPERATION_ID_EXPIRED')
      ) {
        pending.current = null;
        try {
          const session = await requestAccountProcedure<LessonSessionData>(
            getToken,
            'getSession',
            { lessonId: lesson.id },
          );
          if (session.lesson.completed) onExit();
          else {
            setCheckpoint(session.lesson);
            setNotice(
              'Lesson progress was refreshed. You can continue from this section.',
            );
          }
        } catch {
          setIssue('Lesson progress could not load. Try again.');
        }
      } else {
        setIssue('Lesson progress could not be saved. Try again.');
      }
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  }

  return (
    <div className="lesson-session">
      <h2>Today’s Lesson</h2>
      <p>
        {items.length} new characters assigned for{' '}
        <time dateTime={lesson.localDate}>{lesson.localDate}</time>.
      </p>
      <nav aria-label="Lesson sections">
        <ol className="lesson-sections">
          {sections.map((section, index) => (
            <li
              key={section}
              aria-current={index === current ? 'step' : undefined}
            >
              {index < current ? (
                <Button
                  variant="secondary"
                  disabled={working}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Go back to ' +
                          sectionNames[section] +
                          '? You will restart that section and lose progress beyond it.',
                      )
                    ) {
                      void move({ action: 'back', section, confirmed: true });
                    }
                  }}
                >
                  {sectionNames[section]}
                </Button>
              ) : (
                sectionNames[section]
              )}
            </li>
          ))}
        </ol>
      </nav>
      <h3 ref={heading} tabIndex={-1}>
        {sectionNames[checkpoint.section]}
      </h3>
      {checkpoint.section === 'warmup' ? (
        <>
          <p>No characters to review yet.</p>
          <Button
            disabled={working}
            onClick={() => void move({ action: 'complete_warmup' })}
          >
            Continue to Learn
          </Button>
        </>
      ) : (
        <p>Activities for this section are coming later.</p>
      )}
      {issue && <p role="alert">{issue}</p>}
      {notice && <p role="status">{notice}</p>}
      <Button
        disabled={working}
        variant="secondary"
        onClick={() => {
          if (
            window.confirm(
              'Exit this lesson? You will restart ' +
                sectionNames[checkpoint.section] +
                ' when you return. Earlier sections are saved.',
            )
          )
            onExit();
        }}
      >
        Back to Home
      </Button>
    </div>
  );
}
