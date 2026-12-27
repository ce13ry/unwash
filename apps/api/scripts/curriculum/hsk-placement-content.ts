import { adaptivePlacementVersion } from '../../src/adaptive-placement';
import type { ReleaseFiles } from './schemas';

const sourceId = 'unwash-adaptive-placement';
// Scenarios ask what the learner can read in daily life at that level. The three
// excerpts then check characters from below, within, and above it.
type Level = {
  scenarios: [string, string];
  excerpts: [Excerpt, Excerpt, Excerpt];
};
type Excerpt = [kind: string, text: string];
const levels: Level[] = [
  {
    scenarios: [
      'Can you read a simple family text about dinner or coming home?',
      'Can you read a basic sign on a shop door?',
    ],
    excerpts: [
      ['family text', '今天回家吃饭吗？我做了你爱吃的菜。'],
      ['diary entry', '我明天上午去学校，下午和朋友喝茶，晚上在家看电视。'],
      ['text about home', '妹妹在房间里唱歌跳舞，弟弟在门口踢足球。'],
    ],
  },
  {
    scenarios: [
      'Can you order everyday dishes and drinks from a Chinese menu?',
      'Can you follow the signs in a subway station?',
    ],
    excerpts: [
      ['text message', '哥哥在教室外等你，别忘了拿手机。'],
      ['travel plan', '我准备从机场坐地铁去旅馆，路上要经过四站。'],
      ['hotel review', '旅馆离公园很近，房间安静，但是比较旧。'],
    ],
  },
  {
    scenarios: [
      'Can you follow a group chat where friends are making plans?',
      'Can you read a message from a delivery driver?',
    ],
    excerpts: [
      ['message from a friend', '姐姐每天走路锻炼，周末常和丈夫去爬山。'],
      ['packing reminder', '请把护照、地图和雨伞放进行李箱，再检查一遍房间。'],
      ['application notice', '申请护照需要填写表格，再复印两份材料。'],
    ],
  },
  {
    scenarios: [
      'Can you book or change an appointment in a Chinese app?',
      'Can you read a notice posted in an apartment building?',
    ],
    excerpts: [
      ['parking notice', '餐厅附近停车位很少，建议您骑车或者乘地铁。'],
      [
        'job posting',
        '公司正在招聘翻译，请按规定提交申请材料，并保证内容准确。',
      ],
      [
        'product review',
        '这款沙发摸起来很软，质量好，价格也划算，就是颜色太暗，占地方。',
      ],
    ],
  },
  {
    scenarios: [
      'Can you compare products by reading customer reviews?',
      'Can you read a service announcement from your bank?',
    ],
    excerpts: [
      ['bank announcement', '系统升级期间暂停转账，预计明早恢复，敬请谅解。'],
      [
        'rental listing',
        '卧室宽大、家具齐全，靠近地铁。退租时如有损坏，将从押金中扣除维修费。',
      ],
      [
        'health article',
        '长期低头容易导致颈椎病，平时应多伸展肩膀和脖子，按摩也能缓解疼痛。',
      ],
    ],
  },
  {
    scenarios: [
      'Can you read a news article about current events?',
      'Can you read the terms of a contract before signing it?',
    ],
    excerpts: [
      ['news report', '受台风影响，沿海村庄被淹，救援人员迅速转移受灾居民。'],
      [
        'medical record',
        '患者胸口疼痛，颈部红肿，皮肤发痒，经诊断为病毒引起的炎症，需住院治疗。',
      ],
      [
        'weather warning',
        '寒潮来临，气温骤降。船只应尽早返港，养殖户须加固围栏，以免遭受损失。',
      ],
    ],
  },
];

export const adaptivePlacementSource: ReleaseFiles['sources'][number] = {
  id: sourceId,
  title: 'Unwash adaptive reading placement samples',
  publisher: 'Unwash',
  version: adaptivePlacementVersion,
  accessedOn: '2026-12-26',
  rights: {
    status: 'pending',
    permittedUse:
      'Original local preview samples awaiting fluent review and placement calibration.',
  },
};

export function buildAdaptivePlacement(
  characters: Map<string, ReleaseFiles['characters'][number]>,
) {
  const placement: ReleaseFiles['placement'] = [
    {
      id: 'adaptive-estimate',
      step: 'level-choice',
      prompt: 'What’s your best estimate of your Chinese reading level?',
      order: 1,
      setVersion: adaptivePlacementVersion,
      sourceId,
      options: [
        ...levels.map((_, index) => ({
          id: 'hsk-' + (index + 1),
          label: 'HSK ' + (index + 1),
        })),
        { id: 'unknown', label: 'I don’t know' },
      ],
    },
  ];
  const sentences: ReleaseFiles['sentences'] = [];
  /** Each excerpt must hold enough distinct characters from the levels it checks. */
  function addSentence(
    id: string,
    text: string,
    level: string,
    needed: Map<string, number>,
  ) {
    const highest = [...needed.keys()].sort().at(-1)!;
    const spans = [...text].flatMap((surface, start) => {
      if (!/^\p{Unified_Ideograph}$/u.test(surface)) return [];
      const row = characters.get(surface);
      if (!row || row.level > highest)
        throw new Error(
          `Placement text ${id} uses ${surface} above its level.`,
        );
      return [
        {
          start,
          end: start + 1,
          surface,
          characterId: row.id,
          readingId: row.primaryReadingId,
        },
      ];
    });
    for (const [code, count] of needed) {
      const found = new Set(
        spans.flatMap(({ surface }) =>
          characters.get(surface)?.level === code ? [surface] : [],
        ),
      );
      if (found.size < count)
        throw new Error(`Placement text ${id} needs more ${code} characters.`);
    }
    sentences.push({
      id,
      text,
      level,
      purpose: 'placement',
      prerequisiteIds: [],
      sourceId,
      spans,
    });
  }
  for (const [index, { scenarios, excerpts }] of levels.entries()) {
    const level = 'hsk-' + (index + 1);
    for (const [step, prompt] of scenarios.entries())
      placement.push({
        id: `adaptive-${level}-scenario-${step + 1}`,
        step: 'practical',
        level,
        prompt,
        options: [
          { id: 'independent', label: 'Yes, comfortably' },
          { id: 'some', label: 'Some of it' },
          { id: 'unknown', label: 'Not yet' },
        ],
        order: placement.length + 1,
        setVersion: adaptivePlacementVersion,
        sourceId,
      });
    for (const [step, [kind, text]] of excerpts.entries()) {
      const id = `adaptive-${level}-edge-${step + 1}`;
      const neighbor = index + step; // One level below, then one above.
      addSentence(
        id,
        text,
        level,
        step === 1 || neighbor < 1 || neighbor > 6
          ? new Map([[level, 6]])
          : new Map([
              [level, 4],
              ['hsk-' + neighbor, 4],
            ]),
      );
      placement.push({
        id,
        step: 'edge',
        level,
        sentenceId: id,
        prompt: `Read this ${kind} and mark any characters you don’t recognize.`,
        order: placement.length + 1,
        setVersion: adaptivePlacementVersion,
        sourceId,
      });
    }
  }
  return { placement, sentences };
}
