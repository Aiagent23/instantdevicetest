# Instant Device Test

Browser-based checks for common device questions. The public website is in `public/`; serve that directory as the site root. The site uses static HTML, shared CSS and small JavaScript modules. It has no package installation, database, application server or build step.

## Phase status

**Phases 1–5 have implementation files in place**, grouped into one session after the owner approved the full set.

- **Phase 1:** home hub and mouse overview.
- **Phase 2:** double-click spacing, scroll direction, browser movement rate, timed click speed and keyboard check.
- **Phase 3:** monitor inspection / frame timing and gamepad/controller check.
- **Phase 4:** speaker, microphone and webcam checks, plus the “Check my desk setup” and “Get ready for a call” guided sequences.
- **Phase 5:** About, Contact, Privacy, Terms, 404 page, original help content and hosting notes.

**Owner-requested enhancement pass (December 2, 2026):** added a persistent, collapsible left navigation; a separate Online Dictaphone and Online Mirror; Touch, Orientation and Vibration mobile tools; and a nine-style controller reference gallery. The supplied screenshots are sample/reference information only and do not define page layout. This is an addition to the five original phases, not a change to their numbering.

## Browser review · December 2, 2026

The original mouse code counted ordinary clicks but ignored the next left press if a release was missed outside the window. The regression test reproduced that failure in Chrome before the fix. A new press now always counts, held state recovers on movement, and the diagram outlines the most recently pressed button after release.

| Check | Result and scope |
| --- | --- |
| Mouse buttons | Chrome 157 and Edge 157 passed ordinary left presses, simultaneous primary and secondary presses, recovery after a simulated missed release, and browser-level Back/Forward input over the pad. Firefox 159 and WebKit 27.2 passed the same primary/chord checks and DOM-dispatched side-button checks. |
| Navigation and layout | All 17 local HTML pages loaded in each browser. At 320 CSS pixels, neither theme produced document-level horizontal scrolling. The keyboard diagram scrolls inside its own panel. The white and dark mouse page screenshots were also inspected. |
| Accessibility | Automated axe checks in Chrome covered WCAG 2 and 2.1 A/AA rules across 17 pages in both themes. The final scan reported zero violations. Additional checks covered keyboard activation, skip navigation, reduced motion, blocked preference storage, touch-to-mouse switching, and the monitor pattern in Chromium forced-colors mode. WebKit skip-link activation used explicit focus because link traversal depends on platform keyboard settings. |
| Interactive checks | All four browsers exercised mouse timing, scrolling, click speed, stationary movement, keyboard chords and reset, monitor pattern controls, a stopped frame sample, speaker controls, and denied camera/mic requests. Simulated controller data checked analog triggers, resting offset and disconnect cleanup. Chrome and Edge also exercised virtual camera/mic start, Stop, and cancellation of late permission results. |
| Hands-on review | Still open: the owner's physical side buttons, rumble, audible left/right separation, actual capture devices, a screen reader session and native Safari on an Apple device. WebKit on Windows exercises the engine separately from Safari. |

The test dependencies are for development only. To repeat the review with Python, install `playwright==1.66.1` and `axe-playwright-python==0.1.10` into a temporary virtual environment. Run `python -m playwright install firefox webkit`. With Chrome and Edge installed, run `python tests/browser_review.py chrome`, then replace `chrome` with `msedge`, `firefox` and `webkit`. Set the PowerShell environment variable `$env:AUDIT='1'` to include axe. The tests open their own loopback server and temporary browser profiles.

Run `python tests/browser_review.py --links` without installing dependencies to check the local links, fragments, headings, label targets, navigation, symptom links, canonical URLs, sitemap, robots rules, publisher ID, seller entry and ad script placement.

### Enhancement review · December 2, 2026

