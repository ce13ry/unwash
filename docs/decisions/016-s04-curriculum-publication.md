# ADR-016: Store curriculum content on immutable release rows

- **Status** Accepted
- **Date** 2026-12-24
- **Decision owner** Project owner
- **Required by** S04 publication rehearsal
- **Affected authority** [Data model](../../specs.md#6-data-model), [authoring](../../specs.md#authoring), [S04](../../milestone.md#s04--curriculum-and-pronunciation-vertical-slice)

## Context

S02 stores immutable track-scoped release records and restricts API database access. S04 needs to attach validated content, publish atomically and choose the release for future assignments while preserving existing UUIDs. The initial dataset is a small whole-release graph with no demonstrated need to query individual entities in SQL. [S02 closeout](../reviews/s02-closeout.md).

## Decision

Store a versioned JSONB snapshot, canonical content hash and review evidence on the existing immutable release row. Require snapshot fields on new releases and keep historical metadata-only rows readable. Use an explicit active pointer with a same-track foreign key and a content eligibility invariant. Publish with an out-of-runtime operator command that serializes same-track writers and validates the reviewed parent. Commit the snapshot and any requested activation in one transaction. Assignments persist the selected release UUID; an explicit pointer change affects future selection. [S04 contract](../contracts/s04-contract.md#import-and-publication).

## Options considered

| Option                                                           | Advantages                                                                                                   | Costs/risks                                                                                                  | Evidence                                                  |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| JSONB release snapshot plus active pointer                       | Atomic snapshot with S02 identity and immutability; explicit control of which version serves new assignments | Whole-release reads, versioned schema validation outside SQL, and repeated content across releases           | AT-03–AT-06 in the S04 contract                           |
| Release-scoped relational rows with an explicit publication seal | SQL joins, indexes and direct foreign keys for content                                                       | More schema and grants, plus a seal that prevents late writes to published child rows                        | Reassess when content size and query evidence justify it  |
| Select latest publication by timestamp                           | Simple selection and an existing index                                                                       | The act of storing a release also changes selection; rollback for new assignments needs a separate mechanism | S02 release index and S04 fixture/activation requirements |

## Consequences

The compiler validates the graph before insertion and a database constraint handles release identity and track-key integrity. The owner reviews publication and activation as distinct choices. Measure canonical snapshot size, stored bytes and retrieval cost with the fixture. Retain readable snapshots and media for existing assignments, including after a pointer rollback. The S02 migration ledger and database roles govern additive changes and operator permissions. [ADR-012](012-s02-database-roles.md), [ADR-013](013-s02-migration-ledger.md).

## Validation and acceptance evidence

- Run the S04 reproducible diff, conflict, rollback, safe reimport, immutability, role and historical read tests on disposable PostgreSQL. Record snapshot bytes and read observations.
- The project owner reviews the transaction evidence and accepts the decision during an authorized pass. The owner accepted it on 2026-12-25 after the [approved release rehearsal](../evidence/s04/verification.md#approved-release-rehearsal).
- Recheck retrieval and storage needs before broad curriculum production.

## Reversal or migration path

If indexed reads become necessary, populate a versioned derived projection from the immutable snapshots and verify parity by release UUID before switching consumers. Preserve UUIDs, assignment references and archived payloads. For a content correction, publish a new release. For selection rollback, explicitly activate a prior eligible snapshot.

## Follow-ups

- [x] Update the decision register when the owner accepts or revises this decision.
- [ ] Record material authority changes before implementing them.
- [x] Link the [S04 evidence](../evidence/s04/verification.md) and [closeout](../reviews/s04-closeout.md).
