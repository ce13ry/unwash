import { useEffect, useId, useRef, useState } from 'react';
import { requestAccountProcedure } from './api';
import { Button } from './design/primitives';

type DeletionStatus = 'active' | 'pending' | 'complete';
type AccountAction = 'export' | 'characters' | 'delete';

const requestErrors: Record<AccountAction, string> = {
  export: 'Your data could not be downloaded. Try again.',
  characters: 'Your characters could not be downloaded. Try again.',
  delete: 'The deletion request could not be confirmed. Try again.',
};

function downloadFile(file: Blob, filename: string) {
  const href = URL.createObjectURL(file);
  const download = document.createElement('a');
  download.href = href;
  download.download = filename;
  document.body.append(download);
  download.click();
  download.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function AccountData({
  getToken,
  onBlocked,
  onDeleted,
  recovery = false,
  showCharacterDownload = false,
}: {
  getToken: () => Promise<string | null>;
  onBlocked: () => void;
  onDeleted: () => void;
  recovery?: boolean;
  showCharacterDownload?: boolean;
}) {
  const confirmationId = useId();
  const currentRequest = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<DeletionStatus | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState<AccountAction | null>(null);
  const [issue, setIssue] = useState('');

  useEffect(() => {
    if (!recovery) return;
    const abort = new AbortController();
    void getToken()
      .then(async (token) => {
        if (!token || abort.signal.aborted) return;
        const response = await fetch('/api/account/deletion', {
          headers: { authorization: 'Bearer ' + token },
          signal: abort.signal,
          cache: 'no-store',
        });
        if (!response.ok) return;
        const { status } = (await response.json()) as {
          status: DeletionStatus;
        };
        if (!abort.signal.aborted) setStatus(status);
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setIssue('Account deletion status could not be loaded.');
      });
    return () => abort.abort();
  }, [getToken, recovery]);

  useEffect(() => () => currentRequest.current?.abort(), []);

  async function request(action: AccountAction) {
    if (currentRequest.current) return;
    const abort = new AbortController();
    currentRequest.current = abort;
    setBusy(action);
    setIssue('');
    try {
      if (action === 'characters') {
        const { cards } = await requestAccountProcedure<{
          cards: { glyph: string }[];
        }>(getToken, 'getAllDeck', undefined, abort.signal);
        if (abort.signal.aborted) return;
        const glyphs = new Set(cards.map(({ glyph }) => glyph));
        downloadFile(
          new Blob([[...glyphs].join('\n')], {
            type: 'text/plain;charset=utf-8',
          }),
          'unwash-characters.txt',
        );
        return;
      }

      const token = await getToken();
      if (abort.signal.aborted) return;
      if (!token) throw new Error('Session unavailable.');
      const response = await fetch(
        action === 'export' ? '/api/account/export' : '/api/account/deletion',
        {
          headers: {
            authorization: 'Bearer ' + token,
            ...(action === 'delete' && { 'content-type': 'application/json' }),
          },
          ...(action === 'delete' && {
            method: 'POST',
            body: JSON.stringify({ confirmation: 'DELETE' }),
          }),
          signal: abort.signal,
          cache: 'no-store',
        },
      );
      if (!response.ok) throw new Error('Account data request failed.');
      if (action === 'export') {
        const file = await response.blob();
        if (abort.signal.aborted) return;
        downloadFile(file, 'unwash-data.json');
      } else {
        const { status } = (await response.json()) as {
          status: DeletionStatus;
        };
        if (abort.signal.aborted) return;
        setStatus(status);
        if (status === 'complete') onDeleted();
        else if (!recovery) onBlocked();
      }
    } catch {
      if (!abort.signal.aborted) setIssue(requestErrors[action]);
    } finally {
      currentRequest.current = null;
      if (!abort.signal.aborted) setBusy(null);
    }
  }

  if (status === 'complete')
    return <p role="status">Your Unwash account has been deleted.</p>;
  if (recovery && status !== 'pending')
    return issue ? <p role="alert">{issue}</p> : null;

  return (
    <div className="account-data">
      {recovery ? (
        <>
          <p role="status">
            Account access is blocked while deletion is pending.
          </p>
          <Button
            variant="secondary"
            disabled={busy !== null}
            onClick={() => void request('delete')}
          >
            {busy ? 'Retrying…' : 'Retry account deletion'}
          </Button>
        </>
      ) : (
        <>
          <Button
            variant="secondary"
            disabled={busy !== null}
            onClick={() => void request('export')}
          >
            {busy === 'export' ? 'Preparing download…' : 'Download my data'}
          </Button>
          {showCharacterDownload && (
            <Button
              variant="secondary"
              disabled={busy !== null}
              onClick={() => void request('characters')}
            >
              {busy === 'characters'
                ? 'Preparing characters…'
                : 'Download characters'}
            </Button>
          )}
          <details>
            <summary>Delete account</summary>
            <p>
              Deleting your account immediately blocks access. After Clerk
              confirms deletion, your Unwash learning data is permanently
              removed. Download your data first if you want a copy.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (confirmation === 'DELETE') void request('delete');
              }}
            >
              <label htmlFor={confirmationId}>Type DELETE to confirm</label>
              <input
                id={confirmationId}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={6}
                disabled={busy !== null}
              />
              <Button
                disabled={confirmation !== 'DELETE' || busy !== null}
                type="submit"
              >
                {busy === 'delete' ? 'Deleting…' : 'Permanently delete account'}
              </Button>
            </form>
          </details>
        </>
      )}
      {issue && <p role="alert">{issue}</p>}
    </div>
  );
}
