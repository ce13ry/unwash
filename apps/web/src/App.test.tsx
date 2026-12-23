import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('platform diagnostic shell', () => {
  it('keeps the diagnostic grid shrinkable at the 320px acceptance width', () => {
    const styles = readFileSync('src/styles.css', 'utf8');

    expect(styles).toMatch(
      /\.page-shell\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s,
    );
    expect(styles).toMatch(/\.diagnostic\s*{[^}]*min-width:\s*0/s);
    expect(styles).not.toMatch(/body\s*{[^}]*min-width:\s*320px/s);
  });

  it('shows the three S01 platform states and a successful health result', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-request-id': '00000000-0000-4000-8000-000000000000',
        },
      }),
    );

    render(<App />);

    expect(screen.getByRole('heading', { name: 'Unwash' })).toBeInTheDocument();
    expect(await screen.findByText('Healthy')).toBeInTheDocument();
    expect(screen.getByText('Credential required')).toBeInTheDocument();
    expect(screen.getByText('Authenticated test only')).toBeInTheDocument();
  });
});
