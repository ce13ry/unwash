/**
 * Reviewed decisions for the Traditional release. The converter handles
 * ordinary words, and these entries cover what it gets wrong or splits.
 */

/** Simplified phrases whose conversion was wrong in our sentences. */
export const phrases: Record<string, string> = {
  采: '採',
  发痒: '發癢',
  自制: '自製',
  奶里: '奶裡',
  拒签: '拒簽',
  签合: '簽合',
  别着急: '別著急',
  回复: '回覆',
  尽快: '儘快',
  刮台风: '颳颱風',
  家具: '家具',
  项链: '項鏈',
  回归: '回歸',
  胡同: '胡同',
  小伙子: '小伙子',
  只顾: '只顧',
};

/** Everyday forms preferred over rarer standard ones. */
export const everyday: Record<string, string> = {
  臺: '台',
  溼: '濕',
  汙: '污',
  佈: '布',
  菸: '煙',
  賬: '帳',
  侄: '姪',
  瞭: '了',
  嚐: '嘗',
  瀰: '彌',
  孃: '娘',
  柺: '拐',
  餬: '糊',
  牴: '抵',
  蒐: '搜',
  鉅: '巨',
  摺: '折',
  唸: '念',
};

/** The form that keeps the existing card when the character stands alone. */
export const mainForms: Record<string, string> = {
  干: '乾',
  尽: '儘',
  松: '鬆',
  签: '簽',
  钟: '鐘',
};

/**
 * Cards for the second form of a split character. `numbered` is the reading
 * the card teaches.
 */
export const splitCards: Record<string, { numbered: string; gloss: string }> = {
  傢: { numbered: 'jia1', gloss: 'guy; thing (in 傢伙)' },
  后: { numbered: 'hou4', gloss: 'queen; empress' },
  麵: { numbered: 'mian4', gloss: 'noodles; flour' },
  迴: { numbered: 'hui2', gloss: 'winding; revolve' },
  松: { numbered: 'song1', gloss: 'pine tree' },
  誌: { numbered: 'zhi4', gloss: 'record; magazine (in 雜誌)' },
  髮: { numbered: 'fa4', gloss: 'hair' },
  錶: { numbered: 'biao3', gloss: 'watch (timepiece)' },
  託: { numbered: 'tuo1', gloss: 'entrust; ask a favor (in 拜託)' },
  慾: { numbered: 'yu4', gloss: 'desire; appetite' },
  穫: { numbered: 'huo4', gloss: 'harvest (in 收穫)' },
  干: { numbered: 'gan1', gloss: 'interfere (in 干擾)' },
  幹: { numbered: 'gan4', gloss: 'do; work' },
  隻: { numbered: 'zhi1', gloss: 'measure word for animals; one of a pair' },
  沖: { numbered: 'chong1', gloss: 'rinse; flush' },
  蹟: { numbered: 'ji4', gloss: 'remains; miracle (in 奇蹟)' },
  丑: { numbered: 'chou3', gloss: 'clown (in 小丑)' },
  製: { numbered: 'zhi4', gloss: 'make; manufacture' },
  糰: { numbered: 'tuan2', gloss: 'rice ball; dumpling' },
  嚮: { numbered: 'xiang4', gloss: 'long for (in 嚮往)' },
  颳: { numbered: 'gua1', gloss: 'blow (of wind)' },
  籤: { numbered: 'qian1', gloss: 'thin stick; label' },
  伙: { numbered: 'huo3', gloss: 'guy (in 傢伙); young man (in 小伙子)' },
  檯: { numbered: 'tai2', gloss: 'counter; table' },
  颱: { numbered: 'tai2', gloss: 'typhoon (in 颱風)' },
  餵: { numbered: 'wei4', gloss: 'feed' },
  准: { numbered: 'zhun3', gloss: 'allow; approve' },
  闆: { numbered: 'ban3', gloss: 'boss (in 老闆)' },
  緻: { numbered: 'zhi4', gloss: 'fine; delicate (in 細緻)' },
  里: {
    numbered: 'li3',
    gloss: 'distance unit (in 公里); used in foreign names',
  },
  征: { numbered: 'zheng1', gloss: 'go on a campaign; conquer' },
  游: { numbered: 'you2', gloss: 'swim' },
  註: { numbered: 'zhu4', gloss: 'note; register (in 註冊)' },
  鬚: { numbered: 'xu1', gloss: 'beard; whiskers' },
  藉: { numbered: 'jie4', gloss: 'excuse (in 藉口); rely on' },
  曆: { numbered: 'li4', gloss: 'calendar' },
  鍊: { numbered: 'lian4', gloss: 'exercise (in 鍛鍊)' },
  讚: { numbered: 'zan4', gloss: 'praise' },
  複: { numbered: 'fu4', gloss: 'repeat; complex' },
  鬍: { numbered: 'hu2', gloss: 'beard (in 鬍子)' },
  併: { numbered: 'bing4', gloss: 'combine; merge' },
  係: { numbered: 'xi4', gloss: 'relationship (in 關係)' },
  繫: { numbered: 'xi4', gloss: 'connect; contact (in 聯繫)' },
  捲: { numbered: 'juan3', gloss: 'roll up' },
  划: { numbered: 'hua2', gloss: 'row (a boat); worthwhile (in 划算)' },
  彷: { numbered: 'fang3', gloss: 'as if (in 彷彿)' },
  彿: { numbered: 'fu2', gloss: 'as if (in 彷彿)' },
  臟: { numbered: 'zang4', gloss: 'internal organ' },
  週: { numbered: 'zhou1', gloss: 'week' },
  盡: { numbered: 'jin4', gloss: 'use up; do one’s utmost' },
  彙: { numbered: 'hui4', gloss: 'collect; vocabulary (in 詞彙)' },
};

