const pad = document.querySelector("#test-pad");
const buttonZones = new Map([
  [0, { key: "primary", label: "Primary button" }],
  [1, { key: "middle", label: "Wheel click" }],
  [2, { key: "secondary", label: "Secondary button" }],
  [3, { key: "back", label: "Side back button" }],
  [4, { key: "forward", label: "Side forward button" }],
]);
const buttonMasks = [1, 4, 2, 8, 16];
const mouseTypes = {
  standard: {
    label: "Standard / Office",
    note: "A clean baseline for left, right and wheel clicks, scrolling, and possible accidental double-clicks.",
    capability: "Standard buttons and wheel movement are counted when the browser delivers them. Left-handed settings can swap which physical switch the browser calls primary or secondary.",
  },
  gaming: {
    label: "Gaming Mouse",
    note: "Gaming mode foregrounds side and extra buttons, short click gaps, click speed, and observed pointer-event cadence. Side-button lock is enabled while you test here.",
    capability: "Side and extra buttons count only when their events reach this page. Movement cadence and polling values are browser-event estimates, not confirmation of a gaming mouse's hardware report rate.",
  },
  ergonomic: {
    label: "Vertical / Ergonomic",
    note: "Some vertical mice use a roughly 57°–90° handshake angle. Comfort depends on the person and grip; this test checks delivered buttons and motion, not posture or fit.",
    capability: "Thumb buttons and gestures may be remapped by vendor software. The browser sees only the resulting events that reach the page; primary and secondary can follow the operating system's left-handed setting.",
  },
  trackball: {
    label: "Trackball",
    note: "Moving the ball should produce ordinary pointer movement. Middle-click, auxiliary buttons and wheel/tilt controls vary by trackball model.",
    capability: "The page observes pointer events generated as the ball moves. It cannot inspect the ball sensor, and a missing middle click may mean the model has no physical middle switch.",
  },
};

const counts = new Map([...buttonZones.values()].map(({ key }) => [key, 0]));
const heldButtons = new Set();
const lastPressTimes = new Map();
const extraButtonCounts = new Map();
const heldExtraButtons = new Set();
const scrollCounts = { up: 0, down: 0 };
const recentEvents = [];
const clickGapSamples = [];
const movementTimes = [];
const primaryClickTimes = [];
const maximumEvents = 20;
const maximumClickGapSamples = 2000;
const maximumMovementSamples = 10000;

const totalCount = document.querySelector("#total-count");
const lastInterval = document.querySelector("#last-interval");
const intervalCaption = document.querySelector("#interval-caption");
const scrollUpCount = document.querySelector("#scroll-up-count");
const scrollDownCount = document.querySelector("#scroll-down-count");
const eventList = document.querySelector("#event-list");
const signalCard = document.querySelector(".signal-card");
const signalTitle = document.querySelector("#signal-title");
const signalCopy = document.querySelector("#signal-copy");
const pointerReadout = document.querySelector("#pointer-readout");
const connectionText = document.querySelector(".connection-badge span");
const eventTimeFormatter = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" });
const mouseTypeSelect = document.querySelector("#mouse-type");
const mouseTypeBadge = document.querySelector("#mouse-type-badge");
const mouseModeNote = document.querySelector("#mouse-mode-note");
const mouseCapabilityNote = document.querySelector("#mouse-capability-note");
const gamingModeToggle = document.querySelector("#gaming-mode-toggle");
const gamingModeState = document.querySelector("#gaming-mode-state");
const gamingTelemetry = document.querySelector("#gaming-telemetry");
const sideNavigationLock = document.querySelector("#side-navigation-lock");
const navigationLockIcon = document.querySelector("#navigation-lock-icon");
const navigationLockState = document.querySelector("#navigation-lock-state");
const clickGapThreshold = document.querySelector("#click-gap-threshold");
const extraButtonSummary = document.querySelector("#extra-button-summary");

let totalPresses = 0;
let hasReceivedInput = false;
let mouseType = "standard";
let sideNavigationLocked = false;
let recentNonMousePointerAt = -Infinity;
let lastMotionAt = null;
let lastMotionDelta = null;
let pendingPointerPosition = null;
let telemetryFrame = 0;
let telemetryVisibleUntil = 0;
const recentPressSources = new Map();

function updatePressCount(key) {
  const countNode = document.querySelector(`#count-${key}`);
  countNode.textContent = String(counts.get(key));
}

