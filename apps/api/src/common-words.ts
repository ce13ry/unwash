import { pronunciationFor } from '../scripts/curriculum/pronunciation';
import { traditionalWords } from './common-words-traditional';

// Everyday spoken words that help a Mandarin speaker recognize each Simplified
// character, most familiar first. Each entry reads "word|numbered Pinyin|English".
// 一 and 不 use their spoken tones, as in the curriculum releases.
export const simplifiedWords: Record<string, string[]> = {
  车: [
    '汽车|qi4 che1|car',
    '开车|kai1 che1|drive a car',
    '火车|huo3 che1|train',
    '上车|shang4 che1|get in; get on',
  ],
  到: [
    '到家|dao4 jia1|get home',
    '迟到|chi2 dao4|be late',
    '看到|kan4 dao4|see',
    '找到|zhao3 dao4|find',
  ],
  了: [
    '好了|hao3 le5|all right; done',
    '到了|dao4 le5|arrived',
    '来了|lai2 le5|coming; here now',
    '对了|dui4 le5|by the way; correct',
  ],
  门: [
    '开门|kai1 men2|open the door',
    '门口|men2 kou3|doorway; entrance',
    '出门|chu1 men2|go out',
    '大门|da4 men2|main gate',
  ],
  开: [
    '开门|kai1 men2|open the door',
    '开车|kai1 che1|drive a car',
    '开始|kai1 shi3|begin',
    '开心|kai1 xin1|happy',
  ],
  上: [
    '上车|shang4 che1|get in; get on',
    '上班|shang4 ban1|go to work',
    '晚上|wan3 shang5|evening',
    '早上|zao3 shang5|morning',
  ],
  我: [
    '我们|wo3 men5|we; us',
    '我的|wo3 de5|my; mine',
    '我家|wo3 jia1|my home',
    '自我|zi4 wo3|self',
  ],
  下: [
    '下车|xia4 che1|get out; get off',
    '下班|xia4 ban1|finish work',
    '下雨|xia4 yu3|rain',
    '下午|xia4 wu3|afternoon',
  ],
  请: [
    '请问|qing3 wen4|excuse me; may I ask',
    '请坐|qing3 zuo4|please sit',
    '请客|qing3 ke4|treat someone to a meal',
    '请假|qing3 jia4|ask for time off',
  ],
  出: [
    '出去|chu1 qu4|go out',
    '出门|chu1 men2|leave the house',
    '出口|chu1 kou3|exit',
    '出来|chu1 lai2|come out',
  ],
  口: [
    '门口|men2 kou3|doorway; entrance',
    '出口|chu1 kou3|exit',
    '口水|kou3 shui3|saliva',
    '路口|lu4 kou3|intersection',
  ],
  进: [
    '进来|jin4 lai2|come in',
    '进去|jin4 qu4|go in',
    '请进|qing3 jin4|please come in',
    '进步|jin4 bu4|improve; progress',
  ],
  在: [
    '现在|xian4 zai4|now',
    '在家|zai4 jia1|at home',
    '正在|zheng4 zai4|in the middle of doing',
    '不在|bu2 zai4|not here',
  ],
  后: [
    '后面|hou4 mian4|behind',
    '以后|yi3 hou4|later; after',
    '最后|zui4 hou4|last; finally',
    '后天|hou4 tian1|the day after tomorrow',
  ],
  你: [
    '你好|ni3 hao3|hello',
    '你们|ni3 men5|you (plural)',
    '你的|ni3 de5|your; yours',
    '你家|ni3 jia1|your home',
  ],
  左: [
    '左边|zuo3 bian1|left side',
    '左手|zuo3 shou3|left hand',
    '左转|zuo3 zhuan3|turn left',
    '左右|zuo3 you4|approximately; left and right',
  ],
  右: [
    '右边|you4 bian1|right side',
    '右手|you4 shou3|right hand',
    '右转|you4 zhuan3|turn right',
    '左右|zuo3 you4|approximately; left and right',
  ],
  边: [
    '旁边|pang2 bian1|beside; next to',
    '左边|zuo3 bian1|left side',
    '这边|zhe4 bian1|over here',
    '海边|hai3 bian1|seaside',
  ],
  走: [
    '走路|zou3 lu4|walk',
    '走吧|zou3 ba5|let’s go',
    '走开|zou3 kai1|go away',
    '慢走|man4 zou3|take care (to a departing guest)',
  ],
  路: [
    '走路|zou3 lu4|walk',
    '马路|ma3 lu4|road; street',
    '路上|lu4 shang5|on the way',
    '路口|lu4 kou3|intersection',
  ],
  去: [
    '出去|chu1 qu4|go out',
    '回去|hui2 qu4|go back',
    '去年|qu4 nian2|last year',
    '过去|guo4 qu4|go over; the past',
  ],
  地: [
    '地方|di4 fang5|place',
    '地铁|di4 tie3|subway',
    '地上|di4 shang5|on the ground',
    '地图|di4 tu2|map',
  ],
  铁: [
    '地铁|di4 tie3|subway',
    '高铁|gao1 tie3|high-speed train',
    '铁路|tie3 lu4|railway',
    '钢铁|gang1 tie3|steel',
  ],
  站: [
    '车站|che1 zhan4|station; bus stop',
    '到站|dao4 zhan4|arrive at a station',
    '网站|wang3 zhan4|website',
    '站住|zhan4 zhu4|stop right there',
  ],
  等: [
    '等等|deng3 deng3|wait a moment; and so on',
    '等我|deng3 wo3|wait for me',
    '等车|deng3 che1|wait for a bus or train',
    '等人|deng3 ren2|wait for someone',
  ],
  买: [
    '买菜|mai3 cai4|buy groceries',
    '买票|mai3 piao4|buy tickets',
    '买东西|mai3 dong1 xi5|go shopping',
    '买单|mai3 dan1|pay the bill',
  ],
  票: [
    '买票|mai3 piao4|buy tickets',
    '车票|che1 piao4|bus or train ticket',
    '机票|ji1 piao4|plane ticket',
    '门票|men2 piao4|admission ticket',
  ],
  钱: [
    '多少钱|duo1 shao3 qian2|how much money',
    '有钱|you3 qian2|rich',
    '花钱|hua1 qian2|spend money',
    '钱包|qian2 bao1|wallet',
  ],
  多: [
    '多少|duo1 shao3|how many; how much',
    '很多|hen3 duo1|many; a lot',
    '差不多|cha4 bu5 duo1|about the same; almost',
    '多大|duo1 da4|how old; how big',
  ],
  少: [
    '多少|duo1 shao3|how many; how much',
    '很少|hen3 shao3|rarely; very few',
    '不少|bu4 shao3|quite a few',
    '至少|zhi4 shao3|at least',
  ],
  这: [
    '这个|zhe4 ge5|this one',
    '这里|zhe4 li3|here',
    '这样|zhe4 yang4|like this',
    '这些|zhe4 xie1|these',
  ],
  那: [
    '那个|na4 ge5|that one',
    '那里|na4 li3|there',
    '那么|na4 me5|so; in that case',
    '那边|na4 bian1|over there',
  ],
  哪: [
    '哪里|na3 li3|where',
    '哪个|na3 ge5|which one',
    '哪天|na3 tian1|which day',
    '哪些|na3 xie1|which ones',
  ],
  回: [
    '回家|hui2 jia1|go home',
    '回来|hui2 lai2|come back',
    '回去|hui2 qu4|go back',
    '回答|hui2 da2|answer',
  ],
  次: [
    '下次|xia4 ci4|next time',
    '上次|shang4 ci4|last time',
    '一次|yi2 ci4|once',
    '每次|mei3 ci4|every time',
  ],
  从: [
    '从来|cong2 lai2|always; (with a negative) never',
    '从前|cong2 qian2|once upon a time; in the past',
    '从小|cong2 xiao3|since childhood',
    '自从|zi4 cong2|ever since',
  ],
  前: [
    '前面|qian2 mian4|in front; ahead',
    '以前|yi3 qian2|before; in the past',
    '前天|qian2 tian1|the day before yesterday',
    '前年|qian2 nian2|the year before last',
  ],
  面: [
    '前面|qian2 mian4|in front; ahead',
    '后面|hou4 mian4|behind',
    '见面|jian4 mian4|meet in person',
    '面包|mian4 bao1|bread',
  ],
  往: [
    '往前|wang3 qian2|forward',
    '往后|wang3 hou4|backward; from now on',
    '往年|wang3 nian2|in past years',
    '来往|lai2 wang3|have contact; come and go',
  ],
  有: [
    '没有|mei2 you3|not have; there is not',
    '有人|you3 ren2|someone; occupied',
    '有钱|you3 qian2|rich',
    '有用|you3 yong4|useful',
  ],
  一: [
    '一个|yi2 ge4|one (of something)',
    '一起|yi4 qi3|together',
    '一样|yi2 yang4|the same',
    '第一|di4 yi1|first',
  ],
  条: [
    '面条|mian4 tiao2|noodles',
    '一条|yi4 tiao2|one (long, thin thing)',
    '条件|tiao2 jian4|condition',
    '薯条|shu3 tiao2|french fries',
  ],
  吗: [
    '好吗|hao3 ma5|is that OK?',
    '是吗|shi4 ma5|is that so?',
    '对吗|dui4 ma5|is that right?',
    '可以吗|ke3 yi3 ma5|may I?; is that all right?',
  ],
  每: [
    '每天|mei3 tian1|every day',
    '每次|mei3 ci4|every time',
    '每年|mei3 nian2|every year',
    '每个人|mei3 ge4 ren2|everyone',
  ],
  天: [
    '今天|jin1 tian1|today',
    '明天|ming2 tian1|tomorrow',
    '天气|tian1 qi4|weather',
    '每天|mei3 tian1|every day',
  ],
  坐: [
    '请坐|qing3 zuo4|please sit',
    '坐下|zuo4 xia4|sit down',
    '坐车|zuo4 che1|ride in a car or bus',
    '坐飞机|zuo4 fei1 ji1|take a plane',
  ],
  两: [
    '两个|liang3 ge4|two (of something)',
    '两天|liang3 tian1|two days',
    '两次|liang3 ci4|twice',
    '两边|liang3 bian1|both sides',
  ],
  个: [
    '一个|yi2 ge4|one (of something)',
    '两个|liang3 ge4|two (of something)',
    '个子|ge4 zi5|height; build',
    '个人|ge4 ren2|individual; personal',
  ],
  人: [
    '家人|jia1 ren2|family member',
    '大人|da4 ren2|adult',
    '老人|lao3 ren2|elderly person',
    '中国人|zhong1 guo2 ren2|Chinese person',
  ],
  的: [
    '我的|wo3 de5|my; mine',
    '你的|ni3 de5|your; yours',
    '好的|hao3 de5|OK',
    '真的|zhen1 de5|really; real',
  ],
  不: [
    '不是|bu2 shi4|is not',
    '不要|bu2 yao4|do not want; do not',
    '不好|bu4 hao3|not good',
    '对不起|dui4 bu5 qi3|sorry',
  ],
  家: [
    '回家|hui2 jia1|go home',
    '家人|jia1 ren2|family member',
    '大家|da4 jia1|everyone',
    '在家|zai4 jia1|at home',
  ],
  儿: [
    '儿子|er2 zi5|son',
    '女儿|nü3 er2|daughter',
    '儿童|er2 tong2|child; children',
    '幼儿园|you4 er2 yuan2|kindergarten',
  ],
  今: [
    '今天|jin1 tian1|today',
    '今年|jin1 nian2|this year',
    '今晚|jin1 wan3|tonight',
    '今后|jin1 hou4|from now on',
  ],
  是: [
    '不是|bu2 shi4|is not',
    '是的|shi4 de5|yes',
    '但是|dan4 shi4|but',
    '还是|hai2 shi5|or; still',
  ],
  就: [
    '就是|jiu4 shi4|exactly; is indeed',
    '就要|jiu4 yao4|about to',
    '早就|zao3 jiu4|long since; already',
    '成就|cheng2 jiu4|achievement',
  ],
  公: [
    '公司|gong1 si1|company',
    '公园|gong1 yuan2|park',
    '公共|gong1 gong4|public',
    '办公室|ban4 gong1 shi4|office',
  ],
  共: [
    '一共|yi2 gong4|altogether',
    '公共|gong1 gong4|public',
    '共同|gong4 tong2|shared; in common',
    '总共|zong3 gong4|in total',
  ],
  汽: [
    '汽车|qi4 che1|car',
    '汽水|qi4 shui3|soda; soft drink',
    '汽油|qi4 you2|gasoline',
    '蒸汽|zheng1 qi4|steam',
  ],
  行: [
    '银行|yin2 hang2|bank',
    '行业|hang2 ye4|industry; line of work',
    '排行|pai2 hang2|ranking',
    '同行|tong2 hang2|person in the same line of work',
  ],
  银: [
    '银行|yin2 hang2|bank',
    '银色|yin2 se4|silver (color)',
    '银子|yin2 zi5|silver (metal; money)',
    '银牌|yin2 pai2|silver medal',
  ],
  李: [
    '行李|xing2 li5|luggage',
    '李子|li3 zi5|plum',
    '姓李|xing4 li3|have the surname Li',
    '小李|xiao3 li3|Little Li (a way to address someone)',
  ],
  里: [
    '这里|zhe4 li3|here',
    '哪里|na3 li3|where',
    '里面|li3 mian4|inside',
    '家里|jia1 li3|at home',
  ],
  爸: [
    '爸爸|ba4 ba5|dad',
    '老爸|lao3 ba4|dad (informal)',
    '爸妈|ba4 ma1|mom and dad',
    '我爸|wo3 ba4|my dad',
  ],
  妈: [
    '妈妈|ma1 ma5|mom',
    '老妈|lao3 ma1|mom (informal)',
    '爸妈|ba4 ma1|mom and dad',
    '我妈|wo3 ma1|my mom',
  ],
  吃: [
    '吃饭|chi1 fan4|eat a meal',
    '好吃|hao3 chi1|tasty',
    '小吃|xiao3 chi1|snack; street food',
    '吃药|chi1 yao4|take medicine',
  ],
  饭: [
    '吃饭|chi1 fan4|eat a meal',
    '米饭|mi3 fan4|cooked rice',
    '做饭|zuo4 fan4|cook a meal',
    '晚饭|wan3 fan4|dinner',
  ],
  晚: [
    '晚上|wan3 shang5|evening',
    '晚安|wan3 an1|good night',
    '晚饭|wan3 fan4|dinner',
    '今晚|jin1 wan3|tonight',
  ],
};

function readWords(words: Record<string, readonly string[]>) {
  return new Map(
    Object.entries(words).map(([glyph, entries]) => [
      glyph,
      entries.map((entry) => {
        const [text, numbered, gloss] = entry.split('|') as [
          string,
          string,
          string,
        ];
        return {
          id: text,
          text,
          gloss,
          numbered,
          ...pronunciationFor(numbered),
        };
      }),
    ]),
  );
}

export const commonWords = readWords(simplifiedWords);
export const traditionalCommonWords = readWords(traditionalWords);
