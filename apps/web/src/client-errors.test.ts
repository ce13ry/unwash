// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { installClientErrorReporting } from './client-errors';

it('reports only bundled positions and deduplicates React and browser errors', () => {
  const send = vi.fn<typeof fetch>(async () => {
    throw new Error('fixture network unavailable');
  });
  vi.stubGlobal('fetch', send);
  try {
    const handlers = installClientErrorReporting();
    const bundled = new Error('learner text');
    bundled.stack = [
      'Error: learner text',
      `    at privateFunction (${window.location.origin}/assets/index-AbCD1234.js:10:20)`,
      `    at ${window.location.origin}/report?account=123`,
      `    at ${window.location.origin}/assets/index-AbCD1234.js:0:20`,
      '    at https://third-party.example/assets/index-AbCD1234.js:30:40',
    ].join('\n');
    handlers.onCaughtError(bundled);
    window.dispatchEvent(new ErrorEvent('error', { error: bundled }));
    handlers.onUncaughtError(
      new Error('private details without a bundle frame'),
    );

    expect(send).toHaveBeenCalledExactlyOnceWith(
      '/api/telemetry/client-error',
      {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: '{"kind":"react","frames":[{"file":"index-AbCD1234.js","line":10,"column":20}]}',
      },
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
