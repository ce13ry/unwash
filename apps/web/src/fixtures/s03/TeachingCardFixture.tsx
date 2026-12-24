import { useState } from 'react';
import {
  AudioControl,
  Button,
  Card,
  CharacterDisplay,
  PageShell,
  ProgressIndicator,
  Pronunciation,
  WritingGrid,
} from '../../design/primitives';
import { teachingCards, type FixtureCase } from './fixtures';

export function TeachingCardFixture({
  fixtureCase,
}: {
  fixtureCase: FixtureCase;
}) {
  const { script, system, character, reading, gloss, compounds } =
    teachingCards[fixtureCase];
  const [action, setAction] = useState('');
  const [sampleAction, setSampleAction] = useState('');

  return (
    <PageShell
      title="Today's Lesson"
      className="fixture-shell"
      header={
        <a className="fixture-link fixture-home" href="#fixture-cases">
          Home
        </a>
      }
      afterTitle={
        <ProgressIndicator
          label="Lesson progress"
          value={1}
          max={10}
          valueText="Card 1 of 10"
        />
      }
    >
      <Card className="fixture-lesson" headingId="character-gloss">
        <div className="fixture-pronunciation-row">
          <div className="fixture-featured-reading">
            <Pronunciation system={system} text={reading} />
          </div>
          <AudioControl
            onPlay={() => setAction('Pronunciation requested in the fixture.')}
          />
        </div>
        <WritingGrid>
          <CharacterDisplay text={character} script={script} size="display" />
        </WritingGrid>
        <h2 className="fixture-gloss" id="character-gloss">
          {gloss}
        </h2>
        <div className="fixture-compounds">
          <h3>Common words</h3>
          <ul>
            {compounds.map((compound) => (
              <li key={compound.text}>
                <div className="fixture-compound-reading">
                  <CharacterDisplay text={compound.text} script={script} />
                  <Pronunciation system={system} text={compound.reading} />
                </div>
                <span>{compound.gloss}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="fixture-actions">
          <Button onClick={() => setAction('Next selected in the fixture.')}>
            Next
          </Button>
          <button
            type="button"
            className="fixture-text-action"
            onClick={() => setAction('Already Know selected in the fixture.')}
          >
            I Already Know This Character
          </button>
          <span className="fixture-action-status" role="status">
            {action}
          </span>
        </div>
      </Card>

      <nav id="fixture-cases" aria-labelledby="fixture-case-heading">
        <h2 id="fixture-case-heading">Fixture cases</h2>
        <ul className="fixture-case-list">
          {Object.entries(teachingCards).map(([key, entry]) => (
            <li key={key}>
              <a
                className="fixture-link"
                href={`?case=${key}`}
                aria-current={key === fixtureCase ? 'page' : undefined}
              >
                {entry.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <Card className="fixture-samples" headingId="fixture-sample-heading">
        <h2 id="fixture-sample-heading">Component samples</h2>
        <div className="fixture-sample-feedback">
          <Button
            variant="positive"
            onClick={() => setSampleAction('Got it selected in the fixture.')}
          >
            Got it
          </Button>
          <Button
            variant="missed"
            onClick={() => setSampleAction('Missed selected in the fixture.')}
          >
            Missed
          </Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
          <span className="fixture-unknown">
            <span className="fixture-unknown-character">
              <CharacterDisplay text={character} script={script} />
            </span>{' '}
            Unknown
          </span>
          <span className="fixture-action-status" role="status">
            {sampleAction}
          </span>
        </div>
        <div className="fixture-sample-audio">
          {(['loading', 'playing', 'unavailable'] as const).map((status) => (
            <AudioControl
              key={status}
              status={status}
              onPlay={() =>
                setSampleAction('Pronunciation requested in the fixture.')
              }
            />
          ))}
        </div>
        <div className="fixture-sample-type">
          <p>
            Simplified glyph <CharacterDisplay text="骨" script="simplified" />
          </p>
          <p>
            Traditional glyph{' '}
            <CharacterDisplay text="骨" script="traditional" />
          </p>
          <p>
            Pinyin <Pronunciation system="pinyin" text="nǚ · ǖ ǘ ǚ ǜ" />
          </p>
          <p>
            Zhuyin <CharacterDisplay text="媽媽" script="traditional" />{' '}
            <Pronunciation system="zhuyin" text="ㄇㄚ ˙ㄇㄚ" />
          </p>
        </div>
      </Card>
    </PageShell>
  );
}
