import {
  Fragment,
  useId,
  type ComponentPropsWithRef,
  type ReactNode,
} from 'react';
import './tokens.css';
import './primitives.css';

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'positive' | 'missed';
};

export function Button({
  variant = 'primary',
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={['design-button', `design-button--${variant}`, className]
        .filter(Boolean)
        .join(' ')}
    >
      {variant === 'positive' && <span aria-hidden="true">✓</span>}
      {variant === 'missed' && <span aria-hidden="true">×</span>}
      {children}
    </button>
  );
}

export function Card({
  children,
  headingId,
  className,
}: {
  children: ReactNode;
  headingId?: string;
  className?: string;
}) {
  const Container = headingId ? 'section' : 'div';
  return (
    <Container
      aria-labelledby={headingId}
      className={['design-card', className].filter(Boolean).join(' ')}
    >
      {children}
    </Container>
  );
}

export function WritingGrid({ children }: { children: ReactNode }) {
  return (
    <span className="design-grid">
      <span className="design-grid-lines" aria-hidden="true" />
      {children}
    </span>
  );
}

export function CharacterDisplay({
  text,
  script,
  size = 'inline',
}: {
  text: string;
  script: 'simplified' | 'traditional';
  size?: 'inline' | 'display';
}) {
  return (
    <span
      className={`design-han design-han--${size}`}
      lang={script === 'simplified' ? 'zh-Hans' : 'zh-Hant-TW'}
    >
      {text}
    </span>
  );
}

export function Pronunciation({
  system,
  text,
}: {
  system: 'pinyin' | 'zhuyin';
  text: string;
}) {
  const reading = text.normalize('NFC');
  return (
    <span
      className="design-pronunciation"
      lang={system === 'pinyin' ? 'zh-Latn-pinyin' : 'zh-Bopo'}
    >
      {system === 'zhuyin'
        ? reading
            .split(/(\s+)/u)
            .map((part, index) => (
              <Fragment key={index}>
                {part.trim() ? (
                  <span className="design-zhuyin-syllable">{part}</span>
                ) : (
                  part
                )}
              </Fragment>
            ))
        : reading}
    </span>
  );
}

const audioStatusText = {
  ready: '',
  loading: 'Loading pronunciation…',
  playing: 'Playing pronunciation…',
  unavailable: 'Pronunciation audio is unavailable.',
};

export function AudioControl({
  onPlay,
  status = 'ready',
  label = 'Play pronunciation',
  reading,
}: {
  onPlay: () => void;
  status?: keyof typeof audioStatusText;
  label?: string;
  reading?: ReactNode;
}) {
  const statusId = useId();
  const ready = status === 'ready';

  const playButton = (
    <Button
      variant="secondary"
      aria-label={label}
      aria-disabled={!ready || undefined}
      aria-describedby={ready ? undefined : statusId}
      onClick={ready ? onPlay : undefined}
    >
      <span className="design-speaker" aria-hidden="true" />
      {reading === undefined && <span>Play pronunciation</span>}
    </Button>
  );

  return (
    <div className="design-audio">
      {reading === undefined ? (
        playButton
      ) : (
        <div className="design-audio-pill">
          {reading}
          {playButton}
        </div>
      )}
      <span id={statusId} className="design-audio-status" role="status">
        {audioStatusText[status]}
      </span>
    </div>
  );
}

export function ProgressIndicator({
  value,
  max,
  label,
  valueText,
}: {
  value: number;
  max: number;
  label: string;
  valueText?: string;
}) {
  return (
    <div className="design-progress">
      <span aria-hidden="true">{valueText ?? `${value} of ${max}`}</span>
      <progress
        aria-label={label}
        aria-valuetext={valueText}
        value={value}
        max={max}
      />
    </div>
  );
}

export function PageShell({
  title,
  header,
  afterTitle,
  children,
  className,
}: {
  title: string;
  header?: ReactNode;
  afterTitle?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      className={['unwash-design', 'design-shell', className]
        .filter(Boolean)
        .join(' ')}
    >
      <header className="design-shell-header">
        {header}
        <h1>{title}</h1>
        {afterTitle}
      </header>
      {children}
    </main>
  );
}
