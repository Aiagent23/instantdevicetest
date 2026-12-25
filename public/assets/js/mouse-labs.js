import { movementPauseMs, pointerSamples } from "./pointer-samples.js";

const tool = document.body.dataset.tool;
const $ = (selector) => document.querySelector(selector);

function writeStatus(node, message) {
  if (node) node.textContent = message;
}

function formatCount(value) {
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

// Keep comparable completed runs only, in memory for the lifetime of this page.
function runComparison(output, unit, digits) {
  const values = [];
  let group;
  function clear() {
    values.length = 0;
    output.textContent = "";
    output.hidden = true;
  }
  function add(value, key) {
    if (key !== group) clear();
    group = key;
    values.push(value);
    if (values.length > 3) values.shift();
    const formatted = values.map(number => number.toFixed(digits));
    let summary = "Recent runs (" + unit + "): " + formatted.join(" · ") + ". ";
    if (values.length === 3) {
      const [low, median, high] = [...values].sort((a, b) => a - b);
      summary += "Median " + median.toFixed(digits) + " " + unit + ". Range "
        + low.toFixed(digits) + "–" + high.toFixed(digits) + " " + unit + ".";
    } else {
      summary += values.length === 1 ? "Complete two more runs to compare." : "One more run to compare.";
    }
    output.hidden = false;
    output.textContent = summary;
  }
  return { add, clear };
}

function initDoubleClick() {
  const pad = $("#double-pad");
  if (!pad) return;
  const status = $("#double-status");
  const buttonSelect = $("#button-select");
  const threshold = $("#threshold");
  let active = false;
  let observed = 0;
  let previousDown = null;
  let intervals = [];
  let intervalCount = 0;
  let shortCount = 0;
  let shortestInterval = null;
  let nonMousePointer = false;
  const labels = { 0: "Primary", 1: "Wheel click", 2: "Secondary", 3: "Side back", 4: "Side forward" };

  function render() {
    $("#observed-count").textContent = String(observed);
    $("#interval-total").textContent = String(intervalCount);
    const ms = Number(threshold.value) || 50;
    $("#short-count").textContent = String(shortCount);
    $("#short-threshold").textContent = String(ms);
    $("#shortest-interval").textContent = shortestInterval !== null ? shortestInterval.toFixed(1) + " ms" : "—";
    const list = $("#interval-list");
    list.replaceChildren();
    const recent = intervals.slice().reverse();
    if (recent.length === 0) {
      const item = document.createElement("li");
      item.textContent = "Intervals appear after two presses of the selected button.";
      list.append(item);
    } else {
      recent.forEach((value, index) => {
        const item = document.createElement("li");
        item.textContent = "Pair " + (intervalCount - index) + ": " + value.toFixed(1) + " ms";
        list.append(item);
      });
    }
  }

  function resetRun() {
    active = false;
    observed = 0;
    previousDown = null;
    intervals = [];
    intervalCount = 0;
    shortCount = 0;
    shortestInterval = null;
    $("#finish-run").disabled = true;
    $("#start-run").disabled = false;
    buttonSelect.disabled = false;
    threshold.disabled = false;
    $("#double-pad").classList.remove("is-active");
    writeStatus(status, "Ready. Start a run, then make ten deliberate single presses.");
    render();
  }

  $("#start-run").addEventListener("click", () => {
    resetRun();
    active = true;
    $("#finish-run").disabled = false;
    $("#start-run").disabled = true;
    buttonSelect.disabled = true;
    threshold.disabled = true;
    pad.classList.add("is-active");
    writeStatus(status, "Run active. Count ten physical presses, then choose Finish run.");
    pad.focus();
  });

  $("#finish-run").addEventListener("click", () => {
    if (!active) return;
    active = false;
    pad.classList.remove("is-active");
    $("#finish-run").disabled = true;
    $("#start-run").disabled = false;
    const ms = Number(threshold.value) || 50;
    buttonSelect.disabled = false;
    threshold.disabled = false;
    let advice = "If you pressed ten times, the count matches. If files still open unexpectedly, check the app’s single-click setting.";
    if (observed < 10) advice = "If you pressed ten times, check the selected button and keep the pointer over the pad for each press.";
    else if (observed > 10 || shortCount) advice = "If you made ten slow presses, compare the shortest gap with your rhythm and repeat with a second mouse.";
    writeStatus(status, "Finished with " + observed + " presses. Gaps under " + ms + " ms: " + shortCount + ". " + advice);
  });

  $("#reset-run").addEventListener("click", resetRun);
  threshold.addEventListener("input", resetRun);
  buttonSelect.addEventListener("change", resetRun);
  pad.addEventListener("pointerdown", (event) => {
    nonMousePointer = event.pointerType !== "mouse";
  });
  pad.addEventListener("mousedown", (event) => {
    if (!active || nonMousePointer || event.sourceCapabilities?.firesTouchEvents || !labels[event.button]) return;
    if (event.button !== Number(buttonSelect.value)) return;
    event.preventDefault();
    const now = event.timeStamp;
    if (previousDown !== null && now > previousDown) {
      const interval = now - previousDown;
      intervalCount += 1;
      shortestInterval = shortestInterval === null ? interval : Math.min(shortestInterval, interval);
      if (interval < (Number(threshold.value) || 50)) shortCount += 1;
      intervals.push(interval);
      if (intervals.length > 20) intervals.shift();
    }
    previousDown = now;
    observed += 1;
    render();
  });
  pad.addEventListener("contextmenu", (event) => event.preventDefault());
  for (const type of ["mouseup", "auxclick"]) {
    pad.addEventListener(type, (event) => {
      if (active && event.button >= 3) event.preventDefault();
    });
  }
  render();
}

function initScroll() {
  const pad = $("#scroll-pad");
  if (!pad) return;
  const status = $("#scroll-status");
  const state = { active: false, direction: "free", up: 0, down: 0, opposite: 0, lastY: 0, lastX: 0, unit: "—" };
  const units = ["pixels", "lines", "pages"];

  function render() {
    $("#scroll-up").textContent = String(state.up);
    $("#scroll-down").textContent = String(state.down);
    $("#scroll-opposite").textContent = String(state.opposite);
    $("#scroll-last-y").textContent = formatCount(state.lastY);
    $("#scroll-last-x").textContent = formatCount(state.lastX);
    $("#scroll-unit").textContent = state.unit;
    $("#scroll-direction-label").textContent = state.direction === "free" ? "Free scroll" : "Guided " + state.direction;
  }

  function start(direction) {
    Object.assign(state, { active: true, direction, up: 0, down: 0, opposite: 0, lastY: 0, lastX: 0, unit: "—" });
    $("#scroll-stop").disabled = false;
    writeStatus(status, direction === "free" ? "Free scroll check is active." : "Scroll " + direction + " over the pad. Opposite-direction events will be counted.");
    render();
  }

  function stop() {
    state.active = false;
    $("#scroll-stop").disabled = true;
    let reading = "Check which direction increased the most, then choose that guide and repeat the motion.";
    if (!state.up && !state.down) reading = "No vertical events reached the pad. Check the pointer position and try a vertical stroke.";
    else if (state.direction !== "free") {
      reading = state.opposite
        ? state.opposite + " of " + (state.up + state.down) + " vertical events went against the guide. Check the direction in Free scroll before repeating."
        : "All vertical events matched the guide. Try the other direction next.";
    }
    writeStatus(status, reading);
  }

  $("#scroll-up-start").addEventListener("click", () => start("up"));
  $("#scroll-down-start").addEventListener("click", () => start("down"));
  $("#scroll-free-start").addEventListener("click", () => start("free"));
  $("#scroll-stop").addEventListener("click", stop);
  $("#scroll-reset").addEventListener("click", () => {
    Object.assign(state, { active: false, direction: "free", up: 0, down: 0, opposite: 0, lastY: 0, lastX: 0, unit: "—" });
    $("#scroll-stop").disabled = true;
    writeStatus(status, "Ready. Choose free scroll or a guided direction.");
    render();
  });

  pad.addEventListener("wheel", (event) => {
    if (event.ctrlKey || !state.active) return;
    event.preventDefault();
    state.lastY = event.deltaY;
    state.lastX = event.deltaX;
    state.unit = units[event.deltaMode] || "browser units";
    if (event.deltaY < 0) {
      state.up += 1;
      if (state.direction === "down") state.opposite += 1;
    } else if (event.deltaY > 0) {
      state.down += 1;
      if (state.direction === "up") state.opposite += 1;
    }
    render();
  }, { passive: false });
  render();
}

function initMovement() {
  const pad = $("#movement-pad");
  if (!pad) return;
  const status = $("#movement-status");
  const comparison = runComparison($("#movement-comparison"), "Hz", 1);
  $("#movement-clear").addEventListener("click", comparison.clear);
  let active = false;
  let startedAt = 0;
  let timer = 0;
  let frame = 0;
  let lastTimestamp = null;
  let intervalCount = 0;
  let durationSum = 0;
  let usedCoalesced = false;

  function clearRun() {
    window.clearInterval(timer);
    window.clearTimeout(frame);
    timer = 0;
    frame = 0;
    active = false;
    pad.classList.remove("is-active");
    $("#movement-start").disabled = false;
  }

  function finish(cancelled) {
    if (!active) return;
    clearRun();
    const enough = intervalCount >= 20 && durationSum >= 500;
    $("#movement-countdown").textContent = cancelled ? "—" : "0.0 s";
    $("#movement-samples").textContent = String(intervalCount);
    $("#movement-method").textContent = usedCoalesced ? "Coalesced pointer samples where available" : "Pointer movement events";
    if (cancelled) {
      $("#movement-hz").textContent = "—";
      $("#movement-mean").textContent = "—";
      writeStatus(status, "Run cancelled because the pointer left the pad or the page lost focus. Start again to collect a fresh sweep.");
      return;
    }
    if (!enough) {
      $("#movement-hz").textContent = "—";
      $("#movement-mean").textContent = "—";
      writeStatus(status, "Not enough movement samples for an estimate. Try one continuous three-second sweep inside the pad.");
      return;
    }
    const rate = 1000 * intervalCount / durationSum;
    $("#movement-hz").textContent = rate.toFixed(1) + " Hz";
    comparison.add(rate, usedCoalesced);
    $("#movement-mean").textContent = (durationSum / intervalCount).toFixed(2) + " ms";
    writeStatus(status, "Estimate ready. This is browser movement event timing, not USB polling rate or end-to-end latency.");
  }

  $("#movement-start").addEventListener("click", () => {
    clearRun();
    active = true;
    startedAt = performance.now();
    lastTimestamp = null;
    intervalCount = 0;
    durationSum = 0;
    usedCoalesced = false;
    $("#movement-hz").textContent = "—";
    $("#movement-mean").textContent = "—";
    $("#movement-samples").textContent = "0";
    $("#movement-method").textContent = "Waiting for movement";
    $("#movement-start").disabled = true;
    pad.classList.add("is-active");
    pad.focus();
    writeStatus(status, "Move continuously inside the pad for three seconds.");
    frame = window.setTimeout(() => finish(false), 3000);
    timer = window.setInterval(() => {
      const remaining = Math.max(0, (3000 - (performance.now() - startedAt)) / 1000);
      $("#movement-countdown").textContent = remaining.toFixed(1) + " s";
      $("#movement-samples").textContent = String(intervalCount);
    }, 100);
  });

  pad.addEventListener("pointermove", (event) => {
    if (!active || event.pointerType !== "mouse") return;
    const source = pointerSamples(event);
    if (source[0] !== event) usedCoalesced = true;
    for (const sample of source) {
      const timestamp = sample.timeStamp;
      if (!Number.isFinite(timestamp) || timestamp <= 0) continue;
      if (lastTimestamp !== null) {
        const gap = timestamp - lastTimestamp;
        if (gap > 0 && gap <= movementPauseMs) {
          intervalCount += 1;
          durationSum += gap;
        }
      }
      if (lastTimestamp === null || timestamp > lastTimestamp) lastTimestamp = timestamp;
    }
  });
  pad.addEventListener("pointerleave", () => finish(true));
  document.addEventListener("visibilitychange", () => { if (document.hidden) finish(true); });
  window.addEventListener("blur", () => finish(true));
}

function initCps() {
  const pad = $("#cps-pad");
  if (!pad) return;
  const status = $("#cps-status");
  const duration = $("#cps-duration");
  const comparison = runComparison($("#cps-comparison"), "CPS", 2);
  const prompt = $("#cps-pad strong");
  let phase = "idle";
  let deadline = 0;
  let selectedSeconds = 5;
  let clicks = 0;
  let timer = 0;
  let runPointerType = "mouse";

  function stopTimer() {
    window.clearInterval(timer);
    timer = 0;
  }

  function finish(cancelled) {
    if (phase !== "running" && phase !== "armed") return;
    stopTimer();
    phase = "idle";
    prompt.textContent = "Arm another attempt to start";
    pad.classList.remove("is-active");
    $("#cps-arm").disabled = false;
    $("#cps-stop").disabled = true;
    duration.disabled = false;
    if (cancelled) {
      writeStatus(status, "Attempt cancelled. No result was finalized.");
      $("#cps-result").textContent = "—";
      return;
    }
    const rate = clicks / selectedSeconds;
    $("#cps-countdown").textContent = "0.00 s";
    $("#cps-result").textContent = rate.toFixed(2) + " CPS";
    comparison.add(rate, selectedSeconds + "-" + runPointerType);
    writeStatus(status, selectedSeconds + "-second " + (runPointerType === "touch" ? "tap" : "click") + " attempt complete. " + rate.toFixed(2) + " CPS.");
  }

  function begin(event) {
    selectedSeconds = Number(duration.value);
    runPointerType = event.pointerType === "touch" ? "touch" : "mouse";
    $("#cps-input").textContent = runPointerType === "touch" ? "Touch" : "Mouse";
    prompt.textContent = runPointerType === "touch" ? "Keep tapping here" : "Keep clicking here";
    phase = "running";
    deadline = event.timeStamp + selectedSeconds * 1000;
    clicks = 1;
    $("#cps-count").textContent = "1";
    $("#cps-result").textContent = "—";
    $("#cps-arm").disabled = true;
    $("#cps-stop").disabled = false;
    pad.classList.add("is-active");
    writeStatus(status, "Clock started on the first " + runPointerType + " input.");
    stopTimer();
    timer = window.setInterval(() => {
      const remaining = Math.max(0, deadline - performance.now());
      $("#cps-countdown").textContent = (remaining / 1000).toFixed(2) + " s";
      if (performance.now() >= deadline) finish(false);
    }, 25);
  }

  $("#cps-arm").addEventListener("click", () => {
    finish(true);
    clicks = 0;
    selectedSeconds = Number(duration.value);
    phase = "armed";
    prompt.textContent = "Click or tap to begin";
    $("#cps-input").textContent = "—";
    duration.disabled = true;
    $("#cps-count").textContent = "0";
    $("#cps-countdown").textContent = selectedSeconds.toFixed(2) + " s";
    $("#cps-result").textContent = "—";
    $("#cps-arm").disabled = true;
    $("#cps-stop").disabled = false;
    pad.classList.add("is-active");
    writeStatus(status, "Armed. The first primary mouse press or tap inside the pad starts the clock.");
  });
  $("#cps-stop").addEventListener("click", () => finish(true));
  function reset() {
    finish(true);
    comparison.clear();
    prompt.textContent = "Arm an attempt first";
    $("#cps-input").textContent = "—";
    phase = "idle";
    $("#cps-count").textContent = "0";
    $("#cps-countdown").textContent = "—";
    $("#cps-result").textContent = "—";
    $("#cps-stop").disabled = true;
    $("#cps-arm").disabled = false;
    writeStatus(status, "Ready. Choose a duration and arm a new attempt.");
  }
  duration.addEventListener("change", reset);
  $("#cps-reset").addEventListener("click", reset);
  pad.addEventListener("pointerdown", (event) => {
    if (!["touch", "mouse"].includes(event.pointerType) || event.button !== 0 || !event.isPrimary) return;
    if (phase === "running" && runPointerType !== event.pointerType) return;
    if (phase !== "armed" && phase !== "running") return;
    event.preventDefault();
    if (phase === "armed") {
      begin(event);
      return;
    }
    if (event.timeStamp >= deadline) {
      finish(false);
      return;
    }
    clicks += 1;
    $("#cps-count").textContent = String(clicks);
  });
  pad.addEventListener("contextmenu", (event) => event.preventDefault());
  document.addEventListener("visibilitychange", () => { if (document.hidden) finish(true); });
}

if (tool === "mouse-double") initDoubleClick();
if (tool === "mouse-scroll") initScroll();
if (tool === "mouse-movement") initMovement();
if (tool === "mouse-cps") initCps();
