# S22 observability and incident response

## Controlled activation

The project owner approves the telemetry region, retention, sampling and project-wide limits, and names the alert recipient and backup before hosted activation. Use separate preview and production projects or destinations and separate probe tokens. Record the chosen settings with the release evidence. All vendor delivery and the database probe are opt-in.

| Setting | Scope and behavior |
| --- | --- |
| `OBSERVABILITY_PROBE_TOKEN` | Server-only secret of at least 32 characters. Supply it as an `Authorization: Bearer …` header to `GET /api/health/database`. Configure the monitor to suppress header logging. Expect `200` with a successful `SELECT 1`, `503` on a database failure and `404` while disabled or with an invalid token. `/api/health` independently checks that the application starts and its required bindings validate. |
| `SENTRY_DSN` and `OBSERVABILITY_RELEASE` | Server-only configuration for Sentry errors. Use the Sentry HTTPS DSN and a unique release identifier shared by the runtime and uploaded artifacts. The release identifier allows letters, digits, underscores, dots and hyphens, up to 80 characters. |
| `OBSERVABILITY_CLIENT_ERRORS=1` and `VITE_OBSERVABILITY_ENABLED=1` | API runtime and browser build switches for browser error collection. The browser sends to its own API origin without credentials. Leave both unset until the browser collection and hosted firewall protection have been approved. |
| `POSTHOG_PROJECT_TOKEN` and `POSTHOG_REGION` | Server-only project token and `us` or `eu`. The API uses explicit event capture. Disable autocapture, recordings and any person-profile enrichment in the project as well. |

### Data sent and limits

