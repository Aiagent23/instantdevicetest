# Instant Device Test | Production code review

Reviewed 11 December 2026 against `362bda23180bc243c44c797f7c182d024fe4a43a` on `master`. The working tree started clean. File anchors refer to this snapshot, with JS and CSS names relative to `public/assets/js/` and `public/assets/css/`. Route names resolve to `public/<route>/index.html` unless specified. The only repository change is this report.

## Release decision

**Hold the next release for the three high-priority items.** No critical defect or actual disclosure of captured content was established. The main risks are third-party code on sensitive pages, loss of unsaved recordings and missed mouse input. This review covers all 53 tracked files. The public directory is the deployment root. README and MASTER-PROMPT supply intent where consistent with the current UI.

| Order | Work | Release check |
| --- | --- | --- |
| 1 | P1-01 isolate advertising and make browser tests block external traffic | No third-party requests on diagnostic pages |
| 2 | P1-02 preserve the existing recording, then P2-02–04 and P2-09 fix media lifecycle | Failed retakes preserve downloads and every live track has an effective Stop |
| 3 | P1-03 and P2-05 fix button transitions and pad boundaries together | Exact counts for locked and unlocked chords with normal navigation outside |
| 4 | P2-01 and P2-12 reconcile cached guide state, reset and disclosure | A report contains only the intended run and survives Back |
| 5 | Address remaining measurement, accessibility and test defects | Repeat all four browser suites and the targeted fixtures below |

**Severity and evidence.** High means potential privacy exposure, irreversible user data loss or failure of a core diagnostic. Medium means misleading results or a broken path with a workaround. Low means a limited interaction, disclosure or maintenance defect. Reproduced items use the local snapshot, including controlled synthetic inputs where specified. Confirmed source findings follow directly from code. Conditional risks are listed separately.

## Coverage ledger

| Surface | Evidence |
| --- | --- |
| Tree, release notes, host assumptions | Tracked inventory, recent commits, README, SEO audit and acceptance criteria reviewed |
| 22 HTML pages | Dependency-free `tests/browser_review.py --links` passed local references, fragments, unique IDs, one H1 and sidebar inclusion. Ad tag present on 22/22 |
| Shared JS and tests | Traced guide storage, export, cache restoration, theme and drawer. Read all 763 lines of the test suite |
| Browser checks | Existing test functions passed in Chrome 157, Edge 158, Firefox 159 and WebKit 27.2 on Windows. Tested loopback only with external requests blocked |
| Capture and playback | Reviewed media.js, mirror.js, sound.js, dictaphone.js and mp3-worker.js. Tested virtual devices on Chrome and Edge and additional failure paths in Chrome |
| Input, monitor and CSS | Reviewed the remaining JS modules and shared styles. Chrome showed no document overflow across 22 pages at 18 widths from 320 to 1,536 px. Tested live controller, gaming mouse and keyboard profile states. All 15 first-party and two vendor JS files passed Node syntax checks |
| Metadata and content | Checked 21 canonical URLs against sitemap, robots pointer, 404 noindex, title/description lengths against SEO-AUDIT.md, Open Graph, 17 JSON-LD blocks, ID references, 20 sidebar destinations and ads.txt publisher ID. No mismatch found in these checks |
| Eight vendor files | Inspected notices, license files, WebM repair and worker integration. Read 146 archive entries without extraction. The 156,043-byte LAME bundle matches package/lame.min.js byte for byte. Source manifest declares 1.2.1. This is an integration and provenance check, not a full codec or legal audit |

**Method.** Used Python 3.12, temporary Playwright 1.65.3 and axe-playwright-python 0.1.10. Called the repository's test functions with a loopback server, external traffic blocked in every browser context, and virtual devices on Chromium. Default route checks passed both themes at 320 px and axe at 1280 px. Targeted checks below found failures outside those defaults. No production probing, real recording, deployment or application changes.

**Limits.** Native Safari/iOS, physical buttons, haptics, sensor accuracy, audible speaker separation, actual capture hardware, screen reader behavior, live host headers and production consent behavior remain unverified. Windows WebKit lacked capture and Web Audio in this configuration. Its fallback messages were exercised. Headless fullscreen activation was unavailable.

