# HSK 1–6 closing passages: agent review

**Status:** Live on the hosted site since 2026-12-27. The AI agent reviewed it, as the project owner directed. No fluent speaker has checked the text.

- Release: `mandarin-simplified` / `hsk-1-6-v2`, built on `hsk-1-6-v1`
- Candidate SHA-256: `594d9c0454ad52da7a02354a2c82f8c699c2e8ca8606ea0b80c9ec56b665bf6f`
- Report SHA-256: `fd199dda1b6cb55467f9616da9159c828343c90ddcee068dda8ce21521f4a937`

## What changed

Eleven of the 13 milestones ended with only a suggestion. Each now ends with an original passage, a question and an answer. Characters, readings, words, lesson sentences, placement and recordings are the same as in `hsk-1-6-v1`, so there are no new clips to upload.

A passage only uses characters its milestone teaches. Its basic characters, such as 的 or 一, were added to the milestone, including ones from easier levels. A beginner therefore learns them before the passage appears. Learners who already know those levels have nothing extra to learn. No passage uses a character above its milestone's level.

Milestones finished under an earlier release keep the content they were earned with.

| Milestone | Passage | Question | Answer |
| --- | --- | --- | --- |
| Compare products using customer reviews. | 第一条：棉质柔软，尺寸合适，穿着很舒服。第二条：颜色比图片暗，洗了两次就破损了，已经退货。 | What did the first buyer like? Why did the second buyer return it? | The soft cotton, the right size and the comfort. The second found it darker than the picture, and it was damaged after two washes. |
| Find your way around a city. | 从地铁站南门出来，向左走两百米，过街以后再往右走。旅馆就在公园对面。 | Which subway exit do you take? What is the hotel across from? | The south exit. The hotel is across from a park. |
| Follow news about current events. | 昨日凌晨，南部山区遭遇洪灾，多个村庄被淹。救援人员已帮助两千多名居民撤离，目前没有人员伤亡。 | What happened? How many people were evacuated, and was anyone hurt? | A flood hit a mountain area in the south. More than 2,000 residents were evacuated. No one has been reported hurt or killed. |
| Follow a group chat about weekend plans. | 小明：周末有空吗？一起去爬山吧。小红：好啊，几点见？小明：早上八点，在公园门口。爬完山去餐厅聚餐。 | Where and when are they meeting? What will they do after the hike? | At the park entrance at 8 in the morning. They will eat together at a restaurant. |
| Read common dishes and drinks on a menu. | 菜单：羊肉饺子，一盘三十元；冰咖啡，一杯十八元；黑啤酒，一瓶十五元；香蕉蛋糕，一块二十元。 | What is in the dumplings? How much is an iced coffee? | Lamb. An iced coffee is ¥18. |
| Read notices and warnings in buildings. | 通知：电梯因维修，本周六上午九点到十一点暂停使用，请走楼梯。施工区域危险，禁止入内。不便之处，敬请谅解。 | When is the elevator out of service? What should you use instead? | This Saturday from 9 to 11 in the morning. Use the stairs. |
| Recognize key terms in contracts. | 乙方应于每月五日前偿还贷款。如未按时履行，每延迟一日，须支付欠款总额千分之一的违约金。 | When is each payment due? What is the penalty for paying late? | Before the 5th of each month. Each day late costs 0.1% of the total amount owed. |
| Read dates, times, and prices. | 十月二十日，星期二，下午三点半。茶，八元。水果，二十五元。 | When was this receipt printed? How much was the tea? | Tuesday, October 20, at 3:30 in the afternoon. The tea was ¥8. |
| Read messages about deliveries. | 您好，您订的货到了。箱子放在一层的取货点，请带上取货码，今天晚上八点以前来取。 | Where is the box? What do you need to bring, and by when? | At the pickup point on the first floor. Bring the pickup code before 8 tonight. |
| Read bank and finance announcements. | 尊敬的客户：系统将于周日凌晨一点至五点升级，期间暂停汇款和还款服务。为防止被骗，请不要向他人透露密码。 | What can’t you do early on Sunday? What should you never share? | Send transfers or make repayments between 1 and 5 in the morning. Never share your password. |
| Book, pay, and cancel in an app. | 预订成功！请在三十分钟内付款，超时订单将自动取消。登录账户，可享受会员优惠。 | How long do you have to pay? What happens if you miss it? | 30 minutes. After that, the order is canceled automatically. |

The agent checked the wording, the answers, and the reading chosen for each character, including 还 (huán), 处 (chù) and 应 (yīng).

## Publication

Completed on 2026-12-27:

- [x] Deployed the matching app code through [PR #21](https://github.com/ce13ry/unwash/pull/21).
- [x] Took an encrypted backup of the shared database.
- [x] Published `hsk-1-6-v2` with the [publish command](../../runbooks/s04-curriculum.md#publish-the-next-approved-release). The health check returned 200 afterwards.

Still to do:

- [ ] Take a new account through placement and a first lesson on the live site.

The release can no longer be edited. To go back to `hsk-1-6-v1`, run the publish command with `--undo`.
