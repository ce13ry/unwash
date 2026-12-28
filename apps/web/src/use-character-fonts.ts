import { useEffect } from 'react';
import type { Track } from './api';

/** Cards to prepare in a deck that can be too long to load at once. */
export const upcomingCards = 10;

/**
 * Loads the font for characters before they appear. The Simplified font comes
 * in about 100 files that browsers otherwise fetch when a character is first
 * shown, so a new card would flash in a system font. Traditional uses system
 * fonts only.
 */
export function useCharacterFonts(text: string, track: Track | undefined) {
  useEffect(() => {
    if (!text || track !== 'mandarin-simplified' || !('fonts' in document))
      return;
    // A failed load leaves the system font, as it does without preloading.
    document.fonts.load('1em "Noto Serif SC"', text).catch(() => undefined);
  }, [text, track]);
}
