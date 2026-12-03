# Hardware Lab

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

The test dependencies are for development only. To repeat the review with Python, install `playwright==1.65.3` and `axe-playwright-python==0.1.10` into a temporary virtual environment. Run `python -m playwright install firefox webkit`. With Chrome and Edge installed, run `python tests/browser_review.py chrome`, then replace `chrome` with `msedge`, `firefox` and `webkit`. Set the PowerShell environment variable `$env:AUDIT='1'` to include axe. The tests open their own loopback server and temporary browser profiles.

Without optional test packages, run `python tests/browser_review.py --links` for the dependency-free HTML link, fragment, H1 and shared-navigation check.

### Enhancement review · December 2, 2026

The new pages and shared navigation were reviewed in Chromium in the local preview. All 22 HTML routes were opened at 320 CSS pixels; none produced document-level horizontal overflow. The controller gallery selected each of its nine profiles; the mobile drawer opened and closed with Escape and restored focus; mouse input was correctly excluded from the touch counter; browser Back and Forward returned to the expected mobile pages; and the theme toggle switched to dark and back to light. Dictaphone, mirror and vibration pages loaded idle without starting capture or vibration. The browser logs had no errors on the Dictaphone, Mirror and Vibration routes where console logs were inspected.

The mouse page now offers Standard / Office, Gaming, Vertical / Ergonomic and Trackball modes without clearing counts. Gaming mode adds observed movement cadence, click gaps, a configurable short-gap flag, rolling primary CPS and extra-button reporting. These are browser event measurements; they cannot confirm hardware polling rate, DPI, lift-off distance or switch failure. The side-button lock cancels Back/Forward events only while the pointer is over the test pad. It intentionally does not create `pushState` entries: History API entries cannot be removed cleanly, and a `popstate` loop can trap normal Back navigation without stopping browser or OS gestures that never reach page code.

This manual pass does not extend the four-engine or axe results above to the enhancement routes. Camera/microphone capture, orientation sensors, vibration and physical multi-touch were not started on the owner's hardware. The current Python installation has neither Playwright nor axe-playwright-python installed, so the expanded automated suite could not be rerun in this session. The new suite now includes those routes and interaction checks for a future repeatable review.

The keyboard page offers Full-size / Office, Gaming / Mechanical, Tenkeyless, Compact 60%, Ergonomic / Split,
Laptop / Low-profile and Mac profiles. Profiles update the visual reference and guidance without resetting a run;
TKL and Compact hide the number pad, Gaming highlights common control keys, and Mac changes modifier labels.
These profiles do not claim to identify hardware or measure switch, polling or rollover specifications.

The Dictaphone offers **Download original** and **Prepare MP3** after recording. MP3 export converts the voice note to mono on the visitor's device and keeps the original available. The encoder loads only when requested. Versioned audio libraries, source and license information are listed in `public/assets/vendor/NOTICES.txt`.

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

## Release items still needing owner details

- **Domain and hosting:** the production URL is `https://instantdevicetest.com/` on Cloudflare Pages. Canonical URLs, `public/sitemap.xml` and `public/robots.txt` use this origin.
- **Contact email:** `support@instantdevicetest.com` is the public support address. Cloudflare Email Routing forwards it to the verified `instantdevicetest@gmail.com` destination.
- **Terms and Privacy:** review visitor-facing copy when site practices change.
- **Production review:** confirm HTTPS, direct routes, the 404 response and access for search crawlers on the chosen host. Finish the hands-on checks above.

The working public name is **Hardware Lab**. The code has no analytics, ad scripts, commercial links or empty ad boxes. If any are added later, update the privacy information and add required disclosures before activation. Finish the contact and production checks before requesting AdSense review. AdSense review and approval are Google's decision, and no revenue level is guaranteed.

## Google AdSense preparation

1. Verify the public contact address and production routes, HTTPS, robots.txt and sitemap at the live domain. The seven labs now include examples of how to interpret results, repeat a measurement and compare devices. [Google’s page-readiness guidance](https://support.google.com/adsense/answer/7299563)
2. Add the public site in AdSense. Use the verification meta tag from your own account if available, publish it, verify ownership and request review. Google makes the approval decision. Add the account-provided seller record at the domain root as `/ads.txt` when available. [Site verification](https://support.google.com/adsense/answer/12169212) · [Ads.txt guide](https://support.google.com/adsense/answer/12171612)
3. Before serving ads, update Privacy with the actual providers, cookies, data use and choices. Configure the appropriate consent flow, including a Google-certified CMP for personalized advertising in the EEA, UK and Switzerland. Check consent and withdrawal on the deployed site. [Google Publisher Policies](https://support.google.com/adsense/answer/10502938) · [Google’s CMP requirements](https://support.google.com/adsense/answer/13554116)
4. Keep the click-speed pad, button diagrams, keyboard capture, device controls, guide navigation, camera preview and recording download clear of advertising. Start with manually reviewed placements in substantive reading content, away from active testing. Review mobile layout before enabling any automatic formats; Google cautions against ad placements that can be confused with navigation, controls or downloads. [Ad placement policies](https://support.google.com/adsense/answer/1346295)

**Planning for $50–$500 per month.** Google defines page RPM as estimated earnings per 1,000 pageviews. At an illustrative $5 page RPM, the target requires 10,000–100,000 monthly pageviews. At $2 it takes 25,000–250,000. These are scenarios, not a traffic or income forecast. Use actual page RPM and eligible pageviews once ads are running. [Google’s page RPM formula](https://support.google.com/adsense/answer/112032)

## Static hosting preparation

The upload root is `public/`; the build command is blank because these files are already static. Cloudflare’s current documentation recommends Workers Static Assets for new static sites, while Cloudflare Pages remains documented. If the owner chooses Pages with a Git connection, configure the repository root with no build command and `public` as the output directory. Cloudflare’s Direct Upload projects cannot later be switched to Git integration, so choose that route only after deciding how future updates should be published.

Official setup references: [Cloudflare Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/), [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/), and [Cloudflare Pages getting started](https://developers.cloudflare.com/pages/get-started/).

Do not connect accounts, publish source code, purchase a domain, deploy, or enable monetization without the owner’s separate authorization.
