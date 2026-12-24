import type { ComponentProps } from 'react';
import type { CharacterDisplay, Pronunciation } from '../../design/primitives';

type TeachingCardFixture = {
  name: string;
  script: ComponentProps<typeof CharacterDisplay>['script'];
  system: ComponentProps<typeof Pronunciation>['system'];
  character: string;
  reading: string;
  gloss: string;
  compounds: readonly { text: string; reading: string; gloss: string }[];
};

export const teachingCards = {
  'hans-pinyin': {
    name: 'Simplified / Pinyin',
    script: 'simplified',
    system: 'pinyin',
    character: '汉',
    reading: 'hàn',
    gloss: 'Han Chinese',
    compounds: [
      { text: '汉字', reading: 'hànzì', gloss: 'Chinese characters' },
      { text: '汉语', reading: 'hànyǔ', gloss: 'Chinese language' },
      { text: '好汉', reading: 'hǎohàn', gloss: 'hero' },
      {
        text: '汉语水平考试',
        reading: 'Hànyǔ Shuǐpíng Kǎoshì',
        gloss: 'Chinese proficiency test',
      },
    ],
  },
  'hant-zhuyin': {
    name: 'Traditional / Zhuyin',
    script: 'traditional',
    system: 'zhuyin',
    character: '漢',
    reading: 'ㄏㄢˋ',
    gloss: 'Han Chinese',
    compounds: [
      { text: '漢字', reading: 'ㄏㄢˋ ㄗˋ', gloss: 'Chinese characters' },
      { text: '漢語', reading: 'ㄏㄢˋ ㄩˇ', gloss: 'Chinese language' },
      { text: '好漢', reading: 'ㄏㄠˇ ㄏㄢˋ', gloss: 'hero' },
      {
        text: '漢語水平考試',
        reading: 'ㄏㄢˋ ㄩˇ ㄕㄨㄟˇ ㄆㄧㄥˊ ㄎㄠˇ ㄕˋ',
        gloss: 'Chinese proficiency test',
      },
    ],
  },
} as const satisfies Record<string, TeachingCardFixture>;

export type FixtureCase = keyof typeof teachingCards;

export function getFixtureCase(search: string): FixtureCase {
  return new URLSearchParams(search).get('case') === 'hant-zhuyin'
    ? 'hant-zhuyin'
    : 'hans-pinyin';
}
