# Browser evidence

Captured with Microsoft Edge on 2026-12-23.

| File | Target | Result |
| --- | --- | --- |
| `local-1440x900.png` | Local, 1440 x 900 | Pass; diagnostic shell is readable and contained. |
| `local-320x800.png` | Local, original 320 px regression | Original failure retained for comparison. |
| `local-320x800-fixed.png` | Local, 320 x 800 CSS px at DPR 2 | Pass after the implementation fix. |
| `preview-1440x900.png` | Preview, 1440 x 900 | Pass; preview shell and preview environment label render on the deployed origin. |
| `preview-320x800.png` | Preview, 320 x 800 CSS px at DPR 2 | Pass; Edge DevTools emulation reported `innerWidth=320`, `scrollWidth=320`, and no horizontal overflow. |
| `preview-authenticated-cropped.png` | Preview, signed-in desktop Edge window, cropped to the page | Pass; the Clerk test session completed both protected checks without rendering a token or subject. |

The exact narrow preview capture used Edge's DevTools protocol only to set the
viewport and capture the public page. Its measured document width equalled the
viewport width. The authenticated capture used the existing visible Edge test
session; it contains only the harness status and timings.
