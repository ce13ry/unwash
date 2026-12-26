import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const widths = [320, 390, 1440];
const url = '/s04-fixture.html';
async function reflows(page) {
  expect(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.document.documentElement.clientWidth,
    ),
  ).toBe(true);
}

for (const system of ['pinyin', 'zhuyin']) {
  test(`Traditional ${system} reflows, including long compounds and font fallback`, async ({
    page,
  }, testInfo) => {
    const fonts = new Map();
    page.on('response', async (response) => {
      if (/\.woff2(?:\?|$)/.test(response.url()) && response.ok()) {
        fonts.set(
          response.url().split('/').at(-1),
          (await response.body()).length,
        );
      }
    });
    await page.goto(url);
    await page.getByLabel('Track').selectOption('traditional');
    await page
      .getByRole('combobox', { name: 'Pronunciation', exact: true })
      .selectOption(system);
    await page.getByLabel('Review section').selectOption('pronunciation');
    await expect(page.getByText('公共汽車站')).toBeVisible();
    await expect(
      page
        .getByText(system === 'pinyin' ? 'de' : '˙ㄉㄜ', { exact: true })
        .first(),
    ).toBeVisible();
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 320 ? 800 : 900 });
      await reflows(page);
      await page.screenshot({
        path: testInfo.outputPath(`${width}.png`),
        fullPage: true,
      });
    }
    await page.evaluate(() => globalThis.document.fonts.ready);
    expect(fonts.has('review-tc.woff2')).toBe(true);
    expect(fonts.has('review-zhuyin.woff2')).toBe(system === 'zhuyin');
    const ownFonts = [...fonts.entries()].filter(
      ([name]) => name !== 'review-sc.woff2',
    );
    expect(
      ownFonts.reduce((total, [, bytes]) => total + bytes, 0),
    ).toBeLessThan(150 * 1024);
    await testInfo.attach('font-transfers', {
      body: JSON.stringify(ownFonts),
      contentType: 'application/json',
    });
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      result.violations.map(({ id, nodes }) => ({
        id,
        selectors: nodes.map((node) => node.target),
      })),
    ).toEqual([]);
    await page.route('**/*.woff2', (route) => route.abort());
    await page.setViewportSize({ width: 320, height: 800 });
    await page.reload();
    await page.getByLabel('Track').selectOption('traditional');
    await page
      .getByRole('combobox', { name: 'Pronunciation', exact: true })
      .selectOption(system);
    await page.getByLabel('Review section').selectOption('pronunciation');
    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    await reflows(page);
    await expect(page.getByText('公共汽車站')).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('fallback-large-text.png'),
      fullPage: true,
    });
  });
}

test('audio is user-initiated and the same day can be reviewed in either notation', async ({
  page,
  request,
}) => {
  const requests = [];
  page.on('request', (request) => {
    if (request.url().includes('.mp3')) requests.push(request.url());
  });
  await page.goto(url);
  const play = page.getByRole('button', {
    name: 'Play pronunciation of 车 chē',
  });
  await expect(play).toBeEnabled();
  expect(requests).toHaveLength(0);
  const response = page.waitForResponse(
    (item) =>
      item.request().resourceType() === 'media' &&
      item.url().includes('.mp3') &&
      item.ok(),
  );
  await play.focus();
  await page.keyboard.press('Enter');
  const played = await response;
  expect(played.headers()['content-type']).toContain('audio/mpeg');
  const partial = await request.get(played.url(), {
    headers: { Range: 'bytes=0-31' },
  });
  expect(partial.status()).toBe(206);
  expect((await partial.body()).length).toBe(32);
  await page
    .getByRole('combobox', { name: 'Pronunciation', exact: true })
    .selectOption('zhuyin');
  await expect(page.getByText('ㄔㄜ', { exact: true }).first()).toBeVisible();
  await page.route('**/*.mp3', (route) => route.abort());
  await page.getByLabel('Review section').selectOption('tuesday');
  await page
    .getByRole('button', { name: 'Play pronunciation of 下 xià' })
    .click();
  await expect(
    page.getByText('Pronunciation audio is unavailable.'),
  ).toBeVisible();
});

test('placement marks occurrences and Sunday lists distinct learned characters', async ({
  page,
}) => {
  await page.goto(url);
  await page.getByLabel('Review section').selectOption('placement');
  const occurrence = page
    .getByRole('button', { name: '车', exact: true })
    .first();
  await occurrence.click();
  await expect(occurrence).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Review section').selectOption('sunday');
  await expect(page.getByRole('button')).toHaveCount(30);
  const reveal = page.getByRole('button', { name: '车', exact: true });
  await reveal.click();
  await expect(reveal).toHaveAttribute('aria-expanded', 'true');
  await page.getByLabel('Review section').selectOption('empty');
  await expect(
    page.getByText('There are no new characters to review this week.'),
  ).toBeVisible();
  await page.getByLabel('Review section').selectOption('recordings');
  await expect(
    page.getByRole('button', { name: /^Play pronunciation of/ }),
  ).toHaveCount(65);
});
