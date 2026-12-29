import { useEffect } from 'react';
import type { Track } from './api';

/** Cards to prepare in a deck that can be too long to load at once. */
export const upcomingCards = 10;

const loadTraditionalRules = () =>
  import('@fontsource/noto-serif-tc/600.css').catch(() => undefined);

/**
 * The Simplified font's rules load with the app. The Traditional ones are only
 * fetched for a learner on that track, so nobody else pays for them.
 */
export function useTrackFont(track: Track | null | undefined) {
  useEffect(() => {
    if (track === 'mandarin-traditional') void loadTraditionalRules();
  }, [track]);
}

/**
 * Loads the font for characters before they appear. Each font comes in about
 * 100 files that browsers otherwise fetch when a character is first shown, so
 * a new card would flash in a system font.
 */
export function useCharacterFonts(text: string, track: Track | undefined) {
  useEffect(() => {
    if (!text || !track) return;
    const load = (family: string) => {
      if (!('fonts' in document)) return;
      // A failed load leaves the system font, as it does without preloading.
      document.fonts.load(`1em "${family}"`, text).catch(() => undefined);
    };
    if (track === 'mandarin-simplified') load('Noto Serif SC');
    else void loadTraditionalRules().then(() => load('Noto Serif TC'));
  }, [text, track]);
}
