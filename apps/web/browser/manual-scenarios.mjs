import { setSession } from './p1-clerk-fixture.mjs';

const { document, location, URLSearchParams, fetch } = globalThis;
const buttons = [...document.querySelectorAll('button[data-scenario]')];
const status = document.querySelector('[role="status"]');
const issue = document.querySelector('[role="alert"]');
if (import.meta.env.VITE_UNWASH_READING_GOALS_PREVIEW === '1') {
  document.querySelector('#reading-goals-preview').hidden = false;
  if (import.meta.env.VITE_UNWASH_HSK_PREVIEW === '1') {
    document.querySelector('#listening-link').hidden =
      import.meta.env.VITE_UNWASH_LISTENING !== '1';
    document.querySelector('#reading-goals-preview strong').textContent =
      'Explore HSK 1–6';
    document.querySelector('#reading-goals-preview span').textContent =
      'Sample · local preview. Choose a starting level and learn through familiar spoken words.';
  }
  document.querySelector('#family-meals-preview').hidden = false;
  const review = document.querySelector('#reading-goals-review');
  review.hidden = false;
  review.addEventListener('toggle', async () => {
    if (!review.open || review.dataset.loaded) return;
    review.dataset.loaded = '1';
    try {
      const [
        { default: readings },
        { default: characters },
        { default: audio },
        { default: sentences },
      ] = await Promise.all([
        import('../../../curriculum/releases/mandarin-simplified/reading-goals-preview-v1/readings.json'),
        import('../../../curriculum/releases/mandarin-simplified/reading-goals-preview-v1/characters.json'),
        import('../../../curriculum/releases/mandarin-simplified/reading-goals-preview-v1/audio.json'),
        import('../../../curriculum/releases/mandarin-simplified/reading-goals-preview-v1/sentences.json'),
      ]);
      const glyphs = new Map(characters.map(({ id, glyph }) => [id, glyph]));
      const candidates = new Map(
        audio
          .filter(({ review }) => review.status === 'pending')
          .map((asset) => [asset.id, asset]),
      );
      for (const reading of readings.filter(({ audioId }) =>
        candidates.has(audioId),
      )) {
        const asset = candidates.get(reading.audioId);
        const item = document.createElement('p');
        const label = document.createElement('span');
        label.lang = 'zh-Hans';
        label.textContent = glyphs.get(reading.characterId);
        const clip = document.createElement('audio');
        clip.controls = true;
        clip.preload = 'none';
        clip.style.display = 'block';
        clip.style.maxWidth = '100%';
        clip.setAttribute('aria-label', reading.pinyin);
        clip.src = import.meta.env.VITE_UNWASH_PREVIEW_MEDIA + asset.key;
        const source = document.createElement('a');
        source.href = asset.originUrl;
        source.textContent = asset.attribution;
        item.append(label, ' ' + reading.pinyin, clip, source);
        review.append(item);
      }
      const passages = document.createElement('ol');
      passages.lang = 'zh-Hans';
      for (const sentence of sentences.filter(({ id }) =>
        id.startsWith('sample-'),
      )) {
        const item = document.createElement('li');
        item.textContent = sentence.text;
        passages.append(item);
      }
      review.append(passages);
    } catch {
      delete review.dataset.loaded;
      issue.textContent =
        'Review material could not load. Close and reopen it to try again.';
    }
  });
}

for (const button of buttons) {
  button.addEventListener('click', async () => {
    for (const option of buttons) option.disabled = true;
    issue.textContent = '';
    status.textContent = 'Preparing your test account…';
    try {
      const query = new URLSearchParams({ scenario: button.dataset.scenario });
      const response = await fetch('/api/__fixtures/scenario?' + query, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Scenario setup failed.');
      const { subject, destination } = await response.json();
      setSession(subject);
      if (['reading-goals', 'family-meals'].includes(button.dataset.scenario))
        globalThis.sessionStorage.setItem('unwash.reading-goals-preview', '1');
      else globalThis.sessionStorage.removeItem('unwash.reading-goals-preview');
      location.assign(destination);
    } catch {
      status.textContent = '';
      issue.textContent = 'The scenario could not open. Try again.';
      for (const option of buttons) option.disabled = false;
      button.focus();
    }
  });
}

globalThis.addEventListener('pageshow', () => {
  status.textContent = '';
  for (const button of buttons) button.disabled = false;
});
