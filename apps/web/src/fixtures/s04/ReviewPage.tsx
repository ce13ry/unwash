import { useEffect, useRef, useState } from 'react';
import {
  AudioControl,
  Card,
  CharacterDisplay,
  PageShell,
  Pronunciation,
  WritingGrid,
} from '../../design/primitives';
import hansCharacters from '../../../../../curriculum/releases/mandarin-simplified/s04-transit-v1/characters.json';
import hantCharacters from '../../../../../curriculum/releases/mandarin-traditional/s04-transit-v1/characters.json';
import hansReadings from '../../../../../curriculum/releases/mandarin-simplified/s04-transit-v1/readings.json';
import hantReadings from '../../../../../curriculum/releases/mandarin-traditional/s04-transit-v1/readings.json';
import hansCompounds from '../../../../../curriculum/releases/mandarin-simplified/s04-transit-v1/compounds.json';
import hantCompounds from '../../../../../curriculum/releases/mandarin-traditional/s04-transit-v1/compounds.json';
import hansSentences from '../../../../../curriculum/releases/mandarin-simplified/s04-transit-v1/sentences.json';
import hantSentences from '../../../../../curriculum/releases/mandarin-traditional/s04-transit-v1/sentences.json';
import hansWeek from '../../../../../curriculum/releases/mandarin-simplified/s04-transit-v1/week.json';
import hantWeek from '../../../../../curriculum/releases/mandarin-traditional/s04-transit-v1/week.json';
import hansPlacement from '../../../../../curriculum/releases/mandarin-simplified/s04-transit-v1/placement.json';
import hantPlacement from '../../../../../curriculum/releases/mandarin-traditional/s04-transit-v1/placement.json';
import hansAudio from '../../../../../curriculum/releases/mandarin-simplified/s04-transit-v1/audio.json';
import hantAudio from '../../../../../curriculum/releases/mandarin-traditional/s04-transit-v1/audio.json';
import './review.css';

type Script = 'simplified' | 'traditional';
type System = 'pinyin' | 'zhuyin';
type Reading = {
  id: string;
  characterId: string;
  numbered: string;
  pinyin: string;
  zhuyin: string;
  audioId: string | null;
  sense: string;
};
type Asset = {
  id: string;
  key: string;
  originUrl?: string;
  attribution?: string;
  review: { status: string };
  contextualOverride?: string;
};
const tracks = {
  simplified: {
    characters: hansCharacters,
    readings: hansReadings as Reading[],
    compounds: hansCompounds,
    sentences: hansSentences,
    week: hansWeek,
    placement: hansPlacement,
    audio: hansAudio as Asset[],
  },
  traditional: {
    characters: hantCharacters,
    readings: hantReadings as Reading[],
    compounds: hantCompounds,
    sentences: hantSentences,
    week: hantWeek,
    placement: hantPlacement,
    audio: hantAudio as Asset[],
  },
};
const audioUrls = import.meta.glob<string>(
  '../../../../../curriculum/media/pronunciation/sha256/*.mp3',
  { query: '?url', import: 'default' },
);
const titleCase = (value: string) => value[0]?.toUpperCase() + value.slice(1);

function ReviewAudio({
  asset,
  label,
}: {
  asset: Asset | undefined;
  label: string;
}) {
  const player = useRef<HTMLAudioElement | null>(null);
  const attempt = useRef<symbol | null>(null);
  const [status, setStatus] = useState<
    'ready' | 'loading' | 'playing' | 'unavailable'
  >('ready');
  useEffect(
    () => () => {
      attempt.current = null;
      player.current?.pause();
      player.current = null;
    },
    [],
  );
  const loadUrl =
    asset && audioUrls['../../../../../curriculum/media/' + asset.key];
  async function play() {
    if (!loadUrl || attempt.current) return;
    const request = Symbol();
    attempt.current = request;
    setStatus('loading');
    function finish(next: 'ready' | 'unavailable') {
      if (attempt.current !== request) return;
      attempt.current = null;
      player.current = null;
      setStatus(next);
    }
    try {
      const url = await loadUrl();
      if (attempt.current !== request) return;
      const clip = new Audio(url);
      player.current = clip;
      clip.onended = () => finish('ready');
      clip.onerror = () => finish('unavailable');
      await clip.play();
      if (attempt.current === request) setStatus('playing');
    } catch {
      finish('unavailable');
    }
  }
  return (
    <div className="review-audio">
      <AudioControl
        label={label}
        status={loadUrl ? status : 'unavailable'}
        onPlay={() => void play()}
      />
      {asset && (
        <small>
          {asset.review.status === 'approved'
            ? 'Approved'
            : 'Needs listening review'}
          {asset.contextualOverride && <> · In context</>}
          {asset.originUrl && (
            <>
              {' '}
              · <a href={asset.originUrl}>Recording source</a>
            </>
          )}
          {asset.attribution && <> · {asset.attribution}</>}
        </small>
      )}
    </div>
  );
}