function setHeld(button, isHeld) {
  const zone = buttonZones.get(button);
  if (!zone) {
    if (button > 4) {
      if (isHeld) heldExtraButtons.add(button);
      else heldExtraButtons.delete(button);
      renderExtraButtonSummary();
    }
    return;
  }

  if (isHeld) {
    heldButtons.add(zone.key);
  } else {
    heldButtons.delete(zone.key);
  }

  document.querySelectorAll(`[data-button="${zone.key}"]`).forEach((element) => {
    element.classList.toggle("is-held", isHeld);
  });
}

function renderExtraButtonSummary() {
  const buttons = [...extraButtonCounts.keys()].sort((a, b) => a - b);
  const presses = [...extraButtonCounts.values()].reduce((sum, count) => sum + count, 0);
  if (buttons.length === 0) {
    extraButtonSummary.textContent = "Extra buttons detected: none (0 presses).";
    return;
  }
  const details = buttons.map((button) => `button ${button}${heldExtraButtons.has(button) ? " (held)" : ""}`);
  extraButtonSummary.textContent = `Extra buttons detected: [${details.join(", ")}] (${presses} presses).`;
}

function updateModeHelper() {
  const profile = mouseTypes[mouseType];
  const lockCopy = sideNavigationLocked
    ? " Side-button lock is on while the pointer is over the test area."
    : " Side-button lock is off.";
  mouseTypeBadge.textContent = profile.label;
  mouseModeNote.textContent = profile.note + lockCopy;
  mouseCapabilityNote.textContent = profile.capability + (sideNavigationLocked
    ? " The lock attempts to cancel side-button navigation only over the test pad; browser or OS interception can still happen before page code runs."
    : " Some browsers reserve side-button presses for page navigation before a webpage can receive them.");
  document.body.dataset.mouseType = mouseType;
  document.body.classList.toggle("mouse-mode-gaming", mouseType === "gaming");
}

function setSideNavigationLock(locked) {
  // Keep the guard local to pad events. History API entries cannot be removed
  // cleanly and a popstate loop would trap users without stopping browser chrome.
  sideNavigationLocked = Boolean(locked);
  sideNavigationLock.setAttribute("aria-pressed", String(sideNavigationLocked));
  sideNavigationLock.classList.toggle("is-active", sideNavigationLocked);
  sideNavigationLock.setAttribute("aria-label", sideNavigationLocked ? "Unlock side-button navigation" : "Lock side-button navigation");
  sideNavigationLock.title = sideNavigationLocked ? "Allow side-button navigation" : "Prevent side-button navigation while the pointer is over the test area";
  navigationLockIcon.textContent = sideNavigationLocked ? "🔒" : "↗";
  navigationLockState.textContent = sideNavigationLocked ? "On" : "Off";
  updateModeHelper();
}

function setMouseType(nextType) {
  if (!mouseTypes[nextType]) return;
  mouseType = nextType;
  mouseTypeSelect.value = nextType;
  const gaming = nextType === "gaming";
  gamingModeToggle.setAttribute("aria-pressed", String(gaming));
  gamingModeToggle.classList.toggle("is-active", gaming);
  gamingModeState.textContent = gaming ? "On" : "Off";
  gamingTelemetry.hidden = !gaming;
  if (gaming && !sideNavigationLocked) setSideNavigationLock(true);
  if (gaming) scheduleTelemetryUpdate();
  updateModeHelper();
}

function updateShortGapCount() {
  const threshold = Number(clickGapThreshold.value) || 80;
  const shortGaps = clickGapSamples.reduce((count, sample) => count + Number(sample.gap < threshold), 0);
  document.querySelector("#short-gap-count").textContent = String(shortGaps);
}

