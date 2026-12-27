export function isReadingGoalsPreview() {
  return (
    import.meta.env.DEV &&
    import.meta.env.VITE_UNWASH_READING_GOALS_PREVIEW === '1' &&
    sessionStorage.getItem('unwash.reading-goals-preview') === '1'
  );
}
