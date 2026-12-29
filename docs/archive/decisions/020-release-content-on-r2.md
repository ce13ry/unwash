# ADR-020 — Release content on R2

- **Status** Accepted
- **Date** 2026-12-28
- **Decision owner** Project owner
- **Required by** Traditional launch and any later language

## Decision

The hosted API loads lesson content from a compressed file on R2 instead of the release row in Supabase. The file is the canonical release JSON, compressed with Brotli, at `releases/sha256/<content hash>.json.br` in the existing `unwash-audio` bucket.

The server reads the release's `content_hash` from Supabase, downloads the file, and checks the SHA-256 of the decompressed content against it. It keeps the release in memory for the life of the process. Requests that arrive together share one download.

Supabase keeps the full release. The server uses that copy if the file is missing, slow (over four seconds), damaged or does not match, and logs `RELEASE_FILE_FALLBACK`. Placement and learning plan queries still read small parts of the row directly. Local databases and tests do not use R2.

## Context

`hsk-1-6-v3` is about 9.4 MB as sent by PostgreSQL. Supabase Free includes 5 GB of egress a month, or about 530 such downloads across all server starts. A second script or language would compete for the same allowance. R2 does not charge for egress, and the file is 0.77 MB.

## Consequences

- Upload a release's file before publishing it. `curriculum:publish` stops if the file is missing or wrong. `--undo` does not check, so it works during an R2 outage.
- Keep the files of old releases. Lessons already assigned still use them.
- The files are public, like the repository that already holds the same content. The open question about redistributing the HSK list applies to them too.
- An R2 outage does not stop lessons, but each new server process then downloads the release from Supabase.

## Verification

Unit tests cover the hash check, damaged and missing files, the shared download, the fallback and its log entry. On 2026-12-28 all five approved releases were uploaded and matched their published hashes through the public address. Use on the hosted site still needs to be confirmed after deployment. [Publishing steps](../../runbooks/s04-curriculum.md#upload-the-release-file)
