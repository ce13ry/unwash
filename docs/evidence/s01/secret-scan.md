# S01 Secret Scan

- Date: 2026-12-23
- Build targets: eight generated files under `apps/web/dist` and
  `apps/api/dist`
- Evidence targets: S01 Markdown, CSV, and browser captures
- Pattern classes: exact configured Clerk secret, exact configured Neon URL,
  credential URL prefixes, authorization syntax, bearer/token terms, cookies,
  server binding names, and stack traces

## Result

- Exact configured Clerk secret in build output: zero matching files.
- Exact configured Neon URL in build output: zero matching files.
- Exact configured Clerk secret in the temporary structured tail: zero
  matches.
- Exact configured Neon URL in the temporary structured tail: zero matches.
- The sanitized pretty tail contained zero `authorization`, `cookie`, or
  `bearer` mentions.
- `.env.local` and `.dev.vars` remain ignored by Git.
- The preview screenshots render no subject, token, email, database location,
  or credential.

Generic strings such as `Bearer`, `CLERK_SECRET_KEY`, `DATABASE_URL`,
`sk_test_`, and `postgresql://` can occur in bundled server SDK or validation
code; these are names/patterns, not configured values.

Cloudflare's structured tail includes request headers by design. The raw
temporary capture therefore had authorization and cookie fields and was
treated as sensitive: only allowlisted timing/status fields were retained in
`sanitized-preview-logs.md`, and the raw file was deleted rather than committed.

Result: configured server secrets are absent from build and committed evidence;
the retained preview logs are sanitized.
