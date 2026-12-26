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
    | 'getToday'
    | 'getSession'
    | 'moveCheckpoint'
    | 'completeContextReading'
    | 'claimAchievement'
    | 'markAlreadyKnown'
    | 'getWeekDeck'
    | 'recordPass'
    | 'getAllDeck'
    | 'listCharacters'
    | 'sendBackToLearn'
    | 'openReview'
    | 'completeReview',
  command?: object,
  signal?: AbortSignal,
): Promise<Result> {
  const token = await getToken();
  if (!token) throw new AccountRequestError(401);

  const router = [
    'getToday',
    'getSession',
    'moveCheckpoint',
    'completeContextReading',
    'claimAchievement',
    'markAlreadyKnown',
  ].includes(procedure)
    ? 'lesson'
    : ['getReadiness', 'getDashboard', 'setInitialTimezone'].includes(procedure)
      ? 'home'
      : ['getWeekDeck', 'recordPass', 'getAllDeck'].includes(procedure)
        ? 'practice'
        : ['listCharacters', 'sendBackToLearn'].includes(procedure)
          ? 'library'
          : ['openReview', 'completeReview'].includes(procedure)
            ? 'weekly'
            : 'onboarding';
  const query = ['getSession', 'listCharacters'].includes(procedure);
  const path = '/api/trpc/' + router + '.' + procedure;
  const response = await fetch(
    query
      ? path + '?' + new URLSearchParams({ input: JSON.stringify(command) })
      : path,
    {
      headers: {
        authorization: 'Bearer ' + token,
        ...(command && !query ? { 'content-type': 'application/json' } : {}),
      },
      ...(command && !query
        ? { method: 'POST', body: JSON.stringify(command) }
        : {}),
      ...(signal ? { signal } : {}),
      cache: 'no-store',
    },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { data?: { appCode?: string } };
    } | null;
    throw new AccountRequestError(response.status, body?.error?.data?.appCode);
  }
  const body = (await response.json()) as { result: { data: Result } };
  return body.result.data;
}
