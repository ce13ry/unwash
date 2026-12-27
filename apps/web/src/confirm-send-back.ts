export function confirmSendBack(glyph: string, timing = '') {
  return window.confirm(
    `Send ${glyph} back to To-Learn? You will learn it again in an upcoming lesson.${timing}`,
  );
}
