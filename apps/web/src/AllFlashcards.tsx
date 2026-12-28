import { useEffect, useRef, useState } from 'react';
import { v7 } from 'uuid';
import {
  AccountRequestError,
  requestAccountProcedure,
  type PronunciationSystem,
  type Track,
} from './api';
import { AllPractice } from './AllPractice';
import { sendBackQuestion } from './confirm-send-back';
import { Button, CharacterDisplay, Pronunciation } from './design/primitives';
import { useConfirm } from './use-confirm';
import { usePronunciation } from './use-pronunciation';

type Reading = Record<PronunciationSystem, string>;
type LibraryItem = Reading & {
  characterId: string;
  glyph: string;
  audioKey: string | null;
  compounds: (Reading & { id: string; text: string })[];
};
type LibraryPage = {
  learned: number;
  total: number;
  items: LibraryItem[];
  nextCursor: unknown;
  filters: {
    levels: { code: string; label: string }[];
    milestones: { id: string; goal: string }[];
  };
  track: Track;
  pronunciation: PronunciationSystem;
};

const typingPause = 300;

function LibraryRow({
  item,
  track,
  pronunciation,
  busy,
  onSendBack,
}: {
  item: LibraryItem;
  track: Track;
  pronunciation: PronunciationSystem;
  busy: boolean;
  onSendBack: () => void;
}) {
  const { status, play } = usePronunciation(item.audioKey);
  const script =
    track === 'mandarin-traditional' ? 'traditional' : 'simplified';
  return (
    <li>
      <Button
        variant="secondary"
        className="library-character"
        aria-disabled={status !== 'ready' || undefined}
        onClick={play}
      >
        <CharacterDisplay text={item.glyph} script={script} />
        <Pronunciation system={pronunciation} text={item[pronunciation]} />
        <span className="design-speaker" aria-hidden="true" />
      </Button>
      {status === 'unavailable' && <span>Audio unavailable</span>}
      {item.compounds.length > 0 && (
        <ul aria-label={'Words with ' + item.glyph}>
          {item.compounds.map((compound) => (
            <li key={compound.id}>
              <CharacterDisplay text={compound.text} script={script} />{' '}
              <Pronunciation
                system={pronunciation}
                text={compound[pronunciation]}
              />
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="secondary"
        disabled={busy}
        aria-label={'Send back to To-Learn: ' + item.glyph}
        onClick={onSendBack}
      >
        Send back to To-Learn
      </Button>
    </li>
  );
}

export function AllFlashcards({
  getToken,
  onExit,
}: {
  getToken: () => Promise<string | null>;
  onExit: () => void;
}) {
  const { confirm, dialog } = useConfirm();
  const [practicing, setPracticing] = useState(false);
  const [sort, setSort] = useState('recent');
  const [milestoneId, setMilestoneId] = useState('');
  const [level, setLevel] = useState('');
  const [typed, setTyped] = useState('');
  const [reading, setReading] = useState('');
  const [library, setLibrary] = useState<LibraryPage | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ role: string; text: string } | null>(
    null,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const count = useRef<HTMLParagraphElement>(null);
  const firstNew = useRef<number | null>(null);
  const operations = useRef(new Map<string, string>());
  const sentBack = useRef(false);
  const latest = useRef(0);

  const filters = {
    sort,
    ...(milestoneId ? { milestoneId } : {}),
    ...(level ? { level } : {}),
    ...(reading ? { reading } : {}),
  };
  const query = JSON.stringify(filters);

  useEffect(() => {
    if (!practicing) heading.current?.focus();
  }, [practicing]);

  useEffect(() => {
    const pause = window.setTimeout(
      () => setReading(typed.trim()),
      typingPause,
    );
    return () => window.clearTimeout(pause);
  }, [typed]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    latest.current += 1;
    requestAccountProcedure<LibraryPage>(
      getToken,
      'listCharacters',
      JSON.parse(query) as object,
      signal,
    ).then(
      (page) => {
        if (signal.aborted) return;
        setLibrary(page);
        setMessage((current) => (current?.role === 'alert' ? null : current));
      },
      () => {
        if (signal.aborted) return;
        // Rows from the previous filter would be misleading under the new one.
        setLibrary(null);
        setMessage({ role: 'alert', text: 'The library could not load.' });
      },
    );
    return () => controller.abort();
  }, [getToken, query, revision]);

  useEffect(() => {
    if (firstNew.current === null) return;
    list.current?.children[firstNew.current]?.querySelector('button')?.focus();
    firstNew.current = null;
  }, [library]);

  async function loadMore(current: LibraryPage) {
    const request = latest.current;
    setBusy(true);
    setMessage(null);
    try {
      const page = await requestAccountProcedure<LibraryPage>(
        getToken,
        'listCharacters',
        { ...filters, cursor: current.nextCursor },
      );
      // Changing a filter while this page loads starts a different list.
      if (latest.current !== request) return;
      firstNew.current = current.items.length;
      setLibrary({ ...page, items: [...current.items, ...page.items] });
    } catch {
      setMessage({ role: 'alert', text: 'More characters could not load.' });
    } finally {
      setBusy(false);
    }
  }

  async function sendBack({ characterId }: { characterId: string }) {
    const operationId = operations.current.get(characterId) ?? v7();
    operations.current.set(characterId, operationId);
    try {
      await requestAccountProcedure(getToken, 'sendBackToLearn', {
        operationId,
        characterId,
      });
    } catch (error) {
      if (
        error instanceof AccountRequestError &&
        error.appCode === 'OPERATION_ID_EXPIRED'
      )
        operations.current.delete(characterId);
      // A conflict means it already left the library, perhaps in another tab.
      if (!(error instanceof AccountRequestError) || error.status !== 409)
        throw error;
    }
    operations.current.delete(characterId);
  }

  async function sendBackFromList(item: LibraryItem) {
    if (!(await confirm(sendBackQuestion(item.glyph)))) return;
    setBusy(true);
    setMessage(null);
    try {
      await sendBack(item);
      setLibrary(
        (current) =>
          current && {
            ...current,
            learned: current.learned - 1,
            total: current.total - 1,
            items: current.items.filter(
              ({ characterId }) => characterId !== item.characterId,
            ),
          },
      );
      setMessage({
        role: 'status',
        text: item.glyph + ' is back in To-Learn.',
      });
      count.current?.focus();
    } catch {
      setMessage({
        role: 'alert',
        text: 'The character could not be sent back. Try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  if (practicing)
    return (
      <AllPractice
        getToken={getToken}
        onExit={() => {
          setPracticing(false);
          if (sentBack.current) setRevision(revision + 1);
          sentBack.current = false;
        }}
        onSendBack={async (card) => {
          await sendBack(card);
          sentBack.current = true;
        }}
      />
    );

  return (
    <div className="lesson-session lesson-session--study">
      <div className="lesson-title lesson-title--sticky">
        <Button
          variant="secondary"
          className="lesson-home-icon"
          aria-label="Back to Home"
          title="Back to Home"
          onClick={onExit}
        >
          <span aria-hidden="true" />
        </Button>
        <h2 ref={heading} tabIndex={-1}>
          All Flashcards
        </h2>
      </div>
      {dialog}
      {library && library.learned === 0 ? (
        <p role="status">
          Characters you learn will appear here. Finish a lesson to add your
          first ones.
        </p>
      ) : (
        library && (
          <>
            <Button
              className="library-practice"
              disabled={busy}
              onClick={() => setPracticing(true)}
            >
              Practice all characters
            </Button>
            <div className="library-filters">
              <label>
                Sort by
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                >
                  <option value="recent">Recently learned</option>
                  <option value="level">HSK level</option>
                  <option value="reading">Pronunciation</option>
                </select>
              </label>
              <label>
                HSK level
                <select
                  value={level}
                  onChange={(event) => setLevel(event.target.value)}
                >
                  <option value="">All levels</option>
                  {library.filters.levels.map(({ code, label }) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Milestone
                <select
                  value={milestoneId}
                  onChange={(event) => setMilestoneId(event.target.value)}
                >
                  <option value="">All milestones</option>
                  {library.filters.milestones.map(({ id, goal }) => (
                    <option key={id} value={id}>
                      {goal}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Pronunciation starts with
                <input
                  value={typed}
                  maxLength={40}
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setTyped(event.target.value)}
                />
              </label>
            </div>
            <p ref={count} tabIndex={-1} role="status">
              {library.total} {library.total === 1 ? 'character' : 'characters'}
            </p>
            <ul className="library-list" ref={list} aria-label="Characters">
              {library.items.map((item) => (
                <LibraryRow
                  key={item.characterId}
                  item={item}
                  track={library.track}
                  pronunciation={library.pronunciation}
                  busy={busy}
                  onSendBack={() => void sendBackFromList(item)}
                />
              ))}
            </ul>
            {library.nextCursor !== null && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void loadMore(library)}
              >
                Show more characters
              </Button>
            )}
          </>
        )
      )}
      {message ? (
        <p role={message.role}>{message.text}</p>
      ) : (
        !library && <p role="status">Loading library…</p>
      )}
      {message?.role === 'alert' && !library && (
        <Button
          onClick={() => {
            setMessage(null);
            setRevision(revision + 1);
          }}
        >
          Try loading again
        </Button>
      )}
    </div>
  );
}
