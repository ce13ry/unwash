export type Track = 'mandarin-simplified' | 'mandarin-traditional';
export type PronunciationSystem = 'pinyin' | 'zhuyin';
export const trackNames = {
  'mandarin-simplified': 'Simplified Mandarin',
  'mandarin-traditional': 'Traditional Mandarin',
};
export const pronunciationNames = { pinyin: 'Pinyin', zhuyin: 'Zhuyin' };

export type OnboardingState = {
  revision: string | null;
  nextStep:
    | 'track'
    | 'pronunciation'
    | 'placement'
    | 'diagnosis'
    | 'plan'
    | 'locked'
    | 'home';
  track: Track | null;
  pronunciation: PronunciationSystem | null;
  availableTracks: Track[];
};

export type PreferenceChoice =
  | { step: 'track'; track: Track }
  | { step: 'pronunciation'; pronunciation: PronunciationSystem };
export type PreferenceCommand = PreferenceChoice & {
  operationId: string;
  revision: string | null;
};

export class AccountRequestError extends Error {
  constructor(
    readonly status: number,
    readonly appCode?: string,
  ) {
    super('The account request failed.');
  }
}

export async function requestOnboarding(
  getToken: () => Promise<string | null>,
  command?: PreferenceCommand,
  signal?: AbortSignal,
): Promise<OnboardingState> {
  return requestAccountProcedure(
    getToken,
    command ? 'savePreferences' : 'getState',
    command,
    signal,
  );
}

export async function requestAccountProcedure<Result>(
  getToken: () => Promise<string | null>,
  procedure:
    | 'savePreferences'
    | 'getState'
    | 'getDiagnosis'
    | 'saveDiagnosisAnswer'
    | 'confirmPlacement'
    | 'getPlan'
    | 'savePlan'
    | 'rankMilestones'
    | 'confirmOnboarding'
    | 'getReadiness'
    | 'getDashboard'
    | 'setInitialTimezone'
    | 'getToday',
  command?: object,
  signal?: AbortSignal,
): Promise<Result> {
  const token = await getToken();
  if (!token) throw new AccountRequestError(401);

  const router =
    procedure === 'getToday'
      ? 'lesson'
      : ['getReadiness', 'getDashboard', 'setInitialTimezone'].includes(
            procedure,
          )
        ? 'home'
        : 'onboarding';
  const response = await fetch('/api/trpc/' + router + '.' + procedure, {
    headers: {
      authorization: 'Bearer ' + token,
      ...(command ? { 'content-type': 'application/json' } : {}),
    },
    ...(command ? { method: 'POST', body: JSON.stringify(command) } : {}),
    ...(signal ? { signal } : {}),
    cache: 'no-store',
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { data?: { appCode?: string } };
    } | null;
    throw new AccountRequestError(response.status, body?.error?.data?.appCode);
  }
  const body = (await response.json()) as { result: { data: Result } };
  return body.result.data;
}
