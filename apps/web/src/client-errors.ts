type ErrorKind = 'react' | 'error' | 'rejection';

function clientErrorFrames(stack: string, origin: string) {
  return stack
    .split('\n', 17)
    .flatMap((line) => {
      const match =
        /(?:^|[\s(@])(https?:\/\/[^/\s()]+)\/assets\/([\w-]{1,80}-[\w-]{8}\.js):(\d{1,8}):(\d{1,8})\)?$/u.exec(
          line,
        );
      if (!match || match[1] !== origin) return [];
      const lineNumber = Number(match[3]);
      const column = Number(match[4]);
      if (
        lineNumber < 1 ||
        lineNumber > 20_000_000 ||
        column < 1 ||
        column > 20_000_000
      )
        return [];
      return [{ file: match[2], line: lineNumber, column }];
    })
    .slice(0, 8);
}

export function installClientErrorReporting() {
  const seen = new WeakSet<Error>();
  let minute = -1;
  let reports = 0;

  function report(kind: ErrorKind, error: unknown) {
    if (!(error instanceof Error) || seen.has(error)) return;
    const frames = clientErrorFrames(
      error.stack?.slice(0, 8192) ?? '',
      window.location.origin,
    );
    if (!frames.length) return;
    const currentMinute = Math.floor(Date.now() / 60_000);
    if (minute !== currentMinute) {
      minute = currentMinute;
      reports = 0;
    }
    if (reports >= 3) return;
    seen.add(error);
    reports++;
    void fetch('/api/telemetry/client-error', {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, frames }),
    }).catch(() => {});
  }

  window.addEventListener('error', (event) => report('error', event.error));
  window.addEventListener('unhandledrejection', (event) =>
    report('rejection', event.reason),
  );
  return {
    onCaughtError: (error: unknown) => report('react', error),
    onUncaughtError: (error: unknown) => report('react', error),
  };
}
