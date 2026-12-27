const TEETH = 8;

/** A solid gear. The button that holds it needs its own accessible name. */
export function GearIcon() {
  return (
    <svg
      className="gear-icon"
      viewBox="-11 -11 22 22"
      aria-hidden="true"
      focusable="false"
    >
      <circle r="5.75" fill="none" stroke="currentColor" strokeWidth="4.5" />
      {Array.from({ length: TEETH }, (_, index) => (
        <rect
          key={index}
          x="-2"
          y="-11"
          width="4"
          height="4.5"
          rx="1"
          fill="currentColor"
          transform={`rotate(${(index * 360) / TEETH})`}
        />
      ))}
    </svg>
  );
}
