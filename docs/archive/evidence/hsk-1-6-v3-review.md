# HSK 1–6 bigger milestones: agent review

**Status:** Live on the hosted site since 2026-12-27. The AI agent reviewed it. No fluent speaker has checked the lists.

- Release: `mandarin-simplified` / `hsk-1-6-v3`, built on `hsk-1-6-v2`
- Candidate SHA-256: `b86b229b3518046e45184ca7271e29b69b9684c6b198a22d67788b77f5df25b6`
- Report SHA-256: `84f8a47139157f996ecdc1b1d245b70859fb73503a3d5aa5dbcde407bd44069f`

## What changed

- Every milestone has more characters on its topic, all from its own levels.
- "Read common dishes and drinks on a menu" is now "Recognize basic foods and drinks." Of 30 common menu items, the old list made 6 fully readable for a learner who knows HSK 1–2. Many food characters are above HSK 4 or outside the syllabus.
- Within each level, characters are ordered by how often they appear in the Jieba word list. Before, most followed the syllabus's pinyin order.
- Four neutral-tone readings (一, 上, 子, 腐) show a different short meaning because the order changed.

Example words, lesson sentences, placement and recordings are the same, so there are no new clips to upload.

The counts below leave out characters from levels under the milestone's range.

| Milestone | Before | Now | Added |
| --- | --- | --- | --- |
| Compare products using customer reviews. | 27 | 82 | 淡浅橙糟荐赞器型形浓均敏匹碎缩裹拼补述似殊窄沉促抢宝贝稳靠灰棕胶纯燥妆扎耗欺妙洁烫晾壶晰噪朴档尚携略捷恰毫盛痕 |
| Find your way around a city. | 36 | 71 | 步店旁头长运交游跟表万准望城船段角环邻阳全故灯更终照该急需必张理借轻平 |
| Follow news about current events. | 24 | 69 | 岸兵残惩闯悲奔逼贸策旱雷焦枪杀审坡肿炎殖抛射潜抑扑截捕捉恶塔陷核攻盛贫衰携巩宴央州灭粒液肺 |
| Follow a group chat about weekend plans. | 25 | 90 | 假季节夏冬春秋拍照音演选择更借冒怕求愿咱饿饱尝奇急心趣特信迎姨响终抱歉逛闹散景庆祝贺光台观堂套棒帅幸伙汗排暖况赢输乒乓播弹艺尤仍原 |
| Recognize basic foods and drinks. | 25 | 66 | 店备慢拿花最准饿饱渴尝筷勺烧清黄平特选择种主干角全心季节重轻必李草净共双加康健法凉 |
| Read notices and warnings in buildings. | 34 | 91 | 厕烟吸窗规管责允许证供示标低底堵严格警扰误排桶温污脱推拉拒抽遵守限碰撞摔慎控设器库阶拆缓沿靠依震伸贴制替宿厦湿稳滑 |
| Recognize key terms in contracts. | 21 | 49 | 财券核呈惩裕委托略截策耗秩审循归启捷谓贯添俱侧携诸殖陷戒 |
| Read dates, times, and prices. | 31 | 54 | 多少几时候分早晚上前后去两买卖东西开关现在生书 |
| Read messages about deliveries. | 26 | 84 | 把搬报必纸张种重轻邮信急借更该全双旧楚终灯段寄标封塑材负责误供购际填拒量桶窗仔细脱温份另低底掉证值价排序程夜获速丢破 |
| Read short family messages. | 38 | 71 | 身体疼药累爷奶妻夫姓笑考睡起喂想爱坐买做看见听说话医院病休息慢意思 |
| Read bank and finance announcements. | 31 | 70 | 限库益亿均征依遵守制织执慎替询述移遗涨余措置控设财策裕券捷核略贸截惩托委启域享 |
| Read transit signs and short travel directions. | 35 | 53 | 关东西前旁步头长运交表错慢留准备万公 |
| Book, pay, and cancel in an app. | 31 | 84 | 座排序改否误式供购规则证格获剩续增填另利折评列批秒限余替移程荐屏库显询途宿设促宝贴描征控器抢类际值责授删档 |

## Lesson simulation

A learner going from HSK 2 to HSK 4 at seven characters a day still has 104 lessons. The four milestones finish by lessons 23, 33, 40 and 55, and HSK 3 also finishes by lesson 55. Under `hsk-1-6-v2` the milestones were done by lesson 20.

The simulation covered every level range at 5, 7 and 10 characters a day, with one milestone order for each. Of about 10,400 lessons, two had fewer than three reading sentences. Both were a beginner's first lesson. The app with `hsk-1-6-v2` also had two.

## Publication

Completed on 2026-12-27:

- [x] Deployed the matching app code through [PR #27](https://github.com/ce13ry/unwash/pull/27).
- [x] Took an encrypted backup of the shared database.
- [x] The project owner published `hsk-1-6-v3` with the [publish command](../../runbooks/s04-curriculum.md#publish-the-next-approved-release). The health check returned 200 afterwards.

Still to do:

- [ ] Sign in on the live site and check the renamed food milestone and the larger milestone counts.

The release can no longer be edited. To go back to `hsk-1-6-v2`, run the publish command with `--undo`.

Finished milestones stay finished. Unfinished ones show more characters left.
