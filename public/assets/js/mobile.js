const mobileTool = document.body.dataset.tool;

if (mobileTool === "mobile-touch") {
  const surface = document.querySelector("#touch-surface");
  const activeTouches = new Map();
  const markers = document.querySelector("#touch-indicators");
  const trail = document.querySelector("#touch-trail");
  const showTrail = document.querySelector("#touch-keep");
  const ink = trail.getContext("2d");
  let completed = 0;
  let maxContacts = 0;
  let announcedMouse = false;

  function renderCount() {
    document.querySelector("#touch-live-count").textContent = activeTouches.size + (activeTouches.size === 1 ? " active contact" : " active contacts");
    document.querySelector("#touch-taps").textContent = String(completed);
    document.querySelector("#touch-max").textContent = String(maxContacts);
    markers.replaceChildren(...[...activeTouches.values()].map((touch) => touch.marker));
  }
  function clearTrail() {
    ink?.clearRect(0, 0, trail.width, trail.height);
  }
  function resizeTrail() {
    const width = surface.clientWidth;
    const height = surface.clientHeight;
    if (trail.width !== width || trail.height !== height) {
      trail.width = width;
      trail.height = height;
    }
  }
  showTrail.disabled = !ink;
  showTrail.addEventListener("change", clearTrail);
  if (window.ResizeObserver) new ResizeObserver(resizeTrail).observe(surface);
  else window.addEventListener("resize", resizeTrail);
  resizeTrail();
  function place(touch, event) {
    const bounds = surface.getBoundingClientRect();
    if (ink && showTrail.checked) {
      // Mark individual samples. Joining them would draw across missed touches.
      ink.fillStyle = "#397ccc";
      ink.beginPath();
      ink.arc(event.clientX - bounds.left - surface.clientLeft, event.clientY - bounds.top - surface.clientTop, 2, 0, 2 * Math.PI);
      ink.fill();
    }
    touch.marker.style.left = Math.max(0, Math.min(100, (event.clientX - bounds.left) / bounds.width * 100)) + "%";
    touch.marker.style.top = Math.max(0, Math.min(100, (event.clientY - bounds.top) / bounds.height * 100)) + "%";
    if (Number.isFinite(event.pressure) && event.pressure > 0) document.querySelector("#touch-pressure").textContent = Math.round(event.pressure * 100) + "% reported";
  }
  function end(event, released) {
    const touch = activeTouches.get(event.pointerId);
    if (!touch) return;
    if (released) completed += 1;
    try { if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId); } catch {}
    touch.marker.remove();
    activeTouches.delete(event.pointerId);
    renderCount();
  }
  surface.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") {
      if (!announcedMouse) {
        document.querySelector("#touch-status").textContent = "This page counts touchscreen contacts. A mouse or trackpad pointer is intentionally not counted.";
        announcedMouse = true;
      }
      return;
    }
    event.preventDefault();
    const marker = document.createElement("span");
    marker.className = "touch-dot";
    marker.setAttribute("aria-hidden", "true");
    const touch = { marker };
    activeTouches.set(event.pointerId, touch);
    place(touch, event);
    maxContacts = Math.max(maxContacts, activeTouches.size);
    try { surface.setPointerCapture(event.pointerId); } catch {}
    document.querySelector("#touch-status").textContent = "Touch contact detected. Add another finger to check multi-touch.";
    renderCount();
  });
  surface.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch") return;
    const touch = activeTouches.get(event.pointerId);
    if (!touch) return;
    event.preventDefault();
    place(touch, event);
  });
  surface.addEventListener("pointerup", (event) => { if (event.pointerType === "touch") end(event, true); });
  surface.addEventListener("pointercancel", (event) => { if (event.pointerType === "touch") end(event, false); });
  surface.addEventListener("lostpointercapture", (event) => { if (event.pointerType === "touch") end(event, false); });
  document.querySelector("#touch-reset").addEventListener("click", () => {
    for (const touch of activeTouches.values()) touch.marker.remove();
    activeTouches.clear();
    completed = 0;
    clearTrail();
    maxContacts = 0;
    document.querySelector("#touch-pressure").textContent = "Unavailable";
    document.querySelector("#touch-status").textContent = "Counts and marks cleared. Tap the surface to start again.";
    renderCount();
  });
  window.addEventListener("blur", () => {
    for (const pointerId of [...activeTouches.keys()]) end({ pointerId }, false);
  });
  window.addEventListener("pagehide", clearTrail);
}

