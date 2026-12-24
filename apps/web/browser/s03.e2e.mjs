import { URL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const viewports = [
  { width: 320, height: 800 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];

async function expectUsableLayout(page) {
  expect(
    await page.evaluate(() => {
      const { documentElement } = globalThis.document;
      return documentElement.scrollWidth <= documentElement.clientWidth;
    }),
  ).toBe(true);
  const grid = await page.locator('.design-grid').boundingBox();
  const character = await page.locator('.design-han--display').boundingBox();
  expect(grid).not.toBeNull();
  expect(character).not.toBeNull();
  expect(grid.width).toBeCloseTo(grid.height);
  expect(character.width).toBeLessThan(grid.width);
  expect(character.height).toBeLessThan(grid.height);
  for (const target of await page.locator('button, a[href]').all()) {
    const box = await target.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
}

for (const [fixtureCase, longReading, expectedFonts] of [
  [
    'hans-pinyin',
    'Hànyǔ Shuǐpíng Kǎoshì',
    ['inter-latin', 'noto-serif-sc', 'noto-serif-tc'],
  ],
  [
    'hant-zhuyin',
    'ㄏㄢˋ ㄩˇ ㄕㄨㄟˇ ㄆㄧㄥˊ ㄎㄠˇ ㄕˋ',
    ['inter-latin', 'noto-serif-sc', 'noto-serif-tc'],
  ],
]) {
  test(`${fixtureCase} responsive fixture, font loading, and axe scan`, async ({
    page,
    baseURL,
  }, testInfo) => {
    const unexpectedRequests = [];
    const fontResponses = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (
        url.origin !== baseURL ||
        url.pathname.startsWith('/api/') ||
        request.resourceType() === 'media'
      ) {
        unexpectedRequests.push(request.url());
      }
    });
    page.on('response', (response) => {
      if (response.request().resourceType() === 'font')
        fontResponses.push(response);
    });

    await page.setViewportSize(viewports[0]);
    await page.goto(`/s03-fixture.html?case=${fixtureCase}`);
    await page.evaluate(async () => {
      await globalThis.document.fonts.ready;
    });
    const reading = page.locator(
      '.fixture-compounds li:last-child .design-pronunciation',
    );
    await expect(reading).toBeVisible();
    await expect(reading).toHaveText(longReading);
    await expect(page.locator('.design-grid')).toHaveCSS('width', '160px');
    await expect(page.locator('.design-han--display')).toHaveCSS(
      'font-size',
      '80px',
    );
    for (const [index, viewport] of viewports.entries()) {
      await page.setViewportSize(viewport);
      await expectUsableLayout(page);
      if (viewport.width <= 390) {
        await expect(
          page.getByRole('region', { name: 'Han Chinese' }),
        ).toBeInViewport({ ratio: 1 });
      }
      await page.screenshot({
        path: testInfo.outputPath(
          `${index}-${viewport.width}x${viewport.height}.png`,
        ),
        fullPage: true,
      });
    }

    await page.setViewportSize(viewports[0]);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      })),
    ).toEqual([]);

    const fontFiles = await Promise.all(
      fontResponses.map(async (response) => ({
        name: new URL(response.url()).pathname.split('/').at(-1),
        bytes: (await response.body()).byteLength,
      })),
    );
    for (const family of expectedFonts) {
      expect(
        fontFiles.some(({ name }) => name === `unwash-${family}.woff2`),
      ).toBe(true);
    }
    expect(
      fontFiles.reduce((total, { bytes }) => total + bytes, 0),
    ).toBeLessThanOrEqual(150 * 1024);
    await testInfo.attach('font-transfer', {
      contentType: 'application/json',
      body: JSON.stringify(fontFiles, null, 2),
    });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Home' })).toBeFocused();
    await page.keyboard.press('Tab');
    const audio = page
      .getByRole('button', { name: 'Play pronunciation' })
      .first();
    await expect(audio).toBeFocused();
    await expect(audio).toHaveCSS('outline-style', 'solid');
    await expect(audio).toHaveCSS('transition-duration', '0s');
    await page.screenshot({ path: testInfo.outputPath('keyboard-focus.png') });
    await page.keyboard.press('Space');
    await expect(
      page.getByText('Pronunciation requested in the fixture.'),
    ).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('button', { name: 'Next', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Next selected in the fixture.')).toBeVisible();
    await page.keyboard.press('Tab');
    const alreadyKnow = page.getByRole('button', {
      name: 'I Already Know This Character',
    });
    await expect(alreadyKnow).toBeFocused();
    await expect(alreadyKnow).toHaveCSS('text-decoration-line', 'underline');
    await page.keyboard.press('Space');
    await expect(
      page.getByText('Already Know selected in the fixture.'),
    ).toBeVisible();
    expect(unexpectedRequests).toEqual([]);
  });

  test(`${fixtureCase} fits at 320px with larger type and blocked fonts`, async ({
    page,
  }) => {
    await page.setViewportSize(viewports[0]);
    await page.route('**/*.woff2', (route) => route.abort());
    await page.goto(`/s03-fixture.html?case=${fixtureCase}`);
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    const reading = page.locator(
      '.fixture-compounds li:last-child .design-pronunciation',
    );
    await expect(reading).toBeVisible();
    await expect(reading).toHaveText(longReading);
    if (fixtureCase === 'hant-zhuyin') {
      await expect(reading.locator('.design-zhuyin-syllable')).toHaveText(
        longReading.split(' '),
      );
      for (const syllable of await reading
        .locator('.design-zhuyin-syllable')
        .all()) {
        await expect(syllable).toHaveCSS('white-space', 'nowrap');
      }
    }
    await expectUsableLayout(page);
  });
}