The new pages and shared navigation were reviewed in Chromium in the local preview. All 22 HTML routes were opened at 320 CSS pixels; none produced document-level horizontal overflow. The controller gallery selected each of its nine profiles; the mobile drawer opened and closed with Escape and restored focus; mouse input was correctly excluded from the touch counter; browser Back and Forward returned to the expected mobile pages; and the theme toggle switched to dark and back to light. Dictaphone, mirror and vibration pages loaded idle without starting capture or vibration. The browser logs had no errors on the Dictaphone, Mirror and Vibration routes where console logs were inspected.

The mouse page now offers Standard / Office, Gaming, Vertical / Ergonomic and Trackball modes without clearing counts. Gaming mode adds observed movement cadence, click gaps, a configurable short-gap flag, rolling primary CPS and extra-button reporting. These are browser event measurements; they cannot confirm hardware polling rate, DPI, lift-off distance or switch failure. The side-button lock cancels Back/Forward events only while the pointer is over the test pad. It intentionally does not create `pushState` entries: History API entries cannot be removed cleanly, and a `popstate` loop can trap normal Back navigation without stopping browser or OS gestures that never reach page code.

This manual pass does not extend the four-engine or axe results above to the enhancement routes. Camera/microphone capture, orientation sensors, vibration and physical multi-touch were not started on the owner's hardware. The December 2 enhancement review did not include a rerun of the automated browser suite.

The keyboard page offers Full-size / Office, Gaming / Mechanical, Tenkeyless, Compact 60%, Ergonomic / Split,
Laptop / Low-profile and Mac profiles. Profiles update the visual reference and guidance without resetting a run;
TKL and Compact hide the number pad, Gaming highlights common control keys, and Mac changes modifier labels.
These profiles do not claim to identify hardware or measure switch, polling or rollover specifications.

The Dictaphone offers **Download original** and **Prepare MP3** after recording. MP3 export converts the voice note to mono on the visitor's device and keeps the original available. The encoder loads only when requested. Versioned audio libraries, source and license information are listed in `public/assets/vendor/NOTICES.txt`.

### Local review · December 25, 2026

- Chrome 157 and Edge 158 passed the local browser suite. It exercised per-key counts and repeat handling, timed click comparisons, clearing touch marks, issue-specific guide exports, and virtual camera and microphone controls. The tests used isolated profiles and blocked the Google ad script.
- The Chrome axe scan covered 22 HTML files in light and dark themes at 1280 CSS pixels. A separate check opened the symptom picker, all 16 guides, About and Privacy at 320 CSS pixels in both themes. These automated checks found no violations in the tested WCAG 2.0 and 2.1 A/AA rules or horizontal overflow. They do not establish full accessibility.
- A separate simulated movement test verified a median of 100.0 Hz and a range of 62.5 to 125.0 Hz for three runs, then checked the rolling window, cancellation and clearing. These values describe simulated timestamps only.
- Physical hardware, native Safari, screen readers, inbox delivery, account settings, real ads, consent messages and visitor interest remain unverified in this review.

## Local preview on Windows

Python 3.12 is installed on the owner’s PC. In PowerShell, stop any previous preview with Ctrl+C, then run:

```powershell
& 'C:\Users\jamal\AppData\Local\Programs\Python\Python312\python.exe' -m http.server 8000 --bind 127.0.0.1 --directory 'C:\Users\jamal\Documents\ChatGPT\Mouse Test Website\public'
```