## Findings

### P1-01 · High · Confirmed integration, conditional privacy impact · Advertising executes in the device tools

**Where.** All 22 HTML files at line 4, including `public/keyboard/index.html`, `public/dictaphone/index.html`, `public/microphone/index.html`, `public/webcam/index.html`, `public/mirror/index.html`, `public/privacy/index.html` and `public/404.html`. Compare `public/index.html:73`, `public/privacy/index.html:27` and `public/ads.txt:1`.

**Evidence and effect.** Each document immediately requests an asynchronous Google publisher script before any site-controlled choice or Start action. The external script runs in the page's execution context. The anonymous CORS setting does not isolate it from page content, input events or media elements. There is no route boundary between advertising and device work. Privacy mentions Google but the stronger local-only claims depend on third-party behavior. This is a trust and data-minimization issue. No recording transfer, actual key collection, cookie use, policy violation or deployed consent configuration was established.

**Implementation.** Remove the publisher bootstrap from diagnostic, capture and export routes, including guided visits. Keep sensitive pages first-party only. If ads are retained on informational pages, centralize the allowed route list and obtain the intended consent decision before loading optional code where required. For ownership verification alone consider a non-executing verification mechanism. Align visitor disclosures and release instructions with the chosen configuration. Keep the seller record separate from the decision to execute code.

**Acceptance.** Intercept outgoing requests on fresh visits to every page and both flows. Fail if any non-first-party script or beacon is attempted on a tool, including after starting, stopping, exporting and returning through history. On monetized pages exercise unset, refused, accepted and withdrawn choices with third-party traffic stubbed. Verify that blocked advertising never breaks a check.

