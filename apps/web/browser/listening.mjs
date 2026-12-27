const { document, fetch, localStorage, Audio } = globalThis;
const endpoint = '/api/__fixtures/listening';
const at = (id) => document.querySelector('#' + id);
const speakers = { 'wei-gao': 'Wei Gao', 'chen-wang': 'Audio-CMN' };
const states = {
  pending: 'Not reviewed yet',
  approved: 'Approved',
  rejected: 'Rejected',
};
let clips = [];
let queue = [];
let position = 0;
let saving = false;
let player;
const heard = new Set();

at('reviewer').value = localStorage.getItem('unwash.reviewer') ?? '';

function levelClips() {
  const level = Number(at('level').value);
  return clips.filter((clip) => clip.level === level);
}

function rebuild() {
  queue = levelClips().filter(
    ({ status }) => at('show').value === 'all' || status === 'pending',
  );
  position = 0;
  render();
}

function render() {
  const inLevel = levelClips();
  const reviewed = inLevel.filter(({ status }) => status !== 'pending').length;
  at('progress').max = Math.max(1, inLevel.length);
  at('progress').value = reviewed;
  at('count').textContent =
    `${reviewed} of ${inLevel.length} recordings reviewed at HSK ${at('level').value}` +
    (position < queue.length ? '' : '. Nothing left in this list.');
  const clip = queue[position];
  at('clip').hidden = !clip;
  if (!clip) return;
  at('pinyin').textContent = clip.pinyin;
  at('state').textContent =
    `${states[clip.status]} · ${speakers[clip.speaker] ?? clip.speaker}`;
  at('uses').replaceChildren(
    ...clip.uses.map(({ glyph, sense, level }) => {
      const item = document.createElement('li');
      const character = document.createElement('span');
      character.lang = 'zh-Hans';
      character.textContent = glyph;
      item.append(character, `${sense} · HSK ${level}`);
      return item;
    }),
  );
  at('credit').textContent = clip.attribution;
  // A decision needs the recording to have been played first.
  at('approve').disabled = saving || !heard.has(clip.id);
  at('reject').disabled = saving || !heard.has(clip.id);
  at('undo').hidden = clip.status === 'pending';
  at('undo').disabled = saving;
  at('previous').disabled = saving || position === 0;
  at('next').disabled = saving;
}

function showReasons(shown) {
  at('reasons').hidden = !shown;
  at('reject').setAttribute('aria-expanded', String(shown));
}

async function play() {
  const clip = queue[position];
  if (!clip) return;
  player?.pause();
  at('issue').textContent = '';
  const audio = new Audio(import.meta.env.VITE_UNWASH_PREVIEW_MEDIA + clip.key);
  player = audio;
  audio.addEventListener('ended', () => {
    heard.add(clip.id);
    if (queue[position] === clip) render();
  });
  try {
    await audio.play();
  } catch {
    if (player === audio)
      at('issue').textContent = 'This recording could not play. Try again.';
  }
}

function move(step, playNext) {
  player?.pause();
  position = Math.max(0, position + step);
  showReasons(false);
  render();
  if (!queue[position]) return;
  at('pinyin').focus();
  if (playNext) void play();
}

async function decide(status, reason) {
  const clip = queue[position];
  const reviewer = at('reviewer').value.trim();
  if (!clip || saving || (status !== 'pending' && !heard.has(clip.id))) return;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(reviewer)) {
    at('issue').textContent =
      'Enter a reviewer alias in lowercase, such as project-owner.';
    at('reviewer').focus();
    return;
  }
  localStorage.setItem('unwash.reviewer', reviewer);
  at('issue').textContent = '';
  saving = true;
  render();
  try {
    const response = await fetch(endpoint, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        id: clip.id,
        status,
        ...(status !== 'pending' && { reviewer }),
        ...(reason && { reason }),
      }),
    });
    if (!response.ok) throw new Error((await response.json()).error);
    clip.status = status;
    saving = false;
    if (status === 'pending') render();
    else move(1, true);
  } catch (error) {
    saving = false;
    render();
    at('issue').textContent =
      error.message || 'The decision was not saved. Try again.';
  }
}

at('play').addEventListener('click', () => void play());
at('approve').addEventListener('click', () => void decide('approved'));
at('reject').addEventListener('click', () => showReasons(at('reasons').hidden));
at('reasons').addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (button) void decide('rejected', button.textContent);
});
at('undo').addEventListener('click', () => void decide('pending'));
at('previous').addEventListener('click', () => move(-1, false));
at('next').addEventListener('click', () => move(1, true));
at('level').addEventListener('change', rebuild);
at('show').addEventListener('change', rebuild);
document.addEventListener('keydown', (event) => {
  if (
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.target.closest('input, select, button')
  )
    return;
  if (event.key === ' ') {
    event.preventDefault();
    void play();
  } else if (event.key.toLowerCase() === 'a') void decide('approved');
  else if (
    event.key.toLowerCase() === 'r' &&
    heard.has(queue[position]?.id) &&
    !saving
  ) {
    showReasons(true);
    at('reasons').querySelector('button').focus();
  }
});

try {
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error();
  ({ clips } = await response.json());
  const levels = [...new Set(clips.map(({ level }) => level))];
  at('level').replaceChildren(
    ...levels.map((level) => {
      const option = document.createElement('option');
      option.value = String(level);
      option.textContent = 'HSK ' + level;
      return option;
    }),
  );
  if (levels.includes(2)) at('level').value = '2';
  rebuild();
} catch {
  at('count').textContent = '';
  at('issue').textContent =
    'The recordings could not load. Start the HSK preview with UNWASH_HSK_AUDIO set, then reload.';
}