if (mobileTool === "mobile-orientation") {
  const orientationEvent = window.DeviceOrientationEvent;
  const startButton = document.querySelector("#orientation-start");
  const stopButton = document.querySelector("#orientation-stop");
  const orientationState = document.querySelector("#orientation-state");
  const orientationStatus = document.querySelector("#orientation-status");
  let listening = false;
  let requestGeneration = 0;

  function updateScreen() {
    document.querySelector("#viewport-size").textContent = window.innerWidth + " × " + window.innerHeight + " CSS px";
    document.querySelector("#screen-size").textContent = screen.width + " × " + screen.height + " CSS px";
    const type = screen.orientation?.type || "Unavailable";
    const angle = Number.isFinite(screen.orientation?.angle) ? screen.orientation.angle : Number.isFinite(window.orientation) ? window.orientation : null;
    document.querySelector("#screen-orientation").textContent = angle === null ? type : type + " · " + angle + "°";
    document.querySelector("#pixel-ratio").textContent = Number.isFinite(devicePixelRatio) ? devicePixelRatio.toFixed(2) + "×" : "Unavailable";
  }
  function updateAngles(event) {
    let hasAngles = false;
    for (const [key, id] of [["alpha", "#angle-alpha"], ["beta", "#angle-beta"], ["gamma", "#angle-gamma"]]) {
      const value = event[key];
      hasAngles ||= Number.isFinite(value);
      document.querySelector(id).textContent = Number.isFinite(value) ? value.toFixed(1) + "°" : "Unavailable";
    }
    orientationState.textContent = hasAngles ? "Device angles active" : "Device angles unavailable";
    const message = hasAngles ? "Device angle events are arriving. Use these browser readings as a rough guide." : "The browser is sending orientation events without angle values. Screen readings remain available.";
    if (orientationStatus.textContent !== message) orientationStatus.textContent = message;
  }
  function stopOrientation(message = "Sensor updates stopped.") {
    requestGeneration += 1;
    if (listening) window.removeEventListener("deviceorientation", updateAngles);
    listening = false;
    startButton.disabled = false;
    stopButton.disabled = true;
    document.querySelector("#angle-alpha").textContent = "Unavailable";
    document.querySelector("#angle-beta").textContent = "Unavailable";
    document.querySelector("#angle-gamma").textContent = "Unavailable";
    document.querySelector("#orientation-state").textContent = "Screen updates automatically";
    document.querySelector("#orientation-status").textContent = message;
  }
  async function startOrientation() {
    if (!orientationEvent) {
      document.querySelector("#orientation-status").textContent = "This browser does not expose device orientation events. Screen size and rotation readings remain available.";
      return;
    }
    if (!window.isSecureContext) {
      document.querySelector("#orientation-status").textContent = "Device angle access requires HTTPS or localhost. Screen readings remain available.";
      return;
    }
    const requestId = ++requestGeneration;
    startButton.disabled = true;
    stopButton.disabled = false;
    document.querySelector("#orientation-status").textContent = "Checking device orientation permission…";
    try {
      if (typeof orientationEvent.requestPermission === "function") {
        const permission = await orientationEvent.requestPermission();
        if (permission !== "granted") throw new Error("permission-denied");
      }
      if (requestId !== requestGeneration || document.hidden) return;
      window.addEventListener("deviceorientation", updateAngles);
      listening = true;
      stopButton.disabled = false;
      document.querySelector("#orientation-status").textContent = "Sensor request accepted. Tilt the device slowly; a browser may still withhold sensor values.";
    } catch (error) {
      if (requestId !== requestGeneration) return;
      stopOrientation(error.message === "permission-denied" ? "Orientation permission was not granted. Check site settings or continue using the screen readings." : "Device angles could not start. Check browser permission and try again.");
    }
  }
  startButton.addEventListener("click", startOrientation);
  stopButton.addEventListener("click", () => stopOrientation());
  window.addEventListener("resize", updateScreen);
  screen.orientation?.addEventListener?.("change", updateScreen);
  document.addEventListener("visibilitychange", () => { if (document.hidden && (listening || startButton.disabled)) stopOrientation("Sensor updates stopped because this tab was hidden."); });
  updateScreen();
}

if (mobileTool === "mobile-vibration") {
  const supported = window.isSecureContext && typeof navigator.vibrate === "function";
  const shortButton = document.querySelector("#vibration-short");
  const patternButton = document.querySelector("#vibration-pattern");
  const stopButton = document.querySelector("#vibration-stop");
  let finishTimer = 0;
  document.querySelector("#vibration-support").textContent = supported ? "API available" : "Not supported here";
  document.querySelector("#vibration-api").textContent = supported ? "Available" : "Unavailable";
  shortButton.disabled = !supported;
  patternButton.disabled = !supported;
  if (!supported) document.querySelector("#vibration-status").textContent = window.isSecureContext ? "This browser does not expose the Vibration API. Try a current mobile browser; screen vibration may also be disabled in system settings." : "Vibration API access requires a secure page (HTTPS or localhost).";

  function stopPattern() {
    clearTimeout(finishTimer);
    finishTimer = 0;
    if (supported) {
      try { navigator.vibrate(0); } catch {}
    }
    stopButton.disabled = true;
  }
  function play(pattern, label) {
    if (!supported) return;
    stopPattern();
    let accepted = false;
    try { accepted = navigator.vibrate(pattern); } catch {}
    document.querySelector("#vibration-last").textContent = label;
    document.querySelector("#vibration-response").textContent = accepted ? "Accepted" : "Declined or unavailable";
    document.querySelector("#vibration-status").textContent = accepted ? "Pattern request accepted. Check whether you felt it; this API reply does not confirm hardware response." : "The browser declined or ignored the request. Check device settings or try a supported mobile browser.";
    stopButton.disabled = !accepted;
    if (accepted) finishTimer = setTimeout(() => { stopButton.disabled = true; }, Array.isArray(pattern) ? pattern.reduce((sum, part) => sum + part, 0) : pattern);
  }
  shortButton.addEventListener("click", () => play(80, "One short pulse"));
  patternButton.addEventListener("click", () => play([80, 70, 80], "Two short pulses"));
  stopButton.addEventListener("click", () => {
    stopPattern();
    document.querySelector("#vibration-status").textContent = "Stop requested. If the device continues vibrating, use its system controls.";
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopPattern(); });
  window.addEventListener("pagehide", stopPattern);
}