/** Meanings that change because a character split or two became one. */
export const glosses: Record<string, string> = {
  鬆: 'loose; relax',
  志: 'will; ambition',
  發: 'send out; issue',
  錶: 'watch (timepiece)',
  表: 'form; show; surface',
  托: 'hold up; support',
  乾: 'dry; clean (in 乾淨)',
  衝: 'rush; clash',
  醜: 'ugly',
  制: 'system; control',
  刮: 'scrape',
  夥: 'partner; group',
  象: 'elephant; appearance',
  喂: 'hello (on the phone)',
  準: 'accurate; standard',
  致: 'cause; send (greetings)',
  徵: 'sign; ask for; collect',
  遊: 'travel; play',
  須: 'must',
  歷: 'experience; history',
  煉: 'refine; smelt',
  贊: 'agree; like (online)',
  復: 'recover; return',
  胡: 'reckless; a surname',
  並: 'and; at the same time',
  系: 'system; department',
  卷: 'exam paper; volume',
  劃: 'plan; draw a line',
  仿: 'imitate',
  佛: 'Buddha',
  周: 'around; surrounding',
  匯: 'converge; exchange (currency)',
  著: 'shows an ongoing state; famous (zhù, in 著名)',
};

/** Characters whose main card teaches a different reading after the split. */
export const mainReadings: Record<string, string> = { 佛: 'fo2' };

/** Words for cards the source release has no word for, "word|Pinyin|English". */
export const addedWords = [
  '公里|gong1 li3|kilometer',
  '一隻|yi4 zhi1|one (animal, hand or foot)',
  '船隻|chuan2 zhi1|ships; boats',
  '颱風|tai2 feng1|typhoon',
  '幹活|gan4 huo2|do physical work',
  '盡力|jin4 li4|do one’s best',
  '佛教|fo2 jiao4|Buddhism',
  '牙籤|ya2 qian1|toothpick',
  '嚮往|xiang4 wang3|long for',
  '飯糰|fan4 tuan2|rice ball',
  '細緻|xi4 zhi4|fine; delicate',
  '春捲|chun1 juan3|spring roll',
  '划船|hua2 chuan2|row a boat',
  '喂喂|wei4 wei4|hello? (on the phone)',
];

/** Names that do not help a learner read the character. */
export const unsuitableExamples = new Set(['希拉里']);
