# ADR-017: Serve approved pronunciation clips from an R2 custom domain

- **Status** Accepted
- **Date** 2026-12-24
- **Decision owner** Project owner
- **Required by** S04 pronunciation delivery review
- **Affected authority** [Audio pipeline](../../specs.md#audio), [capacity plan](../../specs.md#15-free-tier-capacity-plan), [S04](../../milestone.md#s04--curriculum-and-pronunciation-vertical-slice)

## Context

S04 needs stable, cacheable media referenced by immutable curriculum releases. Reviewed clips can be served publicly when their rights permit it. The existing specification proposes R2 and user-initiated playback. S04 still needs to verify browser delivery, request volume and object retention. [R2 public bucket documentation](https://developers.cloudflare.com/r2/buckets/public-buckets/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

## Decision

Use R2 Standard with a dedicated public bucket containing only approved, rights-cleared final MP3 assets. Serve objects from an approved HTTPS custom domain with immutable cache headers and explicit content-hash keys. Keep upload credentials in the operator workflow. Verify each object's hash before publishing database references, and retain objects while a published release references them. The client uses the release's explicit asset reference and plays on user activation. Actual provider configuration and public uploads require separate authorization. [S04 contract](../contracts/s04-contract.md#pronunciation-and-media).

## Options considered

| Option                                      | Advantages                                                                                  | Costs/risks                                                                                     | Evidence                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| R2 Standard plus custom media domain        | Public cacheable delivery independent of app deployments and synthesis; stable content keys | Requires a domain and configuration, public playback rights, cache and usage checks             | [R2 custom domains and cache](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/) |
| Private bucket with short-lived signed URLs | Supports material requiring access controls                                                 | Adds signing and expiry handling, API requests and cache complexity                             | [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)                           |
| Bundle MP3 assets with the web build        | Simple local preview                                                                        | Couples media revisions and historical objects to app deployments and increases deployment size | S04 local fixture and production build evidence                                                            |

## Consequences

Public objects can be fetched whenever the URL is known. Signed speaker permissions and unreleased candidates stay private. R2 upload and PostgreSQL publication are separate operations: verified approved objects can precede activation, with orphan accounting if the transaction fails. Keep a rights takedown procedure for blocking delivery and purging caches. Maintain the database record for audit if delivery is withdrawn. Observe storage, reads, writes, cache behavior and the next-clip preload limit before adopting the projected cost model.

## Validation and acceptance evidence

- Capture AT-02, AT-07, AT-08 and AT-10 evidence from the S04 contract, including verified object bytes, permissions, playback, response headers, cache behavior and usage. Use a separately authorized custom-domain probe for live behavior.
- The project owner reviews delivery and capacity evidence during an authorized pass. The owner accepted it on 2026-12-25 after the [live R2 delivery checks](../evidence/s04/verification.md#live-r2-delivery). S04 uses `unwash-audio.ubcguessr.com`, a domain shared with another project.
- Live delivery and initial account usage are recorded. The cache hit rate under real traffic remains to be verified.

## Reversal or migration path

Copy the same approved bytes to a replacement origin, verify each content hash, and switch the allowlisted media origin after compatibility testing. Keep the stored object keys and release UUIDs. A changed clip receives a new key and a new release reference.

## Follow-ups

- [x] Update the decision register on acceptance or revision.
- [ ] Record any material change to the audio authority before implementation.
- [x] Link the [S04 evidence](../evidence/s04/verification.md) and [closeout](../reviews/s04-closeout.md).
