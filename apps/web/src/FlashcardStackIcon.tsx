const CARD = { width: 16, height: 22 };
const FAN = { degrees: 8, offset: 3, drop: 0.7 };

/** A fanned stack of flashcards; the text beside it carries the meaning. */
export function FlashcardStackIcon({ cards }: { cards: number }) {
  const last = cards - 1;
  const angle = (last * FAN.degrees * Math.PI) / 180;
  const left = -CARD.width / 2 - 1;
  const right =
    last * FAN.offset +
    (CARD.width / 2) * Math.cos(angle) +
    CARD.height * Math.sin(angle) +
    1;

  // The fixed viewBox height keeps cards the same size in every stack.
  return (
    <svg
      className="flashcard-stack-icon"
      viewBox={`${left} -24 ${Math.ceil(right - left)} 33`}
      aria-hidden="true"
      focusable="false"
    >
      {Array.from({ length: cards }, (_, index) => {
        // Draw the back card first so the upright front card ends up on top.
        const position = last - index;
        return (
          <rect
            key={position}
            x={-CARD.width / 2}
            y={-CARD.height}
            width={CARD.width}
            height={CARD.height}
            rx="2.5"
            transform={`translate(${position * FAN.offset} ${position * FAN.drop}) rotate(${position * FAN.degrees})`}
          />
        );
      })}
    </svg>
  );
}
