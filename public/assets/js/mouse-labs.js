const tool = document.body.dataset.tool;
const $ = (selector) => document.querySelector(selector);

function writeStatus(node, message) {
  if (node) node.textContent = message;
}

function formatCount(value) {
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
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
    writeStatus(status, "Run finished: " + observed + " selected-button presses observed; " + shortCount + " interval(s) were below " + ms + " ms.");
  });

  $("#reset-run").addEventListener("click", resetRun);
  threshold.addEventListener("input", render);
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

  function stop(message) {
    state.active = false;
    $("#scroll-stop").disabled = true;
    writeStatus(status, message || "Scroll check stopped. Results remain visible until Reset.");
  }

  $("#scroll-up-start").addEventListener("click", () => start("up"));
  $("#scroll-down-start").addEventListener("click", () => start("down"));
  $("#scroll-free-start").addEventListener("click", () => start("free"));
  $("#scroll-stop").addEventListener("click", () => stop());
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
      writeStatus(status, "Run cancelled because the pointer left the pad or the tab was hidden. Start again to collect a fresh sweep.");
      return;
    }
    if (!enough) {
      $("#movement-hz").textContent = "—";
      $("#movement-mean").textContent = "—";
      writeStatus(status, "Not enough movement samples for an estimate. Try one continuous three-second sweep inside the pad.");
      return;
    }
    $("#movement-hz").textContent = (1000 * intervalCount / durationSum).toFixed(1) + " Hz";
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
    const samples = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [];
    const source = samples.length ? samples : [event];
    if (samples.length) usedCoalesced = true;
    for (const sample of source) {
      const timestamp = sample.timeStamp;
      if (!Number.isFinite(timestamp) || timestamp <= 0) continue;
      if (lastTimestamp !== null) {
        const gap = timestamp - lastTimestamp;
        if (gap > 0 && gap <= 100) {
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
    const wasRunning = phase === "running";
    phase = "idle";
    pad.classList.remove("is-active");
    $("#cps-arm").disabled = false;
    $("#cps-stop").disabled = true;
    duration.disabled = false;
    if (cancelled) {
      writeStatus(status, "Attempt cancelled. No result was finalized.");
      $("#cps-result").textContent = "—";
      return;
    }
    if (!wasRunning) {
      writeStatus(status, "Ready. Arm a new attempt; the clock starts on your first click or tap.");
      return;
    }
    $("#cps-result").textContent = (clicks / selectedSeconds).toFixed(2) + " CPS";
    writeStatus(status, selectedSeconds + "-second " + (runPointerType === "touch" ? "tap" : "click") + " attempt complete: " + clicks + " accepted input(s).");
  }

  function begin(event) {
    selectedSeconds = Number(duration.value);
    clicks = 0;
    runPointerType = event.pointerType === "touch" ? "touch" : "mouse";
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
  $("#cps-reset").addEventListener("click", () => {
    finish(true);
    phase = "idle";
    $("#cps-count").textContent = "0";
    $("#cps-countdown").textContent = "—";
    $("#cps-result").textContent = "—";
    $("#cps-stop").disabled = true;
    $("#cps-arm").disabled = false;
    writeStatus(status, "Ready. Choose a duration and arm a new attempt.");
  });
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
