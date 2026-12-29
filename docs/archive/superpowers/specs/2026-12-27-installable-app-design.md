# Installable web app

Status: Approved by the owner on 2026-12-27.

## Intent

Learners can install Unwash on Android and iPhone and open it from an icon in its own window. The website and the installed app are the same deployment.

## Approaches

- **Static manifest and icons (chosen).** A few files in `apps/web/public`, checked by the build. It adds no dependency.
- **A PWA build plugin.** Its main benefit is a generated service worker and cache, which `specs.md` rules out for v1.
- **A store app or native wrapper.** Out of scope.

## Decisions

- **No service worker.** On 2026-12-27, Chrome 159 and Edge 159 on Windows reported no installability errors and fired `beforeinstallprompt` for a page without one. An [older Chrome post](https://developer.chrome.com/blog/update-install-criteria) says the prompt needs one. Android Chrome has not been checked.
- **Install help lives in Settings only.** It shows a button when the browser offers installation and the Share steps on iPhone and iPad. It shows nothing in the installed app or in a browser that cannot install it. The browser's own banner is held back so it does not interrupt a lesson.
- **Sign-in keeps both methods.** Google sign-in in an installed iPhone app is unproven, so email codes are the documented fallback until the phone test.
- **The status bar keeps its default style.** The page does not draw underneath it.
- **Colors come from the design tokens.** The manifest and the page head cannot read CSS variables, so the build check compares them with `tokens.css`.

## Non-goals

Offline lessons, caching, push notifications, store packaging, a custom domain, and API or curriculum changes.
