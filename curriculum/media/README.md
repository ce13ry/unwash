# Openly licensed Mandarin review recordings

The S04 release uses Wei Gao's Shtooka recordings wherever the transcript and numbered Pinyin match exactly. Audio-CMN supplies the remaining readings. The filename is the final encoded file's SHA-256. The two track manifests record the reading, source, duration, hash and approval status. The candidate for light 李 uses the whole word 行李 so the reviewer can judge the final syllable in context.

Wei Gao's clips are from **Base Audio Libre de Mots Chinois**, Wei Gao and Nicolas Vion, 2006, under [CC BY 2.0 France](https://creativecommons.org/licenses/by/2.0/fr/). Each manifest records the archive entry, original FLAC hash and MP3 processing. The conversion preserves the full recording, adjusts playback levels and applies light noise reduction where the measured background warrants it. [Shtooka project description](https://fsi-languages.yojik.eu/oldshtooka/Collection%20audio%20libre%20de%20mots%20chinois%20-%20le%20Projet%20Shtooka.html), [archive provenance](https://github.com/trevorld/mandarin_audio_utilities/blob/master/cc_README.rst#base-audo-libre-de-mots-chinois-shtooka-balm-hsk1).

- Isolated syllables are from **Audio-CMN**, Chen Wang and Hugo Pierre Lopez, 2015. [Pinned source](https://github.com/hugolpz/audio-cmn/tree/3b48e380c5eb5d23c1d3d815d52c182a812c81c8/64k/syllabs)
- Character and contextual clips are from **Audio-CMN**, Yue Tan, Nicolas Vion and Hugo Pierre Lopez, 2015. These recordings originated with the Shtooka Project. [Pinned source](https://github.com/hugolpz/audio-cmn/tree/3b48e380c5eb5d23c1d3d815d52c182a812c81c8/64k/hsk), [Shtooka collection notes](https://commons.wikimedia.org/wiki/Commons:Shtooka)

The Audio-CMN maintainer lists [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/) for the distributed recordings and gives the requested credits in its [license section](https://github.com/hugolpz/audio-cmn/tree/3b48e380c5eb5d23c1d3d815d52c182a812c81c8#license). The retained fallback files use the published Audio-CMN bytes. Keep credits, source and license accessible with delivered files. Use the applicable ShareAlike terms if adapting a fallback recording.

The project owner approved the 65 selected files on 2026-12-24. For any replacement, record a real reviewer decision against each final hash and intended use before release. Retain earlier clips in the review trail so replacements can be compared.

## HSK 1–6 recordings

The `hsk-1-6-v1` release uses the same two credited collections. Wei Gao's single-character recordings come first and also serve other characters with the same syllable and tone. Audio-CMN syllables fill the gaps. Nobody has listened to the new clips. The AI agent checked only their files and labels, and marks them `ai-agent-file-check-not-listened`. The owner decided on 2026-12-27 that they need no human review. The [listening page](../../docs/runbooks/p5-hand-testing.md#review-the-recordings) saves decisions in `pronunciation/reviews.json`, keyed by clip hash and the readings each approval covers.
