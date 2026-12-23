export const S01_PREVIEW_HARNESS_PATH = '/__s01/verify';

export function shouldLoadS01PreviewHarness(
  appEnvironment: string | undefined,
  pathname: string,
) {
  return appEnvironment === 'preview' && pathname === S01_PREVIEW_HARNESS_PATH;
}