- API failure logs include a server-generated request ID, status, elapsed milliseconds and a known procedure or area. tRPC additionally logs the normalized error code. Use the request ID to correlate logs. Avoid copying user input or full vendor responses into incident records.
- Sentry receives a fixed error category, deployment environment and release, time, a request ID and, where available, up to eight allowlisted bundle positions. Error messages, headers, URLs, cookies, user identity and underlying payloads are excluded. Server errors sample at 25% and browser errors at 10%. The runtime permits at most ten errors per instance per minute, including at most three browser errors. Each page also sends at most three reports per minute. Request timings are available in host metrics and failure logs. Sentry performance traces and replay are disabled. [Sentry envelope format](https://develop.sentry.dev/sdk/foundations/envelopes/)
- PostHog receives `onboarding_completed`, `lesson_completed` and `weekly_review_completed` after the first successful write. Each event has a fresh random identifier, a minute-rounded timestamp, deployment environment and schema version. Person-profile processing and GeoIP are disabled. Capture is session- and learner-independent, so it supports counts and trends by event type. It creates no learner lookup key for export or erasure. Any future learner-level analytics needs a separate policy and erasure design. Limit delivery to 120 events per function instance per minute. [PostHog capture API](https://posthog.com/docs/api/capture) and [GeoIP property](https://posthog.com/docs/libraries/python)
- Delivery has a 1.5-second timeout and a single attempt. Hosted Vercel work uses `waitUntil` so ingestion stays outside the response path. Delivery failures are logged using provider name and available HTTP status. The browser endpoint validates the configured origin, a 4 KiB body limit and the allowed report shape. Before enabling it in a hosted deployment, verify rate limiting for `POST /api/telemetry/client-error` alongside the Clerk webhook policy. If the hosting plan cannot protect both endpoints, leave browser reporting disabled until the owner approves suitable protection. Instance caps can reset or multiply as the host scales. [Vercel Functions API](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package) and [Vercel deployment runbook](s01b-vercel.md#release-security-checks)

### Build and source maps

`corepack pnpm build` creates `.vercel/output` and writes the matching private artifact directories to `.vercel/sentry-artifacts.json`. The build check verifies that the deployed tree contains no `.map` files. Upload from the exact build that will be deployed using a scoped Sentry CLI credential in the authorized release workflow. Keep the artifact directories private and keep the credential in the release runner. The private JavaScript copies carry the source map references Sentry needs.

```powershell
$artifacts = Get-Content -Raw .vercel/sentry-artifacts.json | ConvertFrom-Json
sentry-cli releases new $env:OBSERVABILITY_RELEASE
sentry-cli sourcemaps upload --release $env:OBSERVABILITY_RELEASE --url-prefix 'app:///assets' $artifacts.browser
sentry-cli sourcemaps upload --release $env:OBSERVABILITY_RELEASE --url-prefix 'app:///api' $artifacts.server
```

Set the same release on the matching preview runtime. Use synthetic browser and server failures in an authorized preview to verify that both resolve to original source lines. Verify the uploaded paths match `app:///assets/<bundle>.js` and `app:///api/index.js` and review event JSON for the approved fields. Check that each product event appears once for a synthetic completion and that the project shows no person profile. Record the build, timestamps and resulting event IDs only. [Sentry release and artifact matching](https://docs.sentry.io/platforms/javascript/sourcemaps/troubleshooting_js/legacy-uploading-methods/)

## Alerts to configure and exercise in preview

| Signal | Initial rule | First action |
| --- | --- | --- |
| Application and database health | Two consecutive failures, with probes five minutes apart | Compare the two endpoints. Check Vercel deployment/runtime status or Supabase connectivity and quota. |
| API error rate | More than 2% responses with HTTP 5xx in a 15-minute window with at least 50 total API requests | Use host request metrics for the denominator and correlate `API_REQUEST_FAILED` with request IDs and the current release. |
| Lesson creation | Three 5xx responses for `lesson.getToday` in 15 minutes | Check curriculum readiness, database health and the latest release. Preserve the reported request IDs. |
| Clerk webhooks and erasure | Three 5xx responses in 15 minutes in area `clerk_webhook`, or any `ACCOUNT_DELETION_PENDING` log older than the approved follow-up time with no confirmed resolution | Inspect Clerk delivery attempts and the erasure status, then use the signed retry or reconciliation procedure. |
| Curriculum publication | Any failed rehearsal, validation or publish command in the authorized operator job | The job operator reviews the nonzero exit and follows the curriculum runbook before retrying. Keep the active release in place. |
| Telemetry delivery and quota | Repeated `TELEMETRY_DELIVERY_FAILED` or provider usage crossing capacity warning thresholds | Check provider status, project credentials and quota. Keep usage review active if collection is suspended. |

Use host metrics and sanitized logs for error rules before relying on sampled Sentry events. Send a synthetic failure for each alert, check notification receipt and acknowledge it. For a manual curriculum operation the named operator records failure and notifies the alert recipient directly. Set provider-level spend and ingestion limits within the approved budget before enabling collection. At 60% usage review trends, at 70% pause expansion and at 80% require an owner decision. Use the measured quota checklist for individual services. [Checkpoint 5 quota checklist](../evidence/p5-capacity.md)

## Provider outage or quota exhaustion

1. Record the first failure time in UTC, provider, environment, release, probe status and a small set of sanitized request IDs. Confirm impact using the existing status and quota dashboards. Notify the named operator and owner.
2. For **Vercel**, check the last known healthy release and compare the public health and authenticated database probe. Follow the deployment rollback procedure with owner authorization. [Deployment runbook](s01b-vercel.md)
3. For **Clerk**, pause new onboarding and account operations if identity is unavailable. Keep pending erasures blocked and reconcile signed webhook retries after recovery. [Clerk account lifecycle](../decisions/010-s02-clerk-user-lifecycle.md)
4. For **Supabase**, pause expansion and affected writes during sustained database failure. Check connection capacity and storage before retries. If recovery requires restoring an archive, apply the deletion reconciliation before opening access. [Database and recovery runbook](s02-database.md)
5. For **R2**, check reachability of approved audio and curriculum asset references. Pause content promotion while media is unavailable. [Curriculum runbook](s04-curriculum.md)
6. For **Sentry or PostHog**, rely on host logs and health probes while the service is degraded. To suspend collection, remove the affected server binding in the approved environment and disable the browser flag at the next approved build. Verify a synthetic learner operation still succeeds. Resume after the approved usage ceiling and alerting have been confirmed.
7. Confirm both health probes, the relevant synthetic learner flow and the agreed quota threshold after recovery. Record the recovery time, operator and owner decision before resuming expansion.
