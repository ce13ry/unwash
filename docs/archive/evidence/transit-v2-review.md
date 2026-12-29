# Transit content, second draft: owner review

**Status:** The project owner approved the content and its use in the repository and app on 2026-12-26. It was published to the shared database on 2026-12-27 and replaced the same day by [`hsk-1-6-v1`](hsk-1-6-v1-review.md). This covers Simplified Mandarin only.

- Candidate SHA-256: `dd6eecd0a69ffdb8eac558f67073a6fa7d704b88022db37985ec21110be2d2b7`
- Report SHA-256: `a270830df7336608a82d40b7fd4fb61ab49bbef00a32945ee2e9d5dee790c367`

## What changed

- **Teaching order:** 了, 请, 我, 你 and 在 move from the supporting characters into the transit milestone, which grows from 30 to 35 characters. 次, 去 and the station characters also shift slightly so each lesson can form natural lines. The other 28 supporting characters keep their relative order.
- **Sentences:** 67 new lines join the 18 approved lesson lines.
- **Example words:** 19 new words and five reused ones give all 63 characters at least one. Previously 29 had none.
- **Unchanged:** characters, readings, audio and placement questions.

## Result

The check simulates every level range at 5 to 10 characters per day, for learners who mark none, some or most characters as Already Know. Lessons with fewer than three sentences fell from 261 to 0. Run it again with:

```powershell
corepack pnpm --filter @unwash/api curriculum:coverage mandarin-simplified transit-v2
```

## Teaching priority

The app stores a priority for each character, not lessons. It builds each lesson from the learner’s range, pace, milestone ranking and progress. This table simulates one new learner covering HSK 1–3 at five characters per day. Bold marks the characters moved earlier.

| Simulated day | Characters |
| --- | --- |
| 1 | 车 到 **了** 门 开 |
| 2 | 上 **我** 下 **请** 出 |
| 3 | 口 进 **在** 后 **你** |
| 4 | 左 右 边 走 路 |
| 5 | 去 地 铁 站 等 |
| 6 | 买 票 钱 多 少 |
| 7 | 这 那 哪 回 次 |
| 8 | 从 前 面 往 有 |
| 9 | 一 条 吗 每 天 |
| 10 | 坐 两 个 人 的 |
| 11 | 不 家 儿 今 是 |
| 12 | 就 公 共 汽 行 |
| 13 | 银 李 里 |

## New sentences

Mark any line that sounds unnatural or has the wrong meaning. The translations are for review only and are not shown in the app.

