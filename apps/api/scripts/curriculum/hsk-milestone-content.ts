import { lessonSentence } from './hsk-lesson-sentences';
import type { ReleaseFiles } from './schemas';

const sourceId = 'unwash-hsk-milestones';

// A milestone claims a real ability, so it needs enough characters on its topic
// to take several lessons. Most span two levels, so every range includes some.
export const minMilestoneCharacters = 20;
const minNewCharacters = 12;
export const hskMilestones: {
  id: string;
  levels: [min: number, max: number];
  goal: string;
  action: string;
  glyphs: string;
  /** Read on finishing the milestone, so it may only use what it teaches. */
  passage: { text: string; prompt: string; answer: string };
}[] = [
  {
    id: 'read-dates-and-prices',
    levels: [1, 1],
    goal: 'Read dates, times, and prices.',
    action: 'Read the date and price on a receipt.',
    glyphs: '一二三四五六七八九十百零年月日星期点半今明昨天钱块元',
    passage: {
      text: '十月二十日，星期二，下午三点半。茶，八元。水果，二十五元。',
      prompt: 'When was this receipt printed? How much was the tea?',
      answer: 'Tuesday, October 20, at 3:30 in the afternoon. The tea was ¥8.',
    },
  },
  {
    id: 'order-from-menus',
    levels: [2, 3],
    goal: 'Read common dishes and drinks on a menu.',
    action: 'Find a dish and a drink you like on a Chinese menu.',
    glyphs: '鱼肉红绿黑咖啡酒冰饺糕瓜甜糖香蕉鲜啤羊瓶碗盘饮料单',
    passage: {
      text: '菜单：羊肉饺子，一盘三十元；冰咖啡，一杯十八元；黑啤酒，一瓶十五元；香蕉蛋糕，一块二十元。',
      prompt: 'What is in the dumplings? How much is an iced coffee?',
      answer: 'Lamb. An iced coffee is ¥18.',
    },
  },
  {
    id: 'find-your-way',
    levels: [2, 3],
    goal: 'Find your way around a city.',
    action: 'Follow written directions to a place near you.',
    glyphs:
      '路站场地铁旅馆门近远进离走左右往从过园街层附北南向直换接骑汽辆河海安检',
    passage: {
      text: '从地铁站南门出来，向左走两百米，过街以后再往右走。旅馆就在公园对面。',
      prompt: 'Which subway exit do you take? What is the hotel across from?',
      answer: 'The south exit. The hotel is across from a park.',
    },
  },
  {
    id: 'make-plans-in-chat',
    levels: [3, 4],
    goal: 'Follow a group chat about weekend plans.',
    action: 'Read a group chat and work out when and where to meet.',
    glyphs: '末空决定提参加园戏爬山迟聊约聚餐厅推建消取邀趟陪通',
    passage: {
      text: '小明：周末有空吗？一起去爬山吧。小红：好啊，几点见？小明：早上八点，在公园门口。爬完山去餐厅聚餐。',
      prompt:
        'Where and when are they meeting? What will they do after the hike?',
      answer:
        'At the park entrance at 8 in the morning. They will eat together at a restaurant.',
    },
  },
  {
    id: 'read-delivery-messages',
    levels: [3, 4],
    goal: 'Read messages about deliveries.',
    action: 'Read a delivery message and find where your order was left.',
    glyphs: '放层单收箱街附检查码接需递取货订付费址盒袋联尽存签',
    passage: {
      text: '您好，您订的货到了。箱子放在一层的取货点，请带上取货码，今天晚上八点以前来取。',
      prompt: 'Where is the box? What do you need to bring, and by when?',
      answer:
        'At the pickup point on the first floor. Bring the pickup code before 8 tonight.',
    },
  },
  {
    id: 'use-booking-apps',
    levels: [4, 5],
    goal: 'Book, pay, and cancel in an app.',
    action: 'Switch an app to Chinese and find the booking screen.',
    glyphs: '预约订取消付费免功价优登账户密确输录惠退款统升载置册搜版享',
    passage: {
      text: '预订成功！请在三十分钟内付款，超时订单将自动取消。登录账户，可享受会员优惠。',
      prompt: 'How long do you have to pay? What happens if you miss it?',
      answer: '30 minutes. After that, the order is canceled automatically.',
    },
  },
  {
    id: 'read-building-notices',
    levels: [4, 5],
    goal: 'Read notices and warnings in buildings.',
    action: 'Read a notice in a lobby or elevator.',
    glyphs: '停止通各户禁入危险内按谅暂扔乱垃圾维修施防闭恢敬占堆墙损漏违罚',
    passage: {
      text: '通知：电梯因维修，本周六上午九点到十一点暂停使用，请走楼梯。施工区域危险，禁止入内。不便之处，敬请谅解。',
      prompt:
        'When is the elevator out of service? What should you use instead?',
      answer: 'This Saturday from 9 to 11 in the morning. Use the stairs.',
    },
  },
  {
    id: 'compare-product-reviews',
    levels: [5, 6],
    goal: 'Compare products using customer reviews.',
    action: 'Read a few reviews before your next purchase.',
    glyphs: '款软硬宽薄损配退摸暗尺齐滑丑挑寸柔粘歪牢劣绒脆棉酷瓷颖',
    passage: {
      text: '第一条：棉质柔软，尺寸合适，穿着很舒服。第二条：颜色比图片暗，洗了两次就破损了，已经退货。',
      prompt:
        'What did the first buyer like? Why did the second buyer return it?',
      answer:
        'The soft cotton, the right size and the comfort. The second found it darker than the picture, and it was damaged after two washes.',
    },
  },
  {
    id: 'read-service-announcements',
    levels: [5, 6],
    goal: 'Read bank and finance announcements.',
    action: 'Read an announcement in a banking app.',
    glyphs: '恢升统敬扣押汇私骗投亏赔欠构率贷额偿股跌储抵涉障纠监督',
    passage: {
      text: '尊敬的客户：系统将于周日凌晨一点至五点升级，期间暂停汇款和还款服务。为防止被骗，请不要向他人透露密码。',
      prompt: 'What can’t you do early on Sunday? What should you never share?',
      answer:
        'Send transfers or make repayments between 1 and 5 in the morning. Never share your password.',
    },
  },
  {
    id: 'follow-the-news',
    levels: [6, 6],
    goal: 'Follow news about current events.',
    action: 'Read the opening paragraph of a news story.',
    glyphs: '灾援疫亡遭击庄撤淹爆涉嫌犯毒罪患症仗抗港夺逃探',
    passage: {
      text: '昨日凌晨，南部山区遭遇洪灾，多个村庄被淹。救援人员已帮助两千多名居民撤离，目前没有人员伤亡。',
      prompt:
        'What happened? How many people were evacuated, and was anyone hurt?',
      answer:
        'A flood hit a mountain area in the south. More than 2,000 residents were evacuated. No one has been reported hurt or killed.',
    },
  },
  {
    id: 'read-contract-terms',
    levels: [6, 6],
    goal: 'Recognize key terms in contracts.',
    action: 'Find the payment and penalty terms in a sample contract.',
    glyphs: '偿纠履额贷岗诺兼薪宅抵股拟妨监督涉凡予障纳',
    passage: {
      text: '乙方应于每月五日前偿还贷款。如未按时履行，每延迟一日，须支付欠款总额千分之一的违约金。',
      prompt: 'When is each payment due? What is the penalty for paying late?',
      answer:
        'Before the 5th of each month. Each day late costs 0.1% of the total amount owed.',
    },
  },
];