Keep PowerShell open. The startup line should say it is serving on `127.0.0.1`. Open [http://127.0.0.1:8000](http://127.0.0.1:8000) for the home page and [http://127.0.0.1:8000/mouse/](http://127.0.0.1:8000/mouse/) for the mouse test. Ctrl+C stops the server.

If the page still times out, run this in a second PowerShell window and share the output:

```powershell
Invoke-WebRequest http://127.0.0.1:8000 -UseBasicParsing
```

## Routes

- `/` home hub and guided check entry points
- `/mouse/` mouse overview
- `/mouse/double-click/`, `/mouse/scroll/`, `/mouse/movement-rate/`, `/mouse/cps/`
- `/keyboard/`, `/monitor/`, `/controller/`, `/sound/`, `/microphone/`, `/webcam/`
- `/mobile/touch/`, `/mobile/orientation/`, `/mobile/vibration/`
- `/dictaphone/`, `/mirror/`
- `/about/`, `/contact/`, `/privacy/`, `/terms/`
- `/404.html` not-found page

## Production setup

- **Domain and hosting:** the production URL is `https://instantdevicetest.com/` on Cloudflare Pages. Canonical URLs, `public/sitemap.xml` and `public/robots.txt` use this origin.
- **Contact email:** `support@instantdevicetest.com` is the public support address. The documented Cloudflare Email Routing destination is `instantdevicetest@gmail.com`. Confirm delivery before relying on that route.
- **Terms and Privacy:** review visitor-facing copy when site practices change.
- **Production review:** confirm HTTPS, direct routes, the 404 response and access for search crawlers on the chosen host. Finish the hands-on checks above.

The local site uses the account verification meta tag on all 21 index pages. Only the homepage requests the Google AdSense script. The 404 page is marked noindex and contains neither. No manually placed ad units are included. This limits potential Auto ads to the homepage in this version. Changing that choice requires a new placement and privacy review.

## Google AdSense preparation

1. The December 25 HTTPS check found 200 responses for all 21 sitemap URLs. The live ads.txt, robots.txt and sitemap matched the local files. The older deployment lacked the new guides and still requested AdSense on all 21 pages and a missing URL that returned 404. After deployment verify the symptom links on `/#problems`, all 16 guides, the tool controls, the privacy notice and the ad-free 404 response. [Google’s page-readiness guidance](https://support.google.com/adsense/answer/7299563)
2. Confirm the site in AdSense belongs to publisher `pub-8821568138584703`. The verification tag and homepage script use the matching `ca-pub-` identifier. Compare the root `/ads.txt` with the seller line in the account. [Site verification](https://support.google.com/adsense/answer/7584263) · [Ads.txt guide](https://support.google.com/adsense/answer/12171612)
3. Verify that Privacy matches the providers, cookies, data use and choices active in the AdSense account. Where third-party ad serving is enabled, identify and link the applicable vendors per [Google’s disclosure guidance](https://support.google.com/adsense/answer/1348695). The directory link alone does not identify the account’s actual providers. Configure the appropriate consent flow, including a Google-certified CMP integrated with the IAB TCF for personalized advertising in the EEA, UK and Switzerland. Check consent and withdrawal on the deployed site. [Google Publisher Policies](https://support.google.com/adsense/answer/10502938) · [Google’s CMP requirements](https://support.google.com/adsense/answer/13554116)
4. Preview the homepage on phones and desktop in AdSense. Check that ads cannot be mistaken for test links or guide controls. Keep tool pages, recording downloads and the 404 page free of ad scripts. [Ad placement policies](https://support.google.com/adsense/answer/1346295)
5. Check the deployed site and consent behavior before selecting Request review in AdSense. Use actual site data to assess audience interest. Google makes the approval decision.

**Planning for $50–$500 per month.** Google defines page RPM as estimated earnings per 1,000 pageviews. At an illustrative $5 page RPM, the target requires 10,000–100,000 monthly pageviews. At $2 it takes 25,000–250,000. These are scenarios, not a traffic or income forecast. Use actual page RPM and eligible pageviews once ads are running. [Google’s page RPM formula](https://support.google.com/adsense/answer/112032)

## Static hosting preparation

The upload root is `public/`; the build command is blank because these files are already static. Cloudflare’s current documentation recommends Workers Static Assets for new static sites, while Cloudflare Pages remains documented. If the owner chooses Pages with a Git connection, configure the repository root with no build command and `public` as the output directory. Cloudflare’s Direct Upload projects cannot later be switched to Git integration, so choose that route only after deciding how future updates should be published.

Official setup references: [Cloudflare Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/), [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/), and [Cloudflare Pages getting started](https://developers.cloudflare.com/pages/get-started/).

Do not connect accounts, publish source code, purchase a domain, deploy, or enable monetization without the owner’s separate authorization.
