export type ReadingSpan = {
  start: number;
  end: number;
  characterId: string;
  selectable: boolean;
};
export type ReadingSentence = {
  id: string;
  text: string;
  spans: ReadingSpan[];
};
type ReadingSegment = { start: number; text: string; span?: ReadingSpan };

export function readingSegments({ text, spans }: ReadingSentence) {
  // Published offsets count Unicode code points, rather than UTF-16 units.
  const points = Array.from(text);
  const segments: ReadingSegment[] = [];
  let offset = 0;
  for (const span of spans) {
    if (span.start > offset) {
      segments.push({
        start: offset,
        text: points.slice(offset, span.start).join(''),
      });
    }
    segments.push({
      start: span.start,
      text: points.slice(span.start, span.end).join(''),
      span,
    });
    offset = span.end;
  }
  if (offset < points.length)
    segments.push({ start: offset, text: points.slice(offset).join('') });
  return segments;
}

export function readingGroups(sentence: ReadingSentence) {
  const groups: ReadingSegment[][] = [];
  for (const segment of readingSegments(sentence)) {
    const previous = groups.at(-1);
    // An inline button creates a break opportunity where Han punctuation
    // would normally stay with the preceding character.
    if (
      previous &&
      !segment.span &&
      /^[\p{Pe}\p{Pf}，。！？、；：…]+$/u.test(segment.text)
    ) {
      previous.push(segment);
    } else {
      groups.push([segment]);
    }
  }
  return groups;
}
