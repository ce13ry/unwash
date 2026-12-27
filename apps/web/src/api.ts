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
    readonly detail?: string,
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
    | 'getActivityMonth'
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
    | 'listFinishedMilestones'
    | 'sendBackToLearn'
    | 'openReview'
    | 'completeReview'
    | 'getReport'
    | 'getSettings'
    | 'updateBundleSize'
    | 'reorderMilestones'
    | 'updateTimezone'
    | 'getDevice'
    | 'enable'
    | 'setTime'
    | 'disable',
  command?: object,
  signal?: AbortSignal,
): Promise<Result> {
  const token = await getToken();
  if (!token) throw new AccountRequestError(401);

  const settings = [
    'getSettings',
    'updateBundleSize',
    'reorderMilestones',
    'updateTimezone',
  ].includes(procedure);
  const reminders = ['getDevice', 'enable', 'setTime', 'disable'].includes(
    procedure,
  );
  const router = settings
    ? 'settings'
    : reminders
      ? 'reminders'
      : [
            'getToday',
            'getSession',
            'moveCheckpoint',
            'completeContextReading',
            'claimAchievement',
            'markAlreadyKnown',
          ].includes(procedure)
        ? 'lesson'
        : [
              'getReadiness',
              'getDashboard',
              'getActivityMonth',
              'setInitialTimezone',
            ].includes(procedure)
          ? 'home'
          : ['getWeekDeck', 'recordPass', 'getAllDeck'].includes(procedure)
            ? 'practice'
            : [
                  'listCharacters',
                  'listFinishedMilestones',
                  'sendBackToLearn',
                ].includes(procedure)
              ? 'library'
              : ['openReview', 'completeReview', 'getReport'].includes(
                    procedure,
                  )
                ? 'weekly'
                : 'onboarding';
  const queryWithInput = [
    'getSession',
    'listCharacters',
    'getActivityMonth',
    'getReport',
  ].includes(procedure);
  const path =
    '/api/trpc/' +
    router +
    '.' +
    (procedure === 'getSettings' ? 'get' : procedure);
  const response = await fetch(
    queryWithInput
      ? path + '?' + new URLSearchParams({ input: JSON.stringify(command) })
      : path,
    {
      headers: {
        authorization: 'Bearer ' + token,
        ...(command && !queryWithInput
          ? { 'content-type': 'application/json' }
          : {}),
      },
      ...(command && !queryWithInput
        ? { method: 'POST', body: JSON.stringify(command) }
        : {}),
      ...(signal ? { signal } : {}),
      cache: 'no-store',
    },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string; data?: { appCode?: string } };
    } | null;
    throw new AccountRequestError(
      response.status,
      body?.error?.data?.appCode,
      body?.error?.message,
    );
  }
  const body = (await response.json()) as { result: { data: Result } };
  return body.result.data;
}
