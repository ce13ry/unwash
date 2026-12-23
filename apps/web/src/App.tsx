import { useEffect, useState } from 'react';
import { getHealth, type HealthResult } from './api';
import { validatePublicEnvironment } from './environment';
import './styles.css';

type HealthState =
  | { kind: 'checking' }
  | { kind: 'healthy'; result: HealthResult }
  | { kind: 'unavailable' };

const publicEnvironment = validatePublicEnvironment(import.meta.env);

function StatusMark({ state }: { state: 'ready' | 'checking' | 'pending' }) {
  return (
    <span className={`status-mark status-mark--${state}`} aria-hidden="true" />
  );
}

export function App() {
  const [health, setHealth] = useState<HealthState>({ kind: 'checking' });

  useEffect(() => {
    const controller = new AbortController();

    void getHealth(controller.signal)
      .then((result) => setHealth({ kind: 'healthy', result }))
      .catch(() => {
        if (!controller.signal.aborted) setHealth({ kind: 'unavailable' });
      });

    return () => controller.abort();
  }, []);

  return (
    <main className="page-shell">
      <section className="diagnostic" aria-labelledby="diagnostic-title">
        <p className="eyebrow">Sprint S01 · Platform diagnostic</p>
        <h1 id="diagnostic-title">Unwash</h1>
        <p className="lede">
          The technical walking skeleton checks the web, API, identity boundary,
          and database path without exposing product features.
        </p>

        <dl className="status-list">
          <div className="status-row">
            <dt>
              <StatusMark
                state={health.kind === 'healthy' ? 'ready' : 'checking'}
              />
              Worker API
            </dt>
            <dd aria-live="polite">
              {health.kind === 'checking' && 'Checking…'}
              {health.kind === 'healthy' && 'Healthy'}
              {health.kind === 'unavailable' && 'Unavailable'}
            </dd>
          </div>
          <div className="status-row">
            <dt>
              <StatusMark state="pending" />
              Identity boundary
            </dt>
            <dd>Credential required</dd>
          </div>
          <div className="status-row">
            <dt>
              <StatusMark state="pending" />
              Database probe
            </dt>
            <dd>Authenticated test only</dd>
          </div>
        </dl>

        <footer>
          <span>Environment: {publicEnvironment.appEnvironment}</span>
          {health.kind === 'healthy' && health.result.requestId ? (
            <span>Request: {health.result.requestId}</span>
          ) : null}
        </footer>
      </section>
    </main>
  );
}