**Reference.** See [OWASP on third-party JavaScript](https://cheatsheetseries.owasp.org/cheatsheets/Third_Party_Javascript_Management_Cheat_Sheet.html). Local browser tests intercepted the publisher URL before it loaded.

### P1-02 · High · Reproduced · A failed retake destroys the only copy of a voice note

**Where.** `dictaphone.js:51–72,206–233,244–262,265–280`, `public/dictaphone/index.html:30–41`, `public/privacy/index.html:27`.

**Failure.** Record a short clip, Stop, wait for the original link, then choose Record again with a busy microphone. In Chrome the existing blob link disappeared and the busy message appeared. Cancel during the permission prompt produces the same destructive transition. The visitor was told a new recording replaces the previous one, but the second recording never started.

**Cause and implementation.** Line 220 calls `discardRecording()` before requesting permission, destroying both links, the player and ongoing MP3 work. Pause the old playback while requesting, retain the previous recording and export job, and disable or guard conflicting actions. Commit replacement only after `current.start(1000)` succeeds, before updating the new recording UI. Prefer holding the prior result until nonempty replacement data exists if that matches the chosen UX. Make the replacement point explicit in the copy. Preserve explicit Discard and navigation cleanup. Never retain a live microphone merely to preserve the old blob.

**Acceptance.** After creating both formats, exercise Cancel, permission denial, busy device, recorder constructor/start failure and hidden-tab cancellation. Assert the same original and MP3 URLs remain fetchable and playback still works. Assert successful replacement, Discard and pagehide revoke old URLs exactly once, terminate any obsolete worker and release tracks.

### P1-03 · High · Reproduced · Gaming mode loses presses during side-button chords

**Where.** `mouse.js:144–154,232–253,298–315,423–451`, `public/mouse/index.html:73–106`, `tests/browser_review.py:90–117,163–175`.

**Failure.** Enable side-button lock or Gaming. Over the pad hold Back, press and release primary, then release Back. Chrome's browser-level mouse input delivered pointerdown (button 3, mask 8), two pointermove events (button 0, masks 9 then 8), then pointerup (button 3, mask 0). The app reported Back 1, primary 0, total 1. Primary was never highlighted or included in the gap or CPS measurements. Expected 1, 1, 2. This can make a functioning button look broken.

**Cause.** Cancelling the initial pointerdown can suppress compatibility mouse events. For an additional button, [Pointer Events defines a button change on pointermove](https://www.w3.org/TR/pointerevents3/#chorded-button-interactions). The move handler only releases bits. The 8 ms heuristic cannot recover a missing event and can suppress an independent fast change.

**Implementation.** Use a single transition tracker for supported mouse pointer streams. Record the initiating down, then observe actual button changes on pointermove using `button` and the old/new `buttons` mask with the existing non-linear primary/middle/secondary mapping. Handle initial extra buttons explicitly. Keep compatibility fallback for browsers or inputs delivering only mouse events and suppress only the paired duplicate. Do not count buttons already held on entry, stationary moves, or releases as new downs. Reset on terminal events and allow a fresh down to recover after missed release. Keep movement cadence independent of button-only events.

**Acceptance.** Extend the existing Chromium browser-level input test with masks 8 → 9 → 8 → 0 and 16 → 18 → 16 → 0, then reverse the press order. Assert intermediate highlights, exact counts, total, intervals, no unintended navigation and empty held state on release. Retest normal chords, isolated rapid presses, touch-to-mouse switching and simulated missed releases with lock off and on. Confirm with a physical side-button mouse in supported browsers.

### P2-01 · Medium · Reproduced · History restoration silently drops guide results

**Where.** `flows.js:25–51,119–125,219–252,269–297`, `public/index.html:69–71`, `tests/browser_review.py:244–355`.

**Failure.** In Chrome with back/forward cache enabled, mark Mouse Passed, go Next, mark Keyboard Skipped, then use browser Back. The original Mouse document was restored. Storage still had both values, yet its summary showed Keyboard as “Not recorded”. Marking Mouse “Issue noted” removed Keyboard from storage. A cached page can similarly resurrect a reset step or export an incorrect summary.

**Cause and implementation.** Each document captures one snapshot at construction, then saves the entire snapshot. On [pageshow after restoration](https://developer.mozilla.org/en-US/docs/Web/API/Window/pageshow_event), reload the validated state into the object used by the handlers, refresh both buttons and summary, and clear stale feedback. Merge the current step into the latest readable state immediately before a write. Treat a removed entry as empty. Preserve page-only edits if storage failed and expose reset failure accurately. Keep per-flow keys and the current status allowlist.

**Acceptance.** Test real cached Back/Forward with Playwright's Chromium `--disable-back-forward-cache` default argument removed and assert `event.persisted` or original document identity. Also simulate persisted pageshow with changed/removed storage for deterministic CI. Check retained statuses, clipboard and downloaded content, reset, both guides and denied storage. The in-guide Back link alone misses this failure.

### P2-02 · Medium · Reproduced · Mirror cannot recover from an unavailable camera

**Where.** `mirror.js:14–21,43–53,61–70,95–104,114–118`, `public/mirror/index.html:31–32`.

**Failure.** Start on System default and select a second camera that rejects with `OverconstrainedError`. Mirror tells the user to select another camera but disables the menu. Two consecutive attempts requested the same failing exact ID in Chrome. A listed but busy device can keep the tool stuck until reload.

**Implementation.** Enable the selector when idle, stopped or failed if there are useful choices. Lock it during a pending request. On failure refresh with a generation check, keep System default selectable and handle a vanished ID. Keep retry user-initiated. Do not silently acquire a different camera.

**Acceptance.** With two named fake devices, reject the second, confirm the first track ended, select default without reload and verify the next request succeeds with video only. Repeat for busy, unplug, denied and cancelled requests. An outdated enumeration must never overwrite a newer choice.

### P2-03 · Medium · Reproduced · Camera measurements survive failure or changes in actual resolution

**Where.** `media.js:31–74,203–212,239–295,323–325`, `mirror.js:77–98`, `public/webcam/index.html:30–31`, `public/mirror/index.html:31–32`. Microphone shares the reset path in `media.js:168–201`.

**Failure.** With a canvas-backed camera, switch its output from 640 × 480 to 320 × 240. The video element changed to 320 wide but both tools kept reporting 640 × 480. On Webcam a failed device switch also left the old 640 × 480 reading visible after the track was released. The same resource-only teardown can leave an old microphone graph, peak and signal during a failed input switch.

**Implementation.** Split the metric reset in `stop()` into a helper and call it on request start and failure alongside resource release, without advancing the new generation. Update size/aspect on the video element's [intrinsic resize event](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/resize_event) as well as metadata. Guard callbacks by stream and request ID and detach them on cleanup. Preserve one FPS callback chain and restart its baseline when appropriate.

**Acceptance.** Change from landscape to portrait with the same stream, then fail a switch, cancel, switch successfully and stop. Assert the actual dimensions and ratio, no stale FPS or mic readings during failures, and no callbacks from a prior track.

### P2-04 · Medium · Reproduced · A dead microphone is reported as active and silent

**Where.** `media.js:168–195,297–317`. Compare the early ended-track check in `media.js:247–252`.

**Failure.** Hold the audio-context resume promise, let a virtual microphone resolve, end its track and deliver the ended event, then finish resuming. Chrome showed “Microphone active” and −80.0 dBFS with an ended track. The listener is installed only after two potential waits. The visitor can interpret a disconnected device as a silent one.

**Implementation.** Validate that an audio track exists and is live as soon as the candidate is accepted. Attach the generation-guarded ended listener before either await. Route termination through `stop()`, recheck the generation and readyState after resumption and before connecting. Start the meter independently of optional enumeration so a slow device list cannot stall samples.

**Acceptance.** Test a track already ended at acquisition, loss during resume, loss during analysis, delayed enumeration, cancellation and quick retry. Require an actionable stopped state, no drawing loop, closed context, enabled Start and no stale callbacks touching a newer run. For mocks, explicitly dispatch ended when simulating external loss since [calling track.stop() alone does not fire it](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop).

### P2-05 · Medium · Reproduced · The side-button lock cancels releases outside the test pad

**Where.** `mouse.js:120–141,232–237,321–333,442–453`, `README.md:37–39`.

**Failure.** Enable lock, then send a bubbling, cancelable mouse pointerup with button 3 or 4 on the page heading. The event was default-prevented outside the test area. `handlePointerUp` is registered on both pad and window and unconditionally invokes the guard. This proves interference with outside events. Actual Back/Forward navigation depends on browser and OS.

**Implementation.** Restrict cancellation and propagation changes to pad-local events. Keep window release cleanup separate and side-effect-free with respect to navigation. For mouse pointercancel or capture loss with no meaningful button, clear all held state for that pointer. A cancellation with button −1 and mask zero left one highlight in the Chrome fixture. Avoid clearing a mouse chord on unrelated touch cancellation.

**Acceptance.** Check prevention inside and outside the pad for both side buttons and lock states. Press inside, release outside and verify held cleanup. Repeat cancel/lost capture, ordinary browser Back, keyboard navigation and explicit links. Keep history length unchanged.

### P2-06 · Medium · Reproduced · Connected gamepads lose the center button and access failures look like missing hardware

**Where.** `controller.js:59–62,125–132,155–165,179–219,245–278`, `public/controller/index.html:40–46`, `tests/browser_review.py:458–474`.

**Failure.** With a standard-mapped 17-button fixture and only button 16 pressed, no active button appeared. The code covers 0–15, while [the standard mapping includes center button 16](https://www.w3.org/TR/gamepad/#remapping). The test fixture has exactly 16 buttons. Separately, making [getGamepads throw SecurityError](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/getGamepads) produced “No controller detected” with Start disabled. Polling retries a denied API every frame.

**Implementation.** Add a conditional center control and mapping for index 16. Show further exposed inputs by neutral index where useful. Keep absent controls hidden. Distinguish a failed read from an empty list. On access denial stop the polling loop, release any active actuator, clear readings and show a retryable permission or context message. Handle the same failure in the rumble action. Continue waiting normally for a successful empty response.

**Acceptance.** Exercise standard arrays of lengths 15, 16, 17 and 18, generic inputs and sparse slots. Verify button 16 independently. Throw on first access and during rest sampling. Require no repeated calls until explicit retry and successful reconnection afterward.

### P2-07 · Medium · Reproduced · Compact keyboard labels fail contrast in both themes

**Where.** `site.css:374–378,460,797–798`, `keyboard.js:27–30,56–74`, `public/keyboard/index.html:44,50`, `tests/browser_review.py:212–241,399–425`.

**Failure.** Select Compact 60% and run the existing axe rules after the switch. Chrome reported 13 low-contrast function-row labels per theme. Escape measured 1.89 to 1 in light and 2.77 to 1 in dark against a required 4.5 to 1 for this text size. The same parent opacity affects the arrow row and pressed feedback. The initial scan exercises Office and the separate profile test only checks state.

**Implementation.** Remove parent opacity and use legible foregrounds in both themes. Indicate layer keys with a border, small label or pattern and keep active states at full contrast. Maintain a distinct forced-colors state.

**Acceptance.** Run axe after selecting every keyboard profile in both themes and inspect held keys and arrows at 200% zoom and in forced colors. Require no text contrast findings and visible focus. Keep the existing profile-switch preservation tests.

### P2-08 · Medium · Reproduced · The monitor’s hidden controls still cover the test image

**Where.** `public/monitor/index.html:29–31`, `monitor.js:20–46,61–80`, `site.css:385–399,495,512–513`, `MASTER-PROMPT.txt:88–95`.

**Failure.** Choose Hide controls. Only the bottom group is hidden. An opaque label and Restore button remain pinned over the same pixels for all patterns. On the gradient at 320 px the overlay occupied 258 × 56 px of a 272 × 380 px stage. Fullscreen changes the stage size without removing the obstruction. A defect underneath may never be seen.

**Implementation.** Hide both visible layers during inspection. Provide instructions before hiding, move focus to the stage and support click/tap plus Enter or Space to restore. Keep arrow navigation, a discoverable accessible restore action and native fullscreen Escape. Restore a visible focus target when fullscreen ends. Avoid leaving a permanent overlay or focus ring inside the field.

**Acceptance.** Inspect all nine patterns in-page and fullscreen. In hidden mode only the intended field should paint inside the stage. Test touch, keyboard-only restore, fullscreen denial and native exit. Update the current test that expects a permanently visible Restore control.

### P2-09 · Medium · Reproduced · Capture status and controls can misrepresent active hardware

**Where.** `mirror.js:14–20,68–98,114–126`, `media.js:168–195,212–237,262–278,326–333`, `public/mirror/index.html:31–32`, `public/webcam/index.html:30–31`, `public/microphone/index.html:30`.

**Failure.** In Chrome, keeping Mirror's `play()` promise pending left a live track under “Waiting for camera permission” with Stop disabled. Cancel still released it. Pausing Webcam with its native video controls left “Camera preview active” and a measured 20.3 fps on screen while the camera was still acquired. Holding microphone enumeration pending left a live mic and a blank level. Pause waveform after Stop says the meter continues updating.

**Cause and implementation.** Separate device acquisition from playback, enumeration and analysis. Enable Stop immediately after a validated track is owned. For Mirror use a connected/starting status like Webcam and enumerate in parallel. Handle pause, waiting, playing and ended with generation checks on both previews. Explicitly distinguish paused preview from released camera, clear or relabel stale FPS and reset its measuring baseline on resume. Start analysis before awaiting optional device lists. Disable or qualify inactive mic controls. Keep hide, Cancel and Stop cleanup working during every wait.

**Acceptance.** Stall and reject playback, pause for two seconds, resume and wait for a fresh full sample. Check accurate text, no old FPS and Stop availability. Stall or reject enumeration during mic capture and require a working meter. Stop during each wait and resolve the old promises after a new request. No stale update or active old track may survive.

### P2-10 · Medium · Reproduced · The movement test accepts input entirely outside its three-second window

**Where.** `mouse-labs.js:182–193,229–272`, `pointer-samples.js:1–10`, `public/mouse/movement-rate/index.html:29–33`.

**Failure.** In a local Chrome fixture delay only the 3,000 ms finish callback until 4,200 ms. Keep the mouse still for 3,050 ms, then deliver 45 frame-spaced moves. The tool returned 44 intervals and 60.9 Hz even though there was no movement within the advertised interval. Separately, a touch pointerleave cancelled an active mouse attempt.

**Cause and implementation.** `active` follows the timer task. Timestamps are checked for positivity and gaps but never compared with the run boundaries. Capture an exclusive deadline and normalize sample times to the same monotonic clock. Filter individual coalesced samples to the run window before updating the baseline. Finish once when expired, including on a late leave. Ignore unrelated pointer types for leave/cancel and track the participating mouse pointer. Keep the existing gap, minimum duration and sample checks.

**Acceptance.** Verify a late-only stream yields insufficient data. Include coalesced batches crossing each boundary, equal timestamps, gaps of 100 and 101 ms, a touch leaving, mouse exit and tab hiding. Preserve the 125 intervals in 1,000 ms → 125.0 Hz, 8.00 ms reference. Use a controlled clock rather than requiring a slow CI host.

### P2-11 · Medium · Reproduced · Gaming click statistics silently forget earlier events

**Where.** `mouse.js:42–47,157–161,276–286,465–499`, `public/mouse/index.html:133–145`.

**Failure.** Feed 2,001 primary downs with one 10 ms gap followed by 200 ms gaps. The minimum reads 10 ms and short count 1. Press once more at 200 ms. The total increases to 2,002 but minimum becomes 200 ms and short count becomes 0. No Reset or setting change occurred.

**Cause and implementation.** Both summaries are rebuilt from the last 2,000 gaps. Only CPS is labeled as rolling. Maintain a run-wide minimum with its button, plus a counter per supported threshold (50, 80, 100, 150 ms). Increment counters on each valid same-button gap and read the selected one on change. Reset them with the run. Keep history bounded. If a rolling sample really is intended, label its scope explicitly and make the denominator visible.

**Acceptance.** Automate the boundary above, mixed buttons, equality to a threshold, threshold changes and reset. Verify totals, minimum label, count and constant memory across a long run. Keep the latest-20 event log independent.

### P2-12 · Medium · Reproduced · Starting a guide again can include previous results without telling the visitor

**Where.** `public/index.html:69–71`, `flows.js:25–51,119–149,163–179,188–209,242–252`, `public/about/index.html:27`, `public/privacy/index.html:27`.

**Failure.** Mark two desk steps, reach Monitor, Finish guide and choose Start guide from home again in the same tab. The earlier Passed and Skipped statuses appear in the new summary and can be exported for a different device. Finish is just a home link. About says the tools do not save a test history. Privacy describes preferences and readings but omits the guided status records and report metadata.

**Implementation.** Make Start new and Resume distinct when a saved run exists. Offer a fresh run on home that resets only the chosen guide after an explicit choice. Keep normal guide links and reloads resumable. Align cached restoration with P2-01. Explain the scope and retention of the two session keys, the reset action and the timestamp, viewport and user agent included only at export. Keep raw device data out of storage. The summary says browser details appear below but no preview exists. List fields before copying or downloading.

**Acceptance.** Complete a run, start a fresh one, skip a step and verify no previous result in UI, copy or download. Resume an unfinished guide and verify preservation. Exercise each guide independently, denied storage and Back/Forward. Confirm the storage payload remains version and allowlisted statuses only.

### P2-13 · Medium · Reproduced · Click speed misses primary presses during a chord

**Where.** `mouse-labs.js:292–332,360–375`, `public/mouse/cps/index.html:30–33`.

**Evidence and fix.** Arm, hold secondary, then click primary inside the pad. Chrome, Firefox and WebKit remained armed with count zero. Pointerdown only fires for the first button. Reuse the transition logic in P1-03 for primary mouse presses and keep primary-touch handling separate. Also set the countdown to zero in the successful finish path. Delivering 25 valid inputs in five seconds plus one at the deadline correctly gave 5.00 CPS but left 5.00 s remaining when the timer had not painted.

**Tests.** Repeat both button orders, primary while secondary remains held, secondary alone, multi-touch, mixed input, Cancel, Reset, hidden tab and exactly-at-deadline. Expect one count per valid primary down, exclusive cutoff and zero remaining at completion.

### P2-14 · Medium · Confirmed source · The browser suite contacts the real advertising service and expires in 2027

**Where.** `tests/browser_review.py:212–241,246–249,299–301,364–368,572–575,603–606,719–755`, all HTML line 4, `flows.js:71–81`.

**Cause and fix.** The test server is local but no context blocks the external publisher tag. The review harness intercepted the request. Introduce a shared test context factory that permits the exact loopback origin and local blob/data resources, records unexpected destinations and rejects external requests before loading a page. Cover every new context including guided flows and virtual media. Collect page errors for every page. The test also requires the literal year 2026 while exports use real UTC. Parse the ISO field and compare with the browser clock, or use a fixed test clock.

**Tests.** Run offline with a recorded request log, including workers and downloads. Simulate the UTC year boundary and reject missing or malformed timestamps. Keep real publisher traffic out of CI. Repeat the 22-page scans after switching profiles and activating devices.

### P3-01 · Low · Reproduced · Sidebar state can overwrite a newer preference

**Where.** `sidebar.js:108–120,148–167,193–195`, `theme.js:32–34`.

**Evidence and fix.** Change collapse in another tab, then resize the old page through 1050 px. The older value was written back. Cached Back also restored the obsolete sidebar. Separate rendering from persistence, write only on explicit toggles, and synchronize via storage and pageshow. On a mobile-to-desktop resize move focus from the disappearing close button to a visible navigation control. Test two tabs, back/forward cache, blocked storage and keyboard focus.

### P3-02 · Low · Reproduced · Reset can falsely report success and guide feedback can be hidden

**Where.** `flows.js:177–184,206–210,227–252`.

**Evidence and fix.** Make removeItem throw with a saved step. The banner said progress was cleared, yet the status remained in storage. The feedback region also sits inside the initially hidden summary. Report a page-only clear on failure, warn that stored progress can reappear, and place step/reset feedback in a persistent live region. Test failed writes and removals, reload, summary closed/open and keyboard operation.

### P3-03 · Low · Reproduced · Old metrics and locked options persist between runs

**Where.** `monitor.js:90–104,140–150`, `mouse-labs.js:53–93`, `public/mouse/double-click/index.html:31`.

**Evidence and fix.** A second frame run still showed the prior 59.9 Hz, median and long-frame count. Clear outputs before scheduling the first new frame. Finish on double-click leaves both settings disabled until Reset. Provide a clear change-settings path or unlock the controls and reset the result on a setting change. Preserve the threshold that produced each displayed result. Test two consecutive runs and changing button and threshold after Finish.

### P3-04 · Low · Reproduced with synthetic events · Keys without a code collapse into one blank entry

**Where.** `keyboard.js:87–115,167–204`, `public/keyboard/index.html:52–53`.

**Evidence and fix.** Two downs with different key values and empty code produced one held key and blank chord, touched and missing-code fields. Guard missing or unidentified physical codes, disclose the limitation and exclude those events from physical counts. Do not replace codes with typed characters. Test empty codes, composition, ordinary modifiers, repeats, Tab, Escape and focus loss.

### P3-05 · Low · Reproduced · Drags count as taps and mobile pages lack a disabled-script explanation

**Where.** `mobile.js:17–30,40–61`, `public/mobile/touch/index.html:28–31`, `public/mobile/orientation/index.html:28–32`, `public/mobile/vibration/index.html:28–31`.

**Evidence and fix.** A 220 px drag followed by release added one Tap contact. Either label this Completed contacts and document that drags count, or track time and maximum displacement to qualify taps. Add a noscript notice on all three pages and an unsupported Pointer Events state on Touch. Test tap, long drag, cancel, lost capture, two simultaneous touches and disabled JS.

### P3-06 · Low · Reproduced · The first action falls below the initial viewport

**Where.** `public/controller/index.html:29–41`, `public/keyboard/index.html:30–43`, `public/monitor/index.html:30–31`, `site.css:385–399,697–716,785–796`, `MASTER-PROMPT.txt:44–49`.

**Evidence and fix.** At 320 × 768 the controller Start button began around y=1538 and keyboard Start around y=976. At 1366 × 768 the monitor Next button began around y=832. Put primary controls before optional galleries, collapse secondary guidance on small screens and constrain the initial pattern height. Test these dimensions, 390 × 844 and enlarged text. Check visible actions and focus order alongside overflow.

### P3-07 · Low · Confirmed source · Branding and handoff documentation disagree with shipping files

**Where.** `README.md:1,50–53,82–89`, `public/index.html:41`, `flows.js:76,87,281`, `dictaphone.js:151`, `public/dictaphone/index.html:39`, `public/assets/vendor/NOTICES.txt:1`, `tests/browser_review.py:319,329,378,702`.

**Evidence and fix.** The branding commit updated public metadata but exports still say Hardware Lab. The README denies any ad scripts and suggests adding a seller file already present. The absolute Python executable in the preview instructions was unavailable here. Align current docs, exported text, download filenames and tests together. Keep existing storage keys for compatibility. Document the preview using an available Python from the repository root. Test copy, fallback, three report/voice download paths and the preview command in a clean environment.

## Conditional risks and outstanding verification

These are separate from the confirmed findings. Resolve each with the indicated evidence before treating it as a production incident.

| Priority | Concern and location | How to resolve |
| --- | --- | --- |
| Medium | Host protections are unknown. `README.md:75–82,95` names Cloudflare Pages. No response-header manifest exists in public | Review actual deployment configuration and response headers for the homepage, device pages, worker and error page. If missing, use [Cloudflare Pages static headers](https://developers.cloudflare.com/pages/configuration/headers/) to stage a report-only CSP, restrict framing, object loading and base URLs, allow first-party scripts, workers and local blob media, set nosniff and scope permissions to intended routes. Validate media, sensor and download behavior before enforcement. Verify an unknown URL returns HTTP 404. Directly serving 404.html locally only proves its body renders |
| Medium | Recording finalization and MP3 memory on constrained devices. `dictaphone.js:98–143,179–203,282–303`, `mp3-worker.js:6–27` | The virtual track was live immediately after Stop and ended on finalization. No persistent leak was established. Simulate delayed recorder stop and background suspension. If necessary release tracks immediately after requesting stop while keeping final data handlers alive. Profile five-minute mono and stereo exports. Each 32 kHz float channel alone occupies about 38.4 MB before copying. If memory is excessive mix in bounded blocks and preserve original download on failure |
| Low | Wheel units may vary by property access order. `mouse-labs.js:164–177`, `public/mouse/scroll/index.html:32` | Current fixtures passed. [MDN documents compatibility differences](https://developer.mozilla.org/en-US/docs/Web/API/WheelEvent/deltaMode). Read deltaMode before both deltas, cache all three once and label both axes. Test native line, pixel and page inputs, inertia, horizontal-only and Ctrl+wheel |
| Low | WebKit raw movement fixture differed from other engines. `mouse-labs.js:253–268`, `pointer-samples.js:4–9` | Synthetic raw injection yielded variable accepted counts in Windows WebKit. The controlled coalesced fixture produced 125.0 Hz and 8.00 ms in all three engines. Isolate native movement from synthetic input and compare on Safari before attributing this to real hardware or changing the algorithm |

## Regression baseline and handoff

- **Preserve working paths.** Chrome and Firefox offline audio rendering gave left/right peak pairs of (0.12, 0), (0, 0.12) and (0.12, 0.12). Chrome, Firefox and WebKit passed 35/180 ms spacing with a 50 ms threshold, the exclusive CPS deadline, multi-touch cancellation and late orientation permission cancellation. Chrome and Edge decoded the generated mono MP3 using virtual input. First-party code review found no upload path for captured media. The three first-party innerHTML assignments use fixed markup.
- **Repeat the suite.** Follow `README.md:29–31` in an isolated environment with the network guard in P2-14. Run `python tests/browser_review.py --links`, set `$env:AUDIT='1'` in PowerShell and run `python tests/browser_review.py chrome` again with each of msedge, firefox and webkit as the argument. Add the failing fixtures above before changing each module. Require all browser functions, isolated permission flows, export assertions, profile scans and route checks to pass.
- **Manual release checks.** Validate physical side-button chords, device disconnects, real touch, vibration, Safari permission prompts, actual fullscreen exit, audible output and screen reader announcements. Record browser, OS, input type and expected versus observed values. Keep personal recordings and key histories out of logs.
- **Scope.** This report is the only workspace deliverable. No source, tests, dependencies in the repository, deployment settings or live services were changed.
