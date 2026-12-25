// Product notation uses numbered Hanyu Pinyin with 5 for the neutral tone.
const finalsByInitial = {
  '': 'a ai an ang ao e ei en eng er o ou',
  b: 'a ai an ang ao ei en eng i ian iao ie in ing o u',
  p: 'a ai an ang ao ei en eng i ian iao ie in ing o ou u',
  m: 'a ai an ang ao e ei en eng i ian iao ie in ing iu o ou u',
  f: 'a an ang ei en eng o ou u',
  d: 'a ai an ang ao e ei en eng i ia ian iao ie ing iu ong ou u uan ui un uo',
  t: 'a ai an ang ao e eng i ian iao ie ing ong ou u uan ui un uo',
  n: 'a ai an ang ao e ei en eng i ian iang iao ie in ing iu ong ou u uan un uo ü üe',
  l: 'a ai an ang ao e ei eng i ia ian iang iao ie in ing iu o ong ou u uan un uo ü üe',
  g: 'a ai an ang ao e ei en eng ong ou u ua uai uan uang ui un uo',
  k: 'a ai an ang ao e ei en eng ong ou u ua uai uan uang ui un uo',
  h: 'a ai an ang ao e ei en eng ong ou u ua uai uan uang ui un uo',
  j: 'i ia ian iang iao ie in ing iong iu u uan ue un',
  q: 'i ia ian iang iao ie in ing iong iu u uan ue un',
  x: 'i ia ian iang iao ie in ing iong iu u uan ue un',
  zh: 'a ai an ang ao e ei en eng i ong ou u ua uai uan uang ui un uo',
  ch: 'a ai an ang ao e en eng i ong ou u ua uai uan uang ui un uo',
  sh: 'a ai an ang ao e ei en eng i ou u ua uai uan uang ui un uo',
  r: 'an ang ao e en eng i ong ou u uan ui un uo',
  z: 'a ai an ang ao e ei en eng i ong ou u uan ui un uo',
  c: 'a ai an ang ao e en eng i ong ou u uan ui un uo',
  s: 'a ai an ang ao e en eng i ong ou u uan ui un uo',
} as const;

const initials = {
  '': '',
  b: 'ㄅ',
  p: 'ㄆ',
  m: 'ㄇ',
  f: 'ㄈ',
  d: 'ㄉ',
  t: 'ㄊ',
  n: 'ㄋ',
  l: 'ㄌ',
  g: 'ㄍ',
  k: 'ㄎ',
  h: 'ㄏ',
  j: 'ㄐ',
  q: 'ㄑ',
  x: 'ㄒ',
  zh: 'ㄓ',
  ch: 'ㄔ',
  sh: 'ㄕ',
  r: 'ㄖ',
  z: 'ㄗ',
  c: 'ㄘ',
  s: 'ㄙ',
} as const;

const rimes: Record<string, string> = {
  a: 'ㄚ',
  ai: 'ㄞ',
  an: 'ㄢ',
  ang: 'ㄤ',
  ao: 'ㄠ',
  e: 'ㄜ',
  ei: 'ㄟ',
  en: 'ㄣ',
  eng: 'ㄥ',
  er: 'ㄦ',
  o: 'ㄛ',
  ou: 'ㄡ',
  i: 'ㄧ',
  ia: 'ㄧㄚ',
  ian: 'ㄧㄢ',
  iang: 'ㄧㄤ',
  iao: 'ㄧㄠ',
  ie: 'ㄧㄝ',
  in: 'ㄧㄣ',
  ing: 'ㄧㄥ',
  iong: 'ㄩㄥ',
  iu: 'ㄧㄡ',
  ong: 'ㄨㄥ',
  u: 'ㄨ',
  ua: 'ㄨㄚ',
  uai: 'ㄨㄞ',
  uan: 'ㄨㄢ',
  uang: 'ㄨㄤ',
  ui: 'ㄨㄟ',
  un: 'ㄨㄣ',
  uo: 'ㄨㄛ',
  ü: 'ㄩ',
  üe: 'ㄩㄝ',
};
const syllables = new Map<string, string>();
for (const initial of Object.keys(
  finalsByInitial,
) as (keyof typeof initials)[]) {
  for (const final of finalsByInitial[initial].split(' ')) {
    let rime = rimes[final];
    if ('j q x'.split(' ').includes(initial) && final.startsWith('u')) {
      rime = { u: 'ㄩ', uan: 'ㄩㄢ', ue: 'ㄩㄝ', un: 'ㄩㄣ' }[final]!;
    }
    if (
      ['zh', 'ch', 'sh', 'r', 'z', 'c', 's'].includes(initial) &&
      final === 'i'
    )
      rime = '';
    syllables.set(initial + final, initials[initial] + rime);
  }
}
for (const [pinyin, zhuyin] of Object.entries({
  yi: 'ㄧ',
  ya: 'ㄧㄚ',
  yan: 'ㄧㄢ',
  yang: 'ㄧㄤ',
  yao: 'ㄧㄠ',
  ye: 'ㄧㄝ',
  yin: 'ㄧㄣ',
  ying: 'ㄧㄥ',
  yong: 'ㄩㄥ',
  you: 'ㄧㄡ',
  yu: 'ㄩ',
  yuan: 'ㄩㄢ',
  yue: 'ㄩㄝ',
  yun: 'ㄩㄣ',
  yo: 'ㄧㄛ',
  wu: 'ㄨ',
  wa: 'ㄨㄚ',
  wai: 'ㄨㄞ',
  wan: 'ㄨㄢ',
  wang: 'ㄨㄤ',
  wei: 'ㄨㄟ',
  wen: 'ㄨㄣ',
  weng: 'ㄨㄥ',
  wo: 'ㄨㄛ',
}))
  syllables.set(pinyin, zhuyin);

const pinyinTone = ['\u0304', '\u0301', '\u030c', '\u0300', ''];
const zhuyinTone = ['', 'ˊ', 'ˇ', 'ˋ', ''];

export function pronunciationFor(numbered: string) {
  const rendered = numbered.split(' ').map((syllable) => {
    const base = syllable.slice(0, -1);
    const tone = Number(syllable.at(-1)) - 1;
    const phonetic = syllables.get(base);
    if (
      phonetic === undefined ||
      !Number.isInteger(tone) ||
      tone < 0 ||
      tone > 4
    ) {
      throw new Error(`Unsupported Mandarin syllable: ${syllable}`);
    }
    const vowel =
      /a|e|ou/.exec(base)?.index ?? base.search(/[oiuü](?!.*[oiuü])/);
    const pinyin = (
      base.slice(0, vowel + 1) +
      pinyinTone[tone] +
      base.slice(vowel + 1)
    ).normalize('NFC');
    const zhuyin = tone === 4 ? '˙' + phonetic : phonetic + zhuyinTone[tone];
    return { pinyin, zhuyin };
  });
  return {
    pinyin: rendered.map((item) => item.pinyin).join(' '),
    zhuyin: rendered.map((item) => item.zhuyin).join(' '),
  };
}
