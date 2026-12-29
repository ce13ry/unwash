import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AudioControl,
  Button,
  Card,
  CharacterDisplay,
  PageShell,
  ProgressIndicator,
  Pronunciation,
  WritingGrid,
} from './primitives';

afterEach(cleanup);

describe('design primitives', () => {
  it('uses button semantics and keeps feedback labels independent of their marks', () => {
    const onClick = vi.fn();
    render(
      <>
        <Button variant="positive" onClick={onClick}>
          Got it
        </Button>
        <Button variant="missed">Missed</Button>
        <Button disabled onClick={onClick}>
          Disabled
        </Button>
      </>,
    );
    const positive = screen.getByRole('button', { name: 'Got it' });
    expect(positive).toHaveAttribute('type', 'button');
    fireEvent.click(positive);
    fireEvent.click(screen.getByRole('button', { name: 'Disabled' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(within(positive).getByText('✓')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(
      within(screen.getByRole('button', { name: 'Missed' })).getByText('×'),
    ).toHaveAttribute('aria-hidden', 'true');
  });

  it('calls audio only on deliberate activation when ready and retains the same button on status changes', () => {
    const onPlay = vi.fn();
    const { rerender } = render(<AudioControl onPlay={onPlay} />);
    const button = screen.getByRole('button', { name: 'Play pronunciation' });
    expect(onPlay).not.toHaveBeenCalled();
    button.focus();
    fireEvent.click(button);
    expect(onPlay).toHaveBeenCalledTimes(1);

    for (const [status, message] of [
      ['loading', 'Loading pronunciation…'],
      ['playing', 'Playing pronunciation…'],
      ['unavailable', 'Pronunciation audio is unavailable.'],
    ] as const) {
      rerender(<AudioControl onPlay={onPlay} status={status} />);
      expect(button).toHaveFocus();
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).toHaveAccessibleDescription(message);
      fireEvent.click(button);
      expect(onPlay).toHaveBeenCalledTimes(1);
    }
  });

  it.each([0, 1, 10])(
    'exposes a named native progress value of %i',
    (value) => {
      render(
        <ProgressIndicator
          label="Lesson progress"
          value={value}
          max={10}
          valueText={`Card ${value} of 10`}
        />,
      );
      expect(
        screen.getByRole('progressbar', { name: 'Lesson progress' }),
      ).toHaveAttribute('value', `${value}`);
      expect(screen.getByRole('progressbar')).toHaveAttribute('max', '10');
      expect(screen.getByRole('progressbar')).toHaveAttribute(
        'aria-valuetext',
        `Card ${value} of 10`,
      );
    },
  );

  it.each([
    [0, 300, '0%'],
    [1, 300, '<1%'],
    [150, 300, '50%'],
    [299, 300, '99%'],
    [300, 300, '100%'],
  ])('shows %i of %i as %s inside the bar', (value, max, percent) => {
    render(
      <ProgressIndicator
        label="Progress"
        value={value}
        max={max}
        showPercent
      />,
    );
    expect(screen.getByText(percent)).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows no percent by default', () => {
    render(<ProgressIndicator label="Progress" value={1} max={2} />);
    expect(screen.queryByText('50%')).not.toBeInTheDocument();
  });

  it('labels the shell and card, hides decoration and keeps pronunciation independent of script', () => {
    const { container } = render(
      <PageShell title="Today's Lesson">
        <Card headingId="gloss">
          <h2 id="gloss">Han Chinese</h2>
          <WritingGrid>
            <CharacterDisplay script="traditional" text="漢" size="display" />
          </WritingGrid>
          <Pronunciation system="pinyin" text={'nu\u0308\u030c'} />
          <CharacterDisplay script="simplified" text="汉" />
          <Pronunciation system="zhuyin" text="ㄏㄢˋ" />
        </Card>
      </PageShell>,
    );
    const main = screen.getByRole('main');
    expect(
      within(main).getByRole('heading', { name: "Today's Lesson", level: 1 }),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole('region', { name: 'Han Chinese' }),
    ).toBeInTheDocument();
    expect(container.querySelector('.design-grid-lines')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.getByText('漢')).toHaveAttribute('lang', 'zh-Hant-TW');
    expect(screen.getByText('nǚ')).toHaveAttribute('lang', 'zh-Latn-pinyin');
    expect(screen.getByText('汉')).toHaveAttribute('lang', 'zh-Hans');
    expect(screen.getByText('ㄏㄢˋ').closest('[lang]')).toHaveAttribute(
      'lang',
      'zh-Bopo',
    );
  });
});
