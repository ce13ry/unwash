/**
 * Simplified Mandarin releases in publication order. Each approval matches one
 * exact release and its difference from the release before it.
 */
export const firstRelease = 's04-transit-v1';
export const approvedReleases = [
  {
    // Owner approval recorded in docs/archive/evidence/transit-v2-review.md.
    version: 'transit-v2',
    approval: {
      reviewer: 'project-owner',
      reviewedAt: '2026-12-27T01:31:00Z',
      compilerVersion: 1,
      candidateHash:
        'dd6eecd0a69ffdb8eac558f67073a6fa7d704b88022db37985ec21110be2d2b7',
      reportHash:
        'a270830df7336608a82d40b7fd4fb61ab49bbef00a32945ee2e9d5dee790c367',
      parentHash:
        'c673fcefb69448e8df8dd2360c22f43bc57408c67a750335d80a0d9d65175523',
      expectedActiveReleaseId: '019b54a0-2000-7000-8000-000000000401',
      activate: true,
    },
  },
  {
    // Agent review recorded in docs/archive/evidence/hsk-1-6-v1-review.md.
    version: 'hsk-1-6-v1',
    approval: {
      reviewer: 'ai-agent',
      reviewedAt: '2026-12-27T09:00:00Z',
      compilerVersion: 1,
      candidateHash:
        '05853b7c6e21755282ea223f04432dead96b0ed04a6624d3f1aa2d87f4b178eb',
      reportHash:
        'c87710ff69b7e0b72e167554770813eb97e1671b016f40348f4264f59c1c96c3',
      parentHash:
        'dd6eecd0a69ffdb8eac558f67073a6fa7d704b88022db37985ec21110be2d2b7',
      expectedActiveReleaseId: '01a2b511-9a06-7530-847b-385dfcc30340',
      activate: true,
    },
  },
  {
    // Agent review recorded in docs/archive/evidence/hsk-1-6-v2-review.md.
    version: 'hsk-1-6-v2',
    approval: {
      reviewer: 'ai-agent',
      reviewedAt: '2026-12-27T11:00:00Z',
      compilerVersion: 1,
      candidateHash:
        '594d9c0454ad52da7a02354a2c82f8c699c2e8ca8606ea0b80c9ec56b665bf6f',
      reportHash:
        'fd199dda1b6cb55467f9616da9159c828343c90ddcee068dda8ce21521f4a937',
      parentHash:
        '05853b7c6e21755282ea223f04432dead96b0ed04a6624d3f1aa2d87f4b178eb',
      expectedActiveReleaseId: '01a2b677-5fe7-7799-9e86-c0bbb5aa51d4',
      activate: true,
    },
  },
  {
    // Agent review recorded in docs/archive/evidence/hsk-1-6-v3-review.md.
    version: 'hsk-1-6-v3',
    approval: {
      reviewer: 'ai-agent',
      reviewedAt: '2026-12-27T10:21:10Z',
      compilerVersion: 1,
      candidateHash:
        'b86b229b3518046e45184ca7271e29b69b9684c6b198a22d67788b77f5df25b6',
      reportHash:
        '84f8a47139157f996ecdc1b1d245b70859fb73503a3d5aa5dbcde407bd44069f',
      parentHash:
        '594d9c0454ad52da7a02354a2c82f8c699c2e8ca8606ea0b80c9ec56b665bf6f',
      expectedActiveReleaseId: '01a2b6c4-de3e-756b-9f68-754c5f6ff371',
      activate: true,
    },
  },
] as const;

/** Traditional releases in publication order. The first one has no parent. */
export const approvedTraditionalReleases = [
  {
    // Agent review recorded in docs/archive/evidence/traditional-hsk-1-6-v3-review.md.
    version: 'hsk-1-6-v3',
    approval: {
      reviewer: 'ai-agent',
      reviewedAt: '2026-12-28T12:00:00Z',
      compilerVersion: 1,
      candidateHash:
        'cd8b47b0258dccd3c8604fbb075e010b909f60ecd985ceedff4bbb2888db2ba1',
      reportHash:
        'ee4582bd844f6d140f53846863bea39902f0a954ae16b4700a082bb65071d9fd',
      parentHash: null,
      expectedActiveReleaseId: null,
      activate: true,
    },
  },
] as const;