function formatMilliseconds(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)} ms` : "—";
}

function trimBefore(samples, cutoff) {
  let low = 0;
  let high = samples.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (samples[middle] < cutoff) low = middle + 1;
    else high = middle;
  }
  if (low > 0) samples.splice(0, low);
}

function trimToLimit(samples, limit) {
  if (samples.length > limit) samples.splice(0, samples.length - limit);
}

function markInput(title, copy, kind = "button") {
  hasReceivedInput = true;
  signalCard.classList.add("has-input");
  signalTitle.textContent = title;
  signalCopy.textContent = copy;
  connectionText.textContent = "Input received";
  addEvent(title, kind);
}

function addEvent(label, kind = "button") {
  recentEvents.unshift({ label, kind, time: new Date() });
  if (recentEvents.length > maximumEvents) recentEvents.pop();
  renderEvents();
}

function renderEvents() {
  eventList.replaceChildren();

  if (recentEvents.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "empty-event";
    emptyItem.innerHTML = '<span class="event-marker" aria-hidden="true"></span><span>Waiting for your first mouse input</span><time>—</time>';
    eventList.append(emptyItem);
    return;
  }

  for (const event of recentEvents) {
    const item = document.createElement("li");
    const marker = document.createElement("span");
    const label = document.createElement("span");
    const time = document.createElement("time");

    marker.className = `event-marker${event.kind === "scroll" ? " event-scroll" : ""}${event.kind === "move" ? " event-move" : ""}`;
    marker.setAttribute("aria-hidden", "true");
    label.textContent = event.label;
    time.dateTime = event.time.toISOString();
    time.textContent = eventTimeFormatter.format(event.time);

    item.append(marker, label, time);
    eventList.append(item);
  }
}

function eventTime(event) {
  const timestamp = Number(event.timeStamp);
  if (!Number.isFinite(timestamp)) return performance.now();
  if (timestamp > 1e12 && Number.isFinite(performance.timeOrigin)) return timestamp - performance.timeOrigin;
  return timestamp;
}

function guardSideNavigation(event) {
  if (!sideNavigationLocked || (event.button !== 3 && event.button !== 4)) return false;
  if (event.cancelable) event.preventDefault();
  event.stopPropagation();
  return true;
}

function isDuplicatePress(button, source, now) {
  for (const [staleButton, press] of recentPressSources) {
    if (now - press.time > 1000) recentPressSources.delete(staleButton);
  }
  const previous = recentPressSources.get(button);
  if (previous && previous.source !== source && Math.abs(now - previous.time) <= 8) return true;
  recentPressSources.set(button, { source, time: now });
  return false;
}

function recordButtonDown(event, source) {
  const button = Number(event.button);
  if (!Number.isInteger(button) || button < 0) return;
  const now = eventTime(event);
  if (isDuplicatePress(button, source, now)) return;

  const zone = buttonZones.get(button);
  const key = zone ? zone.key : `extra-${button}`;
  const label = zone ? zone.label : `Extra button ${button}`;
  const previousPress = lastPressTimes.get(key);

  if (zone) {
    counts.set(key, counts.get(key) + 1);
    updatePressCount(key);
  } else if (button > 4) {
    extraButtonCounts.set(button, (extraButtonCounts.get(button) || 0) + 1);
    renderExtraButtonSummary();
  } else return;

  totalPresses += 1;
  totalCount.textContent = String(totalPresses);
  lastPressTimes.set(key, now);
  setHeld(button, true);
  pad.querySelector(".last-pressed")?.classList.remove("last-pressed");
  if (zone) pad.querySelector(`[data-button="${zone.key}"]`)?.classList.add("last-pressed");
  document.querySelector("#last-button").textContent = "Last press: " + label;

  if (Number.isFinite(previousPress) && now > previousPress) {
    const gap = now - previousPress;
    lastInterval.textContent = gap.toFixed(1);
    intervalCaption.textContent = `Between ${label.toLowerCase()} presses.`;
    document.querySelector("#gaming-last-click-gap").textContent = formatMilliseconds(gap);
    clickGapSamples.push({ gap, key, button, time: now });
    trimToLimit(clickGapSamples, maximumClickGapSamples);
    const minimum = clickGapSamples.reduce((best, sample) => sample.gap < best.gap ? sample : best, clickGapSamples[0]);
    const minimumLabel = buttonZones.get(minimum.button)?.label || `Extra button ${minimum.button}`;
    document.querySelector("#minimum-click-gap").textContent = `${formatMilliseconds(minimum.gap)} · ${minimumLabel}`;
    updateShortGapCount();
  } else {
    lastInterval.textContent = "—";
    intervalCaption.textContent = "First press of this button. Press it again to measure spacing.";
    document.querySelector("#gaming-last-click-gap").textContent = "—";
  }

  if (key === "primary") primaryClickTimes.push(now);
  markInput(label, `${label} press received.`);
  scheduleTelemetryUpdate(now);
}

function handlePointerDown(event) {
  const now = eventTime(event);
  if (event.pointerType !== "mouse") {
    recentNonMousePointerAt = now;
    pointerReadout.textContent = "NON-MOUSE INPUT · NOT COUNTED";
    return;
  }
  guardSideNavigation(event);
  recordButtonDown(event, "pointer");
}

function handleMouseDown(event) {
  const now = eventTime(event);
  if (event.sourceCapabilities?.firesTouchEvents || now - recentNonMousePointerAt < 700) return;
  guardSideNavigation(event);
  if (event.button <= 2 || event.button > 4) event.preventDefault();
  recordButtonDown(event, "mouse");
}

function releaseButton(button) {
  if (buttonZones.has(button) || button > 4) setHeld(button, false);
}

function handlePointerUp(event) {
  if (event.pointerType !== "mouse") {
    recentNonMousePointerAt = eventTime(event);
    return;
  }
  guardSideNavigation(event);
  releaseButton(event.button);
}

function handleMouseUp(event) {
  if ((event.button === 3 || event.button === 4) && pad.contains(event.target)) guardSideNavigation(event);
  releaseButton(event.button);
}

function handleAuxClick(event) {
  if (event.button === 1 || (sideNavigationLocked && (event.button === 3 || event.button === 4))) {
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
  }
}

function clearHeldButtons() {
  for (const key of heldButtons) {
    document.querySelectorAll(`[data-button="${key}"]`).forEach((element) => element.classList.remove("is-held"));
  }
  heldButtons.clear();
  heldExtraButtons.clear();
  renderExtraButtonSummary();
}

function handleWheel(event) {
  if (event.ctrlKey || event.deltaY === 0) return;
  event.preventDefault();

  const direction = event.deltaY < 0 ? "up" : "down";
  scrollCounts[direction] += 1;
  scrollUpCount.textContent = String(scrollCounts.up);
  scrollDownCount.textContent = String(scrollCounts.down);
  markInput(`Wheel ${direction}`, `${direction === "up" ? "Upward" : "Downward"} wheel event received.`, "scroll");
}

function setTextIfChanged(selector, value) {
  const node = document.querySelector(selector);
  if (node && node.textContent !== value) node.textContent = value;
}

function updateTelemetryFrame(frameTime) {
  telemetryFrame = 0;
  const now = Number.isFinite(frameTime) ? frameTime : performance.now();
  const cutoff = now - 1000;
  trimBefore(movementTimes, cutoff);
  trimBefore(primaryClickTimes, cutoff);

  if (pendingPointerPosition) {
    const { x, y } = pendingPointerPosition;
    setTextIfChanged("#pointer-readout", `POINTER ${x}%, ${y}%`);
    pendingPointerPosition = null;
  }

  const intervals = [];
  for (let index = 1; index < movementTimes.length; index += 1) {
    const delta = movementTimes[index] - movementTimes[index - 1];
    if (delta > 0) intervals.push(delta);
  }
  if (intervals.length) {
    const span = movementTimes[movementTimes.length - 1] - movementTimes[0];
    const averageHz = span > 0 ? intervals.length * 1000 / span : NaN;
    const minimumInterval = intervals.reduce((minimum, interval) => Math.min(minimum, interval), Infinity);
    const peakHz = 1000 / minimumInterval;
    setTextIfChanged("#polling-average", `${averageHz.toFixed(1)} Hz`);
    setTextIfChanged("#polling-peak", `${peakHz.toFixed(1)} Hz`);
  } else {
    setTextIfChanged("#polling-average", "—");
    setTextIfChanged("#polling-peak", "—");
  }
  setTextIfChanged("#polling-delta", formatMilliseconds(lastMotionDelta));
  setTextIfChanged("#primary-cps", `${primaryClickTimes.length.toFixed(1)} CPS`);

  if (now < telemetryVisibleUntil) telemetryFrame = requestAnimationFrame(updateTelemetryFrame);
}

function scheduleTelemetryUpdate(now = performance.now()) {
  telemetryVisibleUntil = Math.max(telemetryVisibleUntil, now + 1000);
  if (!telemetryFrame) telemetryFrame = requestAnimationFrame(updateTelemetryFrame);
}

function addMovementSamples(event) {
  let samples = [event];
  try {
    const coalesced = event.getCoalescedEvents?.();
    if (coalesced?.length) samples = coalesced;
  } catch { /* Some browsers expose the method but decline the request. */ }

  const eventTimestamp = eventTime(event);
  if (samples.length === 0 || eventTime(samples[samples.length - 1]) !== eventTimestamp) samples.push(event);
  for (const sample of samples) {
    const timestamp = eventTime(sample);
    if (lastMotionAt !== null && timestamp <= lastMotionAt) continue;
    if (lastMotionAt !== null) {
      lastMotionDelta = timestamp - lastMotionAt;
      movementTimes.push(timestamp);
    } else movementTimes.push(timestamp);
    lastMotionAt = timestamp;
  }
  trimToLimit(movementTimes, maximumMovementSamples);
  scheduleTelemetryUpdate(eventTimestamp);
}

function handlePointerMove(event) {
  if (event.pointerType !== "mouse") return;
  for (const [button, zone] of buttonZones) {
    if (heldButtons.has(zone.key) && !(event.buttons & buttonMasks[button])) setHeld(button, false);
  }
  for (const button of heldExtraButtons) {
    const mask = 1 << button;
    // MouseEvent.buttons is a 32-bit mask; cover extra buttons through bit 31.
    if (button < 32 && !(event.buttons & mask)) setHeld(button, false);
  }

  const bounds = pad.getBoundingClientRect();
  const x = Math.round(((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 100);
  const y = Math.round(((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 100);
  pendingPointerPosition = { x, y };
  addMovementSamples(event);
  if (!hasReceivedInput) markInput("Pointer moving", "Your cursor is inside the test area.", "move");
}

pad.addEventListener("pointerdown", handlePointerDown, { capture: true, passive: false });
pad.addEventListener("mousedown", handleMouseDown, { capture: true, passive: false });
pad.addEventListener("pointerup", handlePointerUp, { capture: true, passive: false });
pad.addEventListener("mouseup", handleMouseUp, { capture: true, passive: false });
pad.addEventListener("auxclick", handleAuxClick, { capture: true, passive: false });
pad.addEventListener("pointercancel", (event) => {
  if (event.pointerType !== "mouse") recentNonMousePointerAt = eventTime(event);
  releaseButton(event.button);
}, { capture: true });
pad.addEventListener("lostpointercapture", (event) => releaseButton(event.button), { capture: true });
window.addEventListener("pointerup", handlePointerUp);
window.addEventListener("mouseup", handleMouseUp);
window.addEventListener("blur", clearHeldButtons);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearHeldButtons();
});
pad.addEventListener("contextmenu", (event) => event.preventDefault());
pad.addEventListener("wheel", handleWheel, { capture: true, passive: false });
pad.addEventListener("pointermove", handlePointerMove, { passive: true });

mouseTypeSelect.addEventListener("change", () => setMouseType(mouseTypeSelect.value));
gamingModeToggle.addEventListener("click", () => setMouseType(mouseType === "gaming" ? "standard" : "gaming"));
sideNavigationLock.addEventListener("click", () => setSideNavigationLock(!sideNavigationLocked));
clickGapThreshold.addEventListener("change", updateShortGapCount);
setMouseType("standard");
setSideNavigationLock(false);

document.querySelector("#reset-button").addEventListener("click", () => {
  for (const key of counts.keys()) {
    counts.set(key, 0);
    updatePressCount(key);
  }

  scrollCounts.up = 0;
  scrollCounts.down = 0;
  scrollUpCount.textContent = "0";
  scrollDownCount.textContent = "0";
  totalPresses = 0;
  totalCount.textContent = "0";
  lastPressTimes.clear();
  recentPressSources.clear();
  extraButtonCounts.clear();
  clickGapSamples.length = 0;
  movementTimes.length = 0;
  primaryClickTimes.length = 0;
  lastMotionAt = null;
  lastMotionDelta = null;
  pendingPointerPosition = null;
  telemetryVisibleUntil = 0;
  if (telemetryFrame) cancelAnimationFrame(telemetryFrame);
  telemetryFrame = 0;
  setTextIfChanged("#polling-average", "—");
  setTextIfChanged("#polling-peak", "—");
  setTextIfChanged("#polling-delta", "—");
  setTextIfChanged("#gaming-last-click-gap", "—");
  setTextIfChanged("#minimum-click-gap", "—");
  setTextIfChanged("#primary-cps", "0.0 CPS");
  updateShortGapCount();
  renderExtraButtonSummary();
  lastInterval.textContent = "—";
  intervalCaption.textContent = "Press the same button twice to compare intervals.";
  recentEvents.length = 0;
  renderEvents();
  clearHeldButtons();
  pad.querySelector(".last-pressed")?.classList.remove("last-pressed");
  document.querySelector("#last-button").textContent = "No button pressed yet";
  hasReceivedInput = false;
  signalCard.classList.remove("has-input");
  signalTitle.textContent = "No input yet";
  signalCopy.textContent = "Move, click or scroll inside the test area to see what arrives.";
  connectionText.textContent = "Ready for input";
  pointerReadout.textContent = "POINTER —, —";
});
