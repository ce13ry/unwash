# Unwash

Unwash helps people who already understand spoken Mandarin learn to read the Chinese they encounter in everyday life. It's a calm, mobile-first web app built around short lessons and flexible practice.

- [Product direction and gaps](docs/product.md) is the starting point for deciding what to build.
- [Build chat prompt](docs/build-chat.md) is ready to paste into a coding chat.
- [Local preview and hand testing](docs/runbooks/p5-hand-testing.md) covers running and trying the learner flow.
- [Curriculum authoring](curriculum/README.md) and [publication](docs/runbooks/s04-curriculum.md) cover releases.
- [Release checklist](docs/evidence/p5-release-checklist.md) records what has been verified and what still needs checking before public launch.

## Reference library

Use these when a change touches the relevant area.

| Reference | Use it for |
| --- | --- |
| [Feature specification](features.md) | Detailed learner behavior and state transitions |
| [Technical specification](specs.md) and [decisions](docs/decisions/README.md) | Architecture and technical constraints |
| [Runbooks](docs/runbooks/) | Operating and deploying the app |
| [Implementation history](milestone.md), [contracts](docs/contracts/), [reviews](docs/reviews/), and [evidence](docs/evidence/) | Looking up earlier decisions, tests, and releases |
| [UI reference](docs/references/ui-reference.md) | Visual context |

Use the current product brief and the owner's latest direction to choose work. Use the running app, code, and tests to establish existing behavior. Keep sensitive operations and data handling checks where they apply. For everyday development, a runnable change and a short verification note are enough.
