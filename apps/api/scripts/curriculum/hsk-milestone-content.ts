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
}[] = [
  {
    id: 'read-dates-and-prices',
    levels: [1, 1],
    goal: 'Read dates, times, and prices.',
    action: 'Read the date and price on a receipt.',
    glyphs: '一二三四五六七八九十百零年月日星期点半今明昨天钱块元',
  },
  {
    id: 'order-from-menus',
    levels: [2, 3],
    goal: 'Read common dishes and drinks on a menu.',
    action: 'Find a dish and a drink you like on a Chinese menu.',
    glyphs: '鱼肉红绿黑咖啡酒冰饺糕瓜甜糖香蕉鲜啤羊瓶碗盘饮料单',
  },
  {
    id: 'find-your-way',
    levels: [2, 3],
    goal: 'Find your way around a city.',
    action: 'Follow written directions to a place near you.',
    glyphs:
      '路站场地铁旅馆门近远进离走左右往从过园街层附北南向直换接骑汽辆河海安检',
  },
  {
    id: 'make-plans-in-chat',
    levels: [3, 4],
    goal: 'Follow a group chat about weekend plans.',
    action: 'Read a group chat and work out when and where to meet.',
    glyphs: '末空决定提参加园戏爬山迟聊约聚餐厅推建消取邀趟陪通',
  },
  {
    id: 'read-delivery-messages',
    levels: [3, 4],
    goal: 'Read messages about deliveries.',
    action: 'Read a delivery message and find where your order was left.',
    glyphs: '放层单收箱街附检查码接需递取货订付费址盒袋联尽存签',
  },
  {
    id: 'use-booking-apps',
    levels: [4, 5],
    goal: 'Book, pay, and cancel in an app.',
    action: 'Switch an app to Chinese and find the booking screen.',
    glyphs: '预约订取消付费免功价优登账户密确输录惠退款统升载置册搜版享',
  },
  {
    id: 'read-building-notices',
    levels: [4, 5],
    goal: 'Read notices and warnings in buildings.',
    action: 'Read a notice in a lobby or elevator.',
    glyphs: '停止通各户禁入危险内按谅暂扔乱垃圾维修施防闭恢敬占堆墙损漏违罚',
  },
  {
    id: 'compare-product-reviews',
    levels: [5, 6],
    goal: 'Compare products using customer reviews.',
    action: 'Read a few reviews before your next purchase.',
    glyphs: '款软硬宽薄损配退摸暗尺齐滑丑挑寸柔粘歪牢劣绒脆棉酷瓷颖',
  },
  {
    id: 'read-service-announcements',
    levels: [5, 6],
    goal: 'Read bank and finance announcements.',
    action: 'Read an announcement in a banking app.',
    glyphs: '恢升统敬扣押汇私骗投亏赔欠构率贷额偿股跌储抵涉障纠监督',
  },
  {
    id: 'follow-the-news',
    levels: [6, 6],
    goal: 'Follow news about current events.',
    action: 'Read the opening paragraph of a news story.',
    glyphs: '灾援疫亡遭击庄撤淹爆涉嫌犯毒罪患症仗抗港夺逃探',
  },
  {
    id: 'read-contract-terms',
    levels: [6, 6],
    goal: 'Recognize key terms in contracts.',
    action: 'Find the payment and penalty terms in a sample contract.',
    glyphs: '偿纠履额贷岗诺兼薪宅抵股拟妨监督涉凡予障纳',
  },
];

// The first family lesson covers only eight characters in the shared preview.
const familyGlyphs =
  '到了我在你哪家儿妈爸哥姐弟妹子回吃饭菜早晚今明天忙等门快别忘告诉路送已经让往';

export const hskMilestoneSource: ReleaseFiles['sources'][number] = {
  id: sourceId,
  title: 'Unwash reading milestones for HSK 1–6',
  publisher: 'Unwash',
  version: 'hsk-milestones-preview-v2',
  accessedOn: '2026-12-26',
  rights: {
    status: 'pending',
    permittedUse: 'Original local preview milestones awaiting fluent review.',
  },
};

export function buildHskMilestones(
  characters: Map<string, ReleaseFiles['characters'][number]>,
  existing: ReleaseFiles['milestones'],
): ReleaseFiles['milestones'] {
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
  return [
    ...existing.map((milestone) =>
      milestone.id === 'read-family-messages'
        ? {
            ...milestone,
            characterIds: idsFor(milestone.id, familyGlyphs, [1, 2]),
          }
        : milestone,
    ),
    ...hskMilestones.map(({ levels, glyphs, ...milestone }) => ({
      ...milestone,
      minLevel: 'hsk-' + levels[0],
      maxLevel: 'hsk-' + levels[1],
      characterIds: idsFor(milestone.id, glyphs, levels),
      sourceId,
    })),
  ];
}
