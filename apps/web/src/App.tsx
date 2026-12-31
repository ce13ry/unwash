import {
  ClerkFailed,
  ClerkLoaded,
  ClerkLoading,
  ClerkProvider,
  SignIn,
  useAuth,
  useClerk,
} from '@clerk/react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { v7 } from 'uuid';
import {
  AccountRequestError,
  offerPronunciationChoice,
  requestOnboarding,
  pronunciationNames,
  trackNames,
  type OnboardingState,
  type PreferenceChoice,
  type PreferenceCommand,
  type PronunciationSystem,
  type Track,
} from './api';
import {
  Button,
  Card,
  CharacterDisplay,
  PageShell,
  ProgressIndicator,
  Pronunciation,
} from './design/primitives';
import { validatePublicEnvironment } from './environment';
import { isReadingGoalsPreview } from './reading-goals-preview';
import { useTrackFont } from './use-character-fonts';
import { Diagnosis } from './Diagnosis';
import { LearningPlan } from './LearningPlan';
import { HomeSkeleton, LearningHome } from './LearningHome';
import { AccountData } from './AccountData';
import { releaseOtherLearner, removeDevice } from './reminders';
import './styles.css';

const environment = validatePublicEnvironment(import.meta.env);
const paths = {
  track: '/onboarding/track',
  pronunciation: '/onboarding/pronunciation',
  placement: '/onboarding',
  diagnosis: '/onboarding/placement',
  plan: '/onboarding',
  locked: '/onboarding',
  home: '/home',
};

const preferencesStep = offerPronunciationChoice ? 'pronunciation' : 'track';

function StartupSkeleton() {
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  return (
    <PageShell
      title="Unwash"
      className="home-shell"
      header={
        <div className="account-bar">
          <span className="account-brand">Unwash</span>
          <span ref={setHeaderSlot} />
        </div>
      }
    >
      <HomeSkeleton headerSlot={headerSlot} />
    </PageShell>
  );
}

