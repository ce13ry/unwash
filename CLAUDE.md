# Working on Unwash

Unwash teaches people who understand spoken Mandarin to read it. One person builds it.

**Product behavior in `features.md` is what I want. Numbers, limits and technical choices are open to question. If a rule's reason no longer applies, tell me before building around it.**

## Where to look

- `features.md`: what the app does and why
- `docs/product.md`: what to build next
- `specs.md`: security, data rules, and the reasons behind limits
- `docs/decisions/README.md`: larger choices and what would change them
- `docs/runbooks/`: steps for migrations, backups, publishing and deployment
- `docs/archive/`: history only. Never treat it as a current rule.

The code and tests show what the app does today. If they disagree with a document, point it out.

## How much process to use

- **Small fix:** make it and run the tests.
- **Normal feature:** agree on the behavior in a few sentences, then use one branch and one PR.
- **Database, sign-in, learner progress or course releases:** write a short plan first and build in tested steps. Move the plan to `docs/archive/` once merged.

Don't write contracts, evidence files or closeouts. The PR description covers those.

## When a feature changes

1. Ask what the change makes unnecessary: stored data, limits, settings, code and documents.
2. For stored data, name what reads it and the oldest record it can use. Don't just shrink an old number.
3. Update the affected documents in the same PR. State each rule once, with its reason. Delete what is no longer true.

## Ask first

Ask before changing the live database, publishing a course release, deploying, spending money or deleting learner data. Merging to `main` deploys. For reversible choices, pick one and keep going.

Run `corepack pnpm check` before calling work finished. CI does not run the Playwright browser tests, so run those too when a learner flow changes.