// The first family lesson covers only eight characters in the shared preview.
const familyGlyphs =
  '到了我在你哪家儿妈爸哥姐弟妹子回吃饭菜早晚今明天忙等门快别忘告诉路送已经让往';

export const hskMilestoneSource: ReleaseFiles['sources'][number] = {
  id: sourceId,
  title: 'Unwash reading milestones for HSK 1–6',
  publisher: 'Unwash',
  version: 'hsk-milestones-v3',
  accessedOn: '2026-12-27',
  rights: {
    status: 'pending',
    permittedUse:
      'Original milestones and closing passages, checked by the AI agent.',
  },
};

export function buildHskMilestones(
  characters: Map<string, ReleaseFiles['characters'][number]>,
  existing: ReleaseFiles['milestones'],
  readingFor: (glyphs: string[], index: number) => string | undefined,
): Pick<ReleaseFiles, 'milestones' | 'sentences'> {
  const idsFor = (name: string, glyphs: string, [min, max]: number[]) => {
    const ids = [...glyphs].map((glyph) => {
      const row = characters.get(glyph);
      const level = Number(row?.level.slice(4));
      if (!row || !(level >= min! && level <= max!))
        throw new Error(`Milestone ${name} needs ${glyph} from another level.`);
      return row.id;
    });
    // The lower level may already be known, so the upper one must hold enough too.
    const upper = ids.filter((_, index) =>
      characters.get([...glyphs][index]!)!.level.endsWith('-' + max),
    );
    if (
      new Set(ids).size < minMilestoneCharacters ||
      new Set(upper).size < minNewCharacters
    )
      throw new Error(`Milestone ${name} needs more characters.`);
    return ids;
  };
  // Beginners may not know a passage's basic characters yet, so finishing the
  // milestone requires those too. They never come from a harder level.
  const withPassage = (
    ids: string[],
    name: string,
    passage: ReleaseFiles['sentences'][number],
    max: number,
  ) => {
    if (Number(passage.level.slice(4)) > max)
      throw new Error(`The passage for ${name} is above its level.`);
    return [
      ...new Set([...ids, ...passage.spans.map((span) => span.characterId)]),
    ];
  };
  const passages = new Map(
    hskMilestones.map(({ id, passage: { text } }) => [
      id,
      {
        ...lessonSentence(
          { id: 'passage-' + id, text, sourceId },
          characters,
          readingFor,
        ),
        purpose: 'milestone' as const,
      },
    ]),
  );
  const milestones = [
    ...existing.map((milestone) =>
      milestone.id === 'read-family-messages'
        ? {
            ...milestone,
            characterIds: idsFor(milestone.id, familyGlyphs, [1, 2]),
          }
        : milestone,
    ),
    ...hskMilestones.map(({ levels, glyphs, passage, ...milestone }) => ({
      ...milestone,
      minLevel: 'hsk-' + levels[0],
      maxLevel: 'hsk-' + levels[1],
      characterIds: withPassage(
        idsFor(milestone.id, glyphs, levels),
        milestone.id,
        passages.get(milestone.id)!,
        levels[1],
      ),
      challenge: {
        sentenceId: 'passage-' + milestone.id,
        prompt: passage.prompt,
        answer: passage.answer,
      },
      sourceId,
    })),
  ];
  return { milestones, sentences: [...passages.values()] };
}