function SignedInAccount() {
  const { getToken, userId } = useAuth();
  const clerk = useClerk();
  const [account, setAccount] = useState<OnboardingState | null>(null);
  useTrackFont(account?.track);
  const [path, setPath] = useState(window.location.pathname);
  const [reload, setReload] = useState(0);
  const [issue, setIssue] = useState<
    'load' | 'save' | 'stale' | 'expired' | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const [lessonDirty, setLessonDirty] = useState(false);
  const pending = useRef<PreferenceCommand | null>(null);
  const submitting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const unavailable = useRef<HTMLParagraphElement>(null);
  const completionChannel = useRef<BroadcastChannel | null>(null);

  const refresh = useCallback(() => {
    setAccount(null);
    setReload((count) => count + 1);
  }, []);

  useEffect(() => {
    void releaseOtherLearner(String(userId)).catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (!window.BroadcastChannel) return;
    const channel = new BroadcastChannel('unwash-onboarding');
    completionChannel.current = channel;
    channel.onmessage = ({ data }) => {
      if (data === 'completed') refresh();
    };
    return () => {
      completionChannel.current = null;
      channel.close();
    };
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    void requestOnboarding(getToken, undefined, controller.signal)
      .then((state) => {
        if (!controller.signal.aborted) setAccount(state);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setIssue(
            error instanceof AccountRequestError && error.status === 401
              ? 'expired'
              : 'load',
          );
        }
      });
    return () => controller.abort();
  }, [getToken, reload]);

  useEffect(() => {
    if (issue === 'expired') unavailable.current?.focus();
  }, [issue]);

  useEffect(() => {
    const onBackOrForward = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onBackOrForward);
    return () => window.removeEventListener('popstate', onBackOrForward);
  }, []);

  let step = account?.nextStep;
  if (step && step !== 'locked' && step !== 'home') {
    if (path === paths.track) step = 'track';
    if (
      path === paths.pronunciation &&
      (step === 'placement' || step === 'diagnosis' || step === 'plan')
    )
      step = 'pronunciation';
    if (path === paths.diagnosis && (step === 'placement' || step === 'plan'))
      step = 'diagnosis';
    // The track screen also saves pronunciation while that choice is hidden.
    if (step === 'pronunciation' && !offerPronunciationChoice) step = 'track';
  }

  useEffect(() => {
    if (!step) return;
    if (window.location.pathname !== paths[step])
      window.history.replaceState(null, '', paths[step]);
    heading.current?.focus();
  }, [path, step]);

  function navigate(next: keyof typeof paths) {
    if (window.location.pathname !== paths[next])
      window.history.pushState(null, '', paths[next]);
    setPath(paths[next]);
  }

  async function signOut() {
    setSignOutFailed(false);
    // A shared device must not keep showing this learner's reminders.
    await removeDevice(getToken).catch(() => {});
    try {
      await clerk.signOut({ redirectUrl: '/' });
    } catch {
      setSignOutFailed(true);
    }
  }

  useEffect(() => {
    if (!lessonDirty) return;
    const confirmExit = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', confirmExit);
    return () => window.removeEventListener('beforeunload', confirmExit);
  }, [lessonDirty]);

  async function send(current: OnboardingState, choice: PreferenceChoice) {
    const previous = pending.current;
    const sameChoice =
      choice.step === 'track'
        ? previous?.step === 'track' && previous.track === choice.track
        : previous?.step === 'pronunciation' &&
          previous.pronunciation === choice.pronunciation;
    const command =
      previous && sameChoice && previous.revision === current.revision
        ? previous
        : { ...choice, revision: current.revision, operationId: v7() };
    pending.current = command;
    const state = await requestOnboarding(getToken, command);
    pending.current = null;
    setAccount(state);
    return state;
  }

  async function save(choice: PreferenceChoice) {
    if (!account || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setIssue(null);

    try {
      let state = account;
      // After a failed pronunciation save, the track is already stored.
      const trackStored =
        !offerPronunciationChoice &&
        choice.step === 'track' &&
        state.nextStep === 'pronunciation' &&
        state.track === choice.track;
      if (!trackStored) state = await send(state, choice);
      if (!offerPronunciationChoice && state.nextStep === 'pronunciation')
        state = await send(state, {
          step: 'pronunciation',
          pronunciation: state.pronunciation ?? 'pinyin',
        });
      navigate(state.nextStep);
    } catch (error) {
      const status = error instanceof AccountRequestError ? error.status : null;
      if (status === 401) {
        setAccount(null);
        setIssue('expired');
      } else if (status === 409 || status === 400) {
        pending.current = null;
        setIssue('stale');
        refresh();
      } else {
        setIssue('save');
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  if (!account && issue !== 'load' && issue !== 'expired')
    return <StartupSkeleton />;

  // Home signs out from Settings and shows its Settings button in the header.
  const onHome = issue !== 'expired' && step === 'home';
  const signOutButton = (
    <Button variant="secondary" onClick={() => void signOut()}>
      Sign out
    </Button>
  );
  const signOutAlert = signOutFailed && (
    <p role="alert">Sign-out failed. Try again.</p>
  );
  const actions = (
    <div className="account-bar">
      <span className="account-brand">Unwash</span>
      {!onHome && signOutButton}
      <span ref={setHeaderSlot} />
    </div>
  );
  const accountData = (
    <AccountData
      getToken={getToken}
      onBlocked={() => setIssue('expired')}
      onDeleted={() => void signOut()}
      showCharacterDownload={step === 'home'}
    />
  );

  return (
    <PageShell
      title={step === 'home' ? 'Home' : 'Set up your account'}
      header={actions}
      className={step === 'home' ? 'home-shell' : ''}
    >
      {isReadingGoalsPreview() && (
        <div>
          <small>Sample · local preview</small>
        </div>
      )}
      {!onHome && signOutAlert}
      {issue === 'expired' ? (
        <Card>
          <p ref={unavailable} role="alert" tabIndex={-1}>
            Your session ended or this account is unavailable.
          </p>
          <AccountData
            getToken={getToken}
            onBlocked={() => setIssue('expired')}
            onDeleted={() => void signOut()}
            recovery
          />
          <Button onClick={() => void signOut()}>Return to sign in</Button>
        </Card>
      ) : !account ? (
        <Card>
          <p role="alert">Your account could not be loaded.</p>
          <Button
            onClick={() => {
              setIssue(null);
              refresh();
            }}
          >
            Try again
          </Button>
        </Card>
      ) : (
        <>
          {issue === 'stale' && (
            <p role="alert">
              Your saved choices may have changed. Review the latest choices
              below.
            </p>
          )}
          {issue === 'save' && (
            <p role="alert">Saving failed. Select Continue to try again.</p>
          )}
          {step === 'home' ? (
            <LearningHome
              getToken={getToken}
              onAccountChange={refresh}
              accountId={String(userId)}
              onLessonDirty={setLessonDirty}
              accountData={accountData}
              headerSlot={headerSlot}
              signOut={
                <div className="sign-out">
                  {signOutButton}
                  {signOutAlert}
                </div>
              }
            />
          ) : (
            <Card className="setup-step">
              {offerPronunciationChoice &&
                (step === 'track' || step === 'pronunciation') && (
                  <ProgressIndicator
                    value={step === 'track' ? 1 : 2}
                    max={2}
                    label="Account preferences"
                  />
                )}
              {step === 'track' && (
                <>
                  <h2 ref={heading} tabIndex={-1}>
                    Choose your Mandarin track
                  </h2>
                  {account.availableTracks.length ? (
                    <ChoiceForm<Track>
                      key={account.revision ?? 'new'}
                      label="Mandarin track"
                      choice={account.track}
                      saving={saving}
                      options={account.availableTracks.map((track) => ({
                        value: track,
                        label: trackNames[track],
                        example:
                          track === 'mandarin-simplified' ? (
                            <CharacterDisplay script="simplified" text="汉字" />
                          ) : (
                            <CharacterDisplay
                              script="traditional"
                              text="漢字"
                            />
                          ),
                      }))}
                      onSubmit={(track) => save({ step: 'track', track })}
                    />
                  ) : (
                    <p>No Mandarin track is available right now.</p>
                  )}
                </>
              )}
              {step === 'pronunciation' && (
                <>
                  <h2 ref={heading} tabIndex={-1}>
                    Choose how pronunciation is shown
                  </h2>
                  <ChoiceForm<PronunciationSystem>
                    key={account.revision ?? 'new'}
                    label="Pronunciation display"
                    choice={account.pronunciation}
                    saving={saving}
                    options={[
                      {
                        value: 'pinyin',
                        label: 'Pinyin',
                        example: (
                          <Pronunciation system="pinyin" text="hàn zì" />
                        ),
                      },
                      {
                        value: 'zhuyin',
                        label: 'Zhuyin',
                        example: (
                          <Pronunciation system="zhuyin" text="ㄏㄢˋ ㄗˋ" />
                        ),
                      },
                    ]}
                    onSubmit={(pronunciation) =>
                      save({ step: 'pronunciation', pronunciation })
                    }
                  />
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={() => navigate('track')}
                  >
                    Back to track
                  </Button>
                </>
              )}
              {step === 'placement' &&
                account.track &&
                account.pronunciation && (
                  <>
                    <h2 ref={heading} tabIndex={-1}>
                      Preferences saved
                    </h2>
                    <p>
                      {trackNames[account.track]}
                      {offerPronunciationChoice &&
                        ` · ${pronunciationNames[account.pronunciation]}`}
                    </p>
                    <p>Placement is the next step in setup.</p>
                    <div className="setup-actions">
                      <Button onClick={() => navigate('diagnosis')}>
                        Start placement
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => navigate(preferencesStep)}
                      >
                        Edit preferences
                      </Button>
                    </div>
                  </>
                )}
              {step === 'diagnosis' && (
                <Diagnosis
                  getToken={getToken}
                  onConfirmed={() => {
                    navigate('plan');
                    refresh();
                  }}
                  onPreferences={() => navigate(preferencesStep)}
                />
              )}
              {step === 'plan' && (
                <LearningPlan
                  getToken={getToken}
                  onPlacement={() => navigate('diagnosis')}
                  onCompleted={() => {
                    completionChannel.current?.postMessage('completed');
                    navigate('home');
                    refresh();
                  }}
                />
              )}
              {step === 'locked' && (
                <h2 ref={heading} tabIndex={-1}>
                  Your preferences are saved
                </h2>
              )}
            </Card>
          )}
          {step !== 'home' && (
            <Card className="setup-account">{accountData}</Card>
          )}
        </>
      )}
    </PageShell>
  );
}

function ChoiceForm<Value extends string>({
  choice,
  options,
  label,
  saving,
  onSubmit,
}: {
  choice: Value | null;
  options: { value: Value; label: string; example: ReactNode }[];
  label: string;
  saving: boolean;
  onSubmit: (value: Value) => Promise<void>;
}) {
  const [selected, setSelected] = useState(choice);
  const validChoice =
    selected && options.some(({ value }) => value === selected);
  return (
    <form
      className="preference-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (validChoice) void onSubmit(selected);
      }}
    >
      <fieldset disabled={saving}>
        <legend>{label}</legend>
        {options.map(({ value, label, example }) => (
          <label className="preference-option" key={value}>
            <input
              type="radio"
              name="preference"
              checked={selected === value}
              onChange={() => setSelected(value)}
            />
            <span>{label}</span>
            <span aria-hidden="true">{example}</span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" disabled={!validChoice || saving}>
        {saving ? 'Saving…' : 'Continue'}
      </Button>
    </form>
  );
}

function AccountEntry() {
  const { isLoaded, isSignedIn, sessionId, userId } = useAuth();
  if (!isLoaded) return <StartupSkeleton />;
  if (!isSignedIn) {
    return (
      <PageShell
        title="Unwash"
        afterTitle={
          <p>You already speak Chinese. Unwash helps you learn to read it.</p>
        }
      >
        <div className="account-sign-in">
          <SignIn
            routing="hash"
            withSignUp
            appearance={{
              variables: {
                colorPrimary: '#345b46',
                colorBackground: '#fffdf5',
              },
              elements: {
                rootBox: { width: '100%', maxWidth: '26rem' },
                cardBox: { width: '100%' },
                card: { paddingInline: 'clamp(1rem, 5vw, 2rem)' },
                socialButtonsBlockButton: { minHeight: '44px' },
                formButtonPrimary: { minHeight: '44px' },
                // iPhones zoom in on fields with text smaller than 16px.
                formFieldInput: { minHeight: '44px', fontSize: '16px' },
                otpCodeFieldInput: { fontSize: '16px' },
              },
            }}
          />
        </div>
      </PageShell>
    );
  }
  return <SignedInAccount key={String(userId) + ':' + String(sessionId)} />;
}

export function App() {
  return (
    <ClerkProvider
      telemetry={false}
      publishableKey={environment.clerkPublishableKey}
      signInUrl="/"
      signInForceRedirectUrl="/onboarding"
      signUpForceRedirectUrl="/onboarding"
    >
      <ClerkFailed>
        <PageShell title="Unwash">
          <Card>
            <p role="alert">Sign-in could not load.</p>
            <Button onClick={() => window.location.reload()}>Try again</Button>
          </Card>
        </PageShell>
      </ClerkFailed>
      <ClerkLoading>
        <StartupSkeleton />
      </ClerkLoading>
      <ClerkLoaded>
        <AccountEntry />
      </ClerkLoaded>
    </ClerkProvider>
  );
}
