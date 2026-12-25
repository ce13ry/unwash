import '../review.css';
import currentChe from '../../../../../../curriculum/media/pronunciation/sha256/d06706267b12c3fbff0e740725b40afa8dcfc46dc44725379e2b403f0383bf79.mp3?url';
import currentDao from '../../../../../../curriculum/media/pronunciation/sha256/d1549fc7a41be4f6afcf9cd88192fe73fac602435d396ecf05c25bc07767ccef.mp3?url';
import currentShang from '../../../../../../curriculum/media/pronunciation/sha256/4409935c306a488dd778d33426b37a5770e7a42a9d799c8a91ce6739e9f48b7c.mp3?url';
import currentMen from '../../../../../../curriculum/media/pronunciation/sha256/6b3055c320e18077a26ed52772487dfb435c3cb0c2f8e1b665ebfd0483f9f05e.mp3?url';
import currentKai from '../../../../../../curriculum/media/pronunciation/sha256/2761e0bdeb9efa6871181e2ecdf2519a9e8e3b4870cc5ec9d03f201b750d6434.mp3?url';
import currentMai from '../../../../../../curriculum/media/pronunciation/sha256/f210f267f27a8ef835629894cbdf816b970ffcee32daa4fdbcebded93047bea2.mp3?url';
import shtookaChe from './che.ogg?url';
import shtookaDao from './dao.ogg?url';
import shtookaMen from './men.ogg?url';
import shtookaKai from './kai.ogg?url';
import shtookaMai from './mai.ogg?url';
import linguaShang from './shang.wav?url';

const shtooka = 'Wei Gao and Nicolas Vion, Shtooka · CC BY 2.0 France';
const samples = [
  {
    glyph: '车／車',
    reading: 'chē',
    current: currentChe,
    alternative: shtookaChe,
    credit: shtooka,
    source: 'https://commons.wikimedia.org/wiki/File:Zh-ch%C4%93.ogg',
  },
  {
    glyph: '到',
    reading: 'dào',
    current: currentDao,
    alternative: shtookaDao,
    credit: shtooka,
    source: 'https://commons.wikimedia.org/wiki/File:Zh-d%C3%A0o.ogg',
  },
  {
    glyph: '门／門',
    reading: 'mén',
    current: currentMen,
    alternative: shtookaMen,
    credit: shtooka,
    source: 'https://commons.wikimedia.org/wiki/File:Zh-m%C3%A9n.ogg',
  },
  {
    glyph: '开／開',
    reading: 'kāi',
    current: currentKai,
    alternative: shtookaKai,
    credit: shtooka,
    source: 'https://commons.wikimedia.org/wiki/File:Zh-k%C4%81i.ogg',
  },
  {
    glyph: '买／買',
    reading: 'mǎi',
    current: currentMai,
    alternative: shtookaMai,
    credit: shtooka,
    source: 'https://commons.wikimedia.org/wiki/File:Zh-m%C7%8Ei.ogg',
  },
  {
    glyph: '上',
    reading: 'shàng',
    current: currentShang,
    alternative: linguaShang,
    credit: 'Jouketou, Lingua Libre · CC BY-SA 4.0',
    source:
      'https://commons.wikimedia.org/wiki/File:LL-Q9192_(cmn)-Jouketou-%E4%B8%8A.wav',
  },
];

const root = document.getElementById('comparison');
if (!root) throw new Error('Missing comparison page.');
const players: HTMLAudioElement[] = [];

for (const [index, sample] of samples.entries()) {
  const card = document.createElement('section');
  card.className = 'design-card audio-comparison-card';
  const heading = document.createElement('h2');
  heading.id = 'sample-' + index;
  heading.textContent = sample.glyph + ' · ' + sample.reading;
  card.setAttribute('aria-labelledby', heading.id);
  card.append(heading);

  for (const [label, url, credit, source] of [
    [
      'Earlier Audio-CMN clip',
      sample.current,
      'Chen Wang and Hugo Pierre Lopez, Audio-CMN · CC BY-SA 4.0',
      'https://github.com/hugolpz/audio-cmn/tree/3b48e380c5eb5d23c1d3d815d52c182a812c81c8#license',
    ],
    [
      sample.credit === shtooka
        ? 'Alternate · Wei Gao'
        : 'Alternate · Jouketou',
      sample.alternative,
      sample.credit,
      sample.source,
    ],
  ] as const) {
    const region = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = label;
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'none';
    audio.src = url;
    audio.setAttribute('aria-label', label + ' for ' + sample.reading);
    audio.addEventListener('play', () => {
      for (const player of players) if (player !== audio) player.pause();
    });
    players.push(audio);
    const link = document.createElement('a');
    link.href = source;
    link.textContent = credit;
    region.append(title, audio, link);
    card.append(region);
  }
  root.append(card);
}