export function ReviewPage() {
  const [script, setScript] = useState<Script>('simplified');
  const [system, setSystem] = useState<System>('pinyin');
  const [section, setSection] = useState('monday');
  const [shown, setShown] = useState<string[]>([]);
  const [selectedOccurrences, setSelectedOccurrences] = useState<string[]>([]);
  const track = tracks[script];
  const day = track.week.weekdays.find((row) => row.day === section);
  const lang = script === 'traditional' ? 'zh-Hant' : 'zh-Hans';
  const characterById = new Map(track.characters.map((row) => [row.id, row]));
  const readingById = new Map(track.readings.map((row) => [row.id, row]));
  const assetById = new Map(track.audio.map((row) => [row.id, row]));
  const ordinary = day?.characterIds ?? [];
  const pronunciationExamples = ['han-884c', 'han-7684', 'han-8eca'];
  const characterIds =
    section === 'pronunciation' ? pronunciationExamples : ordinary;

  return (
    <PageShell
      title="Curriculum review"
      className="review-shell"
      afterTitle={<a href="/s04-audio-comparison.html">Compare recordings</a>}
    >
      <div className="review-controls">
        <label>
          Track
          <select
            aria-label="Track"
            value={script}
            onChange={(event) => {
              setScript(event.target.value as Script);
              setSelectedOccurrences([]);
            }}
          >
            <option value="simplified">Simplified</option>
            <option value="traditional">Traditional</option>
          </select>
        </label>
        <label>
          Pronunciation
          <select
            aria-label="Pronunciation"
            value={system}
            onChange={(event) => setSystem(event.target.value as System)}
          >
            <option value="pinyin">Pinyin</option>
            <option value="zhuyin">Zhuyin</option>
          </select>
        </label>
        <label>
          Review section
          <select
            aria-label="Review section"
            value={section}
            onChange={(event) => {
              setSection(event.target.value);
              setShown([]);
              setSelectedOccurrences([]);
            }}
          >
            {track.week.weekdays.map((row) => (
              <option key={row.day} value={row.day}>
                {titleCase(row.day)}
              </option>
            ))}
            <option value="sunday">Sunday review</option>
            <option value="empty">Empty Sunday</option>
            <option value="placement">Placement samples</option>
            <option value="pronunciation">Pronunciation examples</option>
            <option value="recordings">All recordings</option>
          </select>
        </label>
      </div>
      {characterIds.map((id) => {
        const character = characterById.get(id)!;
        const readings =
          section === 'pronunciation'
            ? track.readings.filter((reading) => reading.characterId === id)
            : [readingById.get(character.primaryReadingId)!];
        const compounds = track.compounds
          .flatMap((item) => {
            const card = item.cards.find((card) => card.characterId === id);
            return card ? [{ item, order: card.order }] : [];
          })
          .sort((a, b) => a.order - b.order);
        return (
          <Card key={id} headingId={'character-' + id} className="review-card">
            <div className="review-character">
              <WritingGrid>
                <CharacterDisplay
                  text={character.glyph}
                  size="display"
                  script={script}
                />
              </WritingGrid>
              <div>
                <h2 id={'character-' + id}>{character.gloss}</h2>
                <p className="review-level">HSK {character.coverage.hskBand}</p>
                {readings.map((reading) => (
                  <div key={reading.id} className="review-reading">
                    <Pronunciation system={system} text={reading[system]} />
                    <ReviewAudio
                      key={script + reading.id}
                      label={
                        'Play pronunciation of ' +
                        character.glyph +
                        ' ' +
                        reading.pinyin
                      }
                      asset={
                        reading.audioId
                          ? assetById.get(reading.audioId)
                          : undefined
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
            <ul className="review-compounds">
              {compounds.map(({ item }) => (
                <li key={item.id}>
                  <CharacterDisplay script={script} text={item.text} />{' '}
                  <Pronunciation system={system} text={item[system]} />{' '}
                  <span>{item.gloss}</span>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
      {day && (
        <Card headingId="reading-lines" className="review-card">
          <h2 id="reading-lines">Read in context</h2>
          <ul className="review-lines" lang={lang}>
            {day.sentenceIds.map((id) => (
              <li key={id}>
                {track.sentences.find((row) => row.id === id)?.text}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {section === 'placement' && (
        <Card headingId="placement-review" className="review-card">
          <h2 id="placement-review">Placement samples</h2>
          <ol>
            {track.placement.map((row) => {
              const sentence =
                'sentenceId' in row
                  ? track.sentences.find((item) => item.id === row.sentenceId)
                  : undefined;
              const spans = new Map(
                sentence?.spans.map((span) => [span.start, span]),
              );
              return (
                <li key={row.id}>
                  <p>{row.prompt}</p>
                  {'options' in row && (
                    <ul>
                      {row.options?.map((option) => (
                        <li key={option.id}>{option.label}</li>
                      ))}
                    </ul>
                  )}
                  {sentence && (
                    <p className="review-lines" lang={lang}>
                      {[...sentence.text].map((point, index) => {
                        const key = row.id + '-' + index;
                        return spans.has(index) ? (
                          <button
                            type="button"
                            key={key}
                            className="review-span"
                            aria-pressed={selectedOccurrences.includes(key)}
                            onClick={() =>
                              setSelectedOccurrences((current) =>
                                current.includes(key)
                                  ? current.filter((id) => id !== key)
                                  : [...current, key],
                              )
                            }
                          >
                            {point}
                          </button>
                        ) : (
                          point
                        );
                      })}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </Card>
      )}
      {section === 'recordings' && (
        <Card headingId="recording-review" className="review-card">
          <h2 id="recording-review">All recordings</h2>
          <ol className="review-recordings">
            {track.audio.map((asset) => {
              const uses = track.readings.filter(
                (reading) => reading.audioId === asset.id,
              );
              const representative = uses[0];
              if (!representative) return null;
              const glyphs = uses
                .map((reading) => characterById.get(reading.characterId)!.glyph)
                .join('、');
              return (
                <li key={asset.id}>
                  <div>
                    <CharacterDisplay script={script} text={glyphs} />{' '}
                    <Pronunciation
                      system={system}
                      text={representative[system]}
                    />
                  </div>
                  <ReviewAudio
                    key={script + asset.id}
                    label={
                      'Play pronunciation of ' +
                      glyphs +
                      ' ' +
                      representative.pinyin
                    }
                    asset={asset}
                  />
                </li>
              );
            })}
          </ol>
        </Card>
      )}
      {(section === 'sunday' || section === 'empty') && (
        <Card headingId="sunday-review" className="review-card">
          <h2 id="sunday-review">Sunday review</h2>
          {section === 'empty' ? (
            <p>There are no new characters to review this week.</p>
          ) : (
            <ul className="review-sunday">
              {track.week.sunday.expectedCharacterIds.map((id) => {
                const character = characterById.get(id)!;
                const reading = readingById.get(character.primaryReadingId)!;
                const open = shown.includes(id);
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() =>
                        setShown((current) =>
                          open
                            ? current.filter((item) => item !== id)
                            : [...current, id],
                        )
                      }
                    >
                      <CharacterDisplay
                        script={script}
                        text={character.glyph}
                      />
                    </button>
                    {open && (
                      <div>
                        <Pronunciation system={system} text={reading[system]} />{' '}
                        {character.gloss}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </PageShell>
  );
}
