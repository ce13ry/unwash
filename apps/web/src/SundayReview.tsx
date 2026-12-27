import { useEffect, useRef, useState } from 'react';
import { v7 } from 'uuid';
import {
  AccountRequestError,
  requestAccountProcedure,
  type PronunciationSystem,
  type Track,
} from './api';
import { Button } from './design/primitives';
import { useConfirm } from './use-confirm';
import { Warmup, type WarmupCard } from './Warmup';
import { WeeklyReport, type WeeklyReportData } from './WeeklyReport';

type Review = {
  action: 'review';
  /** The Monday of the reviewed week. */
  week: string;
  cards: WarmupCard[];
  track: Track;
  pronunciation: PronunciationSystem;
};
type Saved = { action: 'report'; report: WeeklyReportData };
type Opened =
  Review | Saved | { action: 'timezone_required' | 'not_sunday' | 'empty' };

const unavailable = {
  timezone_required: 'Set your time zone on Home first.',
  not_sunday: 'The weekly review opens on Sunday.',
  empty:
    'No characters were learned this week, so there is nothing to review. You can practice with All Flashcards instead.',
};

export function SundayReview({
  getToken,
  onExit,
  onOpenAll,
  onDirty,
}: {
  getToken: () => Promise<string | null>;
  onExit: () => void;
  onOpenAll: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const { confirm, dialog } = useConfirm();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [issue, setIssue] = useState<'load' | 'save' | 'closed' | null>(null);
  const [notice, setNotice] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useRef<{ key: string; operationId: string } | null>(null);
  const action = opened?.action;

  useEffect(() => heading.current?.focus(), [action, attempt]);

  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    requestAccountProcedure<Opened>(getToken, 'openReview', {}, signal).then(
      (next) => {
        if (!signal.aborted) setOpened(next);
      },
      () => {
        if (!signal.aborted) setIssue('load');
      },
    );
    return () => controller.abort();
  }, [getToken, attempt]);

  async function finish({ week }: Review, selected: string[]) {
    // A retry of the same choices reuses the ID, so it cannot save twice.
    const sendBack = [...selected].sort();
    const key = JSON.stringify(sendBack);
    if (pending.current?.key !== key)
      pending.current = { key, operationId: v7() };
    setSaving(true);
    setIssue(null);
    try {
      const { created, report } = await requestAccountProcedure<
        Saved & { created: boolean }
      >(getToken, 'completeReview', {
        operationId: pending.current.operationId,
        week,
        sendBack,
      });
      if (!created && sendBack.length)
        setNotice(
          'This week’s report was already saved on another device. The characters you just marked were not sent back.',
        );
      setDirty(false);
      setOpened({ action: 'report', report });
    } catch (error) {
      const closed =
        error instanceof AccountRequestError && error.status === 409;
      // An expired ID was never saved, so the next try needs a new one.
      if (
        error instanceof AccountRequestError &&
        error.appCode === 'OPERATION_ID_EXPIRED'
      )
        pending.current = null;
      setIssue(closed ? 'closed' : 'save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={`lesson-session lesson-session--study${opened?.action === 'empty' ? ' bottom-action' : ''}`}
    >
      <div className="lesson-title">
        <Button
          variant="secondary"
          className="lesson-home-icon"
          aria-label="Back to Home"
          title="Back to Home"
          disabled={saving}
          onClick={async () => {
            if (
              !dirty ||
              (await confirm({
                title: 'Exit the review?',
                detail:
                  'It will restart when you return, and no report is saved yet.',
                confirmLabel: 'Exit',
                cancelLabel: 'Keep reviewing',
              }))
            )
              onExit();
          }}
        >
          <span aria-hidden="true" />
        </Button>
        <h2 ref={heading} tabIndex={-1}>
          {action === 'report' ? 'Weekly report' : 'Sunday Review'}
        </h2>
      </div>
      {dialog}
      {!opened ? (
        issue === 'load' ? (
          <>
            <p role="alert">Sunday Review could not load.</p>
            <Button
              onClick={() => {
                setIssue(null);
                setAttempt(attempt + 1);
              }}
            >
              Try loading again
            </Button>
          </>
        ) : (
          <p role="status">Loading Sunday Review…</p>
        )
      ) : opened.action === 'report' ? (
        <>
          {notice && <p role="status">{notice}</p>}
          <WeeklyReport report={opened.report} />
          <Button onClick={onExit}>Return Home</Button>
        </>
      ) : opened.action === 'review' ? (
        <>
          <Warmup
            cards={opened.cards}
            track={opened.track}
            pronunciation={opened.pronunciation}
            busy={saving || issue === 'closed'}
            heading="h3"
            emptyText="All of this week’s characters are back in To-Learn, so there is nothing to review."
            finishLabel="See weekly report"
            onDirty={setDirty}
            onComplete={(selected) => void finish(opened, selected)}
          />
          {issue === 'save' && (
            <p role="alert">Your review could not be saved. Try again.</p>
          )}
          {issue === 'closed' && (
            <p role="alert">
              This review can no longer be saved. Return to Home to continue.
            </p>
          )}
        </>
      ) : (
        <>
          <p role="status">{unavailable[opened.action]}</p>
          {opened.action === 'empty' && (
            <Button onClick={onOpenAll}>Go to All Flashcards</Button>
          )}
        </>
      )}
    </div>
  );
}
