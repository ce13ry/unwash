/**
 * Lists visible controls smaller than the 44px touch target. Characters and
 * links inside running text follow the line height, as WCAG 2.5.8 allows.
 * Calendar days are tall but narrow, because seven must fit across a phone.
 */
export const smallTouchTargets = (page) =>
  page.evaluate(() =>
    [...globalThis.document.querySelectorAll('button, select, summary, input')]
      .filter(
        (element) =>
          element.checkVisibility() &&
          !element.matches('.context-character, .activity-grid button') &&
          element.textContent !== 'Sign in fixture',
      )
      .map((element) => {
        const target = element.matches('[type=radio], [type=checkbox]')
          ? (element.closest('label') ?? element)
          : element;
        const { width, height } = target.getBoundingClientRect();
        return {
          name: (target.ariaLabel || target.textContent || target.id).trim(),
          width: Math.round(width),
          height: Math.round(height),
        };
      })
      .filter(({ width, height }) => width < 44 || height < 44),
  );
