import { ClerkProvider, Show, SignIn, useAuth, useClerk } from '@clerk/react';
import { useState } from 'react';
import { validatePublicEnvironment } from '../environment';
import {
  runPreviewDiagnostics,
  type PreviewDiagnosticResult,
} from './diagnostics';
import './preview-auth-harness.css';

const environment = validatePublicEnvironment(import.meta.env);

type RunState =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'succeeded'; result: PreviewDiagnosticResult }
  | { kind: 'failed' };

function milliseconds(value: number) {
  return `${value.toFixed(1)} ms`;
}

function DiagnosticRunner() {
  const { getToken } = useAuth();
  const clerk = useClerk();
  const [state, setState] = useState<RunState>({ kind: 'idle' });

  async function run() {
    setState({ kind: 'running' });
    try {
      const result = await runPreviewDiagnostics(() => getToken());
      setState({ kind: 'succeeded', result });
    } catch {
      setState({ kind: 'failed' });
    }
  }

  return (
    <section aria-labelledby="s01-harness-title" className="harness-card">
      <p className="eyebrow">Sprint S01 · Preview-only verification</p>
      <h1 id="s01-harness-title">Authentication harness</h1>
      <p className="lede">
        This isolated route obtains a short-lived Clerk session token in the
        browser and sends it only to the S01 protected diagnostics.
      </p>

      <button
        className="harness-button"
        disabled={state.kind === 'running'}
        onClick={() => void run()}
        type="button"
      >
        {state.kind === 'running' ? 'Running…' : 'Run protected checks'}
      </button>
      <button
        className="harness-button harness-button--secondary"
        onClick={() => void clerk.signOut()}
        type="button"
      >
        Sign out test identity
      </button>

      <div aria-live="polite" className="harness-result">
        {state.kind === 'idle' && 'Ready for an authenticated test run.'}
        {state.kind === 'running' && 'Checking identity and database access…'}
        {state.kind === 'failed' &&
          'The protected checks did not succeed. No credential details were logged.'}
        {state.kind === 'succeeded' && (
          <dl className="harness-observations">
            <div>
              <dt>Identity boundary</dt>
              <dd>
                Verified ·{' '}
                {milliseconds(state.result.identity.wallMilliseconds)}
              </dd>
            </div>
            <div>
              <dt>Database path</dt>
              <dd>
                Verified ·{' '}
                {milliseconds(state.result.database.wallMilliseconds)}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}

export function PreviewAuthHarness() {
  return (
    <ClerkProvider
      publishableKey={environment.clerkPublishableKey}
      telemetry={false}
    >
      <main className="harness-shell">
        <Show when="signed-out">
          <section aria-labelledby="s01-sign-in-title" className="harness-card">
            <p className="eyebrow">Sprint S01 · Preview-only verification</p>
            <h1 id="s01-sign-in-title">Test identity</h1>
            <p className="lede">
              Sign in with a disposable development identity. Credentials and
              session tokens are handled by Clerk and are never shown here.
            </p>
            <SignIn routing="hash" />
          </section>
        </Show>
        <Show when="signed-in">
          <DiagnosticRunner />
        </Show>
      </main>
    </ClerkProvider>
  );
}