| # | Sentence | Meaning |
| --- | --- | --- |
| 1 | 车开了。 | The vehicle left. |
| 2 | 门开了。 | The door opened. |
| 3 | 车门开了。 | The vehicle door opened. |
| 4 | 上车了。 | All aboard. |
| 5 | 请上车。 | Please get on. |
| 6 | 我上车了。 | I got on. |
| 7 | 我下车了。 | I got off. |
| 8 | 请开门。 | Please open the door. |
| 9 | 我出门了。 | I've left the house. |
| 10 | 出口到了。 | We've reached the exit. |
| 11 | 我在门口。 | I'm at the door. |
| 12 | 请进。 | Please come in. |
| 13 | 后门开了。 | The back door opened. |
| 14 | 我在后边。 | I'm at the back. |
| 15 | 你到了，请下车。 | You've arrived, please get off. |
| 16 | 你在左边，我在右边。 | You're on the left, I'm on the right. |
| 17 | 请走右边。 | Please take the right side. |
| 18 | 我在路上。 | I'm on my way. |
| 19 | 出口在左边。 | The exit is on the left. |
| 20 | 我去地铁站。 | I'm going to the subway station. |
| 21 | 地铁到了。 | The subway has arrived. |
| 22 | 请在门口等我。 | Please wait for me at the door. |
| 23 | 我走路去。 | I'm going on foot. |
| 24 | 多少钱？ | How much is it? |
| 25 | 我去买票。 | I'm going to buy a ticket. |
| 26 | 车票多少钱？ | How much is the ticket? |
| 27 | 车在这边。 | The vehicle is over here. |
| 28 | 请走这边。 | This way, please. |
| 29 | 这多少钱？ | How much is this? |
| 30 | 你去哪？ | Where are you going? |
| 31 | 我在那边等你。 | I'll wait for you over there. |
| 32 | 我回去了。 | I went back. |
| 33 | 下次我去买票。 | Next time I'll go and buy the tickets. |
| 34 | 这次我请你。 | This time it's my treat. |
| 35 | 前面有车。 | There's a vehicle ahead. |
| 36 | 请往前走。 | Please walk forward. |
| 37 | 出口在前面。 | The exit is ahead. |
| 38 | 你去吗？ | Are you going? |
| 39 | 前面有一条路。 | There's a road ahead. |
| 40 | 你每天去吗？ | Do you go every day? |
| 41 | 车上有两个人。 | There are two people in the vehicle. |
| 42 | 我坐地铁去。 | I'm taking the subway. |
| 43 | 我的车到了。 | My ride is here. |
| 44 | 请坐。 | Please sit down. |
| 45 | 今天我不去。 | I'm not going today. |
| 46 | 今天人不多。 | There aren't many people today. |
| 47 | 你家在哪儿？ | Where is your home? |
| 48 | 你是哪儿人？ | Where are you from? |
| 49 | 我回家了。 | I've gone home. |
| 50 | 从这儿到我家有两公里。 | It's two kilometres from here to my home. |
| 51 | 我家就在前面。 | My home is just ahead. |
| 52 | 车里有人。 | There's someone in the vehicle. |
| 53 | 我坐公共汽车去。 | I'm going by bus. |
| 54 | 行，我去。 | OK, I'll go. |
| 55 | 银行在哪里？ | Where is the bank? |
| 56 | 行李在车里。 | The luggage is in the vehicle. |
| 57 | 我的行李在哪里？ | Where is my luggage? |
| 58 | 出口在后边。 | The exit is at the back. |
| 59 | 我去后边。 | I'm going to the back. |
| 60 | 你有车吗？ | Do you have a car? |
| 61 | 你前天去了吗？ | Did you go the day before yesterday? |
| 62 | 车里人多吗？ | Are there many people in the vehicle? |
| 63 | 你在哪里？ | Where are you? |
| 64 | 我这就去。 | I'm on my way now. |
| 65 | 这是我的行李。 | This is my luggage. |
| 66 | 我去银行。 | I'm going to the bank. |
| 67 | 我在银行门口等你。 | I'll wait for you at the bank entrance. |

## New example words

These appear on teaching cards. The app shows the word and its pronunciation without the translation.

| Word | Pinyin | Meaning | Shown on |
| --- | --- | --- | --- |
| 到了 | dào le | arrived | 了 |
| 请坐 | qǐng zuò | please sit | 请 坐 |
| 从前 | cóng qián | in the past | 从 |
| 往前 | wǎng qián | forward | 往 |
| 有钱 | yǒu qián | rich | 有 |
| 一次 | yí cì | once | 一 |
| 两条 | liǎng tiáo | two (long, thin things) | 条 |
| 你家 | nǐ jiā | your home | 你 |
| 去吗 | qù ma | going? | 吗 |
| 在家 | zài jiā | at home | 在 |
| 每天 | měi tiān | every day | 每 天 |
| 今天 | jīn tiān | today | 今 |
| 两个 | liǎng gè | two (of something) | 两 个 |
| 家人 | jiā rén | family member | 人 |
| 不少 | bù shǎo | quite a few | 不 |
| 哪儿 | nǎ er | where | 儿 |
| 就是 | jiù shì | exactly; is indeed | 就 是 |
| 公共 | gōng gòng | public | 公 共 |
| 汽车 | qì chē | car | 汽 |

Five words already in the app now also appear on another card: 前门 on 前, 后面 on 面, 我的 on 我, 回家 on 家, and 哪里 on 里.

Check two pronunciations in particular. 一次 uses the spoken tone, yí cì. 哪儿 displays as nǎ er because the app shows one syllable per character. Standard Pinyin is nǎr.

## Before publishing

- [x] Owner approved the teaching order, sentences and example words, and their rights.
- [x] Owner approved the 35-character achievement.
- [x] Publication rehearsed on a disposable local database, replacing `s04-transit-v1` as the active release.
- [x] Published to the shared database on 2026-12-27.
