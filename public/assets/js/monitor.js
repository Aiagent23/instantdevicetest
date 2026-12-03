const stage = document.querySelector("#pattern-stage");
if (stage) {
  const patterns = [
    { id: "red", name: "Solid red" },
    { id: "green", name: "Solid green" },
    { id: "blue", name: "Solid blue" },
    { id: "white", name: "Solid white" },
    { id: "black", name: "Solid black" },
    { id: "gray25", name: "Dark gray · 25%" },
    { id: "gray50", name: "Middle gray · 50%" },
    { id: "gray75", name: "Light gray · 75%" },
    { id: "gradient", name: "Smooth grayscale gradient" },
  ];
  let patternIndex = 0;
  let controlsHidden = false;
  const screen = document.querySelector("#pattern-screen");
  const controls = document.querySelector("#pattern-controls");
  const status = document.querySelector("#monitor-status");

  function showPattern(index) {
    patternIndex = (index + patterns.length) % patterns.length;
    const pattern = patterns[patternIndex];
    screen.dataset.pattern = pattern.id;
    document.querySelector("#pattern-name").textContent = pattern.name;
    document.querySelector("#pattern-step").textContent = (patternIndex + 1) + " of " + patterns.length;
    status.textContent = pattern.name + " displayed. Look for pixels that remain a different color, uneven gray areas, or visible bands.";
  }

  document.querySelector("#pattern-prev").addEventListener("click", () => showPattern(patternIndex - 1));
  document.querySelector("#pattern-next").addEventListener("click", () => showPattern(patternIndex + 1));
  document.querySelector("#pattern-hide").addEventListener("click", () => {
    controlsHidden = !controlsHidden;
    controls.hidden = controlsHidden;
    document.querySelector("#pattern-restore").hidden = !controlsHidden;
    document.querySelector("#pattern-restore").focus();
    document.querySelector("#pattern-hide").textContent = controlsHidden ? "Controls hidden" : "Hide controls";
    status.textContent = controlsHidden ? "Controls hidden. Select Restore controls to show them again." : "Pattern controls restored.";
  });
  document.querySelector("#pattern-restore").addEventListener("click", () => {
    controlsHidden = false;
    controls.hidden = false;
    document.querySelector("#pattern-restore").hidden = true;
    document.querySelector("#pattern-hide").textContent = "Hide controls";
    document.querySelector("#pattern-hide").focus();
    status.textContent = "Pattern controls restored.";
  });
  document.querySelector("#pattern-fullscreen").addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement && !stage.requestFullscreen) {
        status.textContent = "Fullscreen is unavailable here. Use the in-page patterns below.";
        return;
      }
      if (!document.fullscreenElement) await stage.requestFullscreen();
      else if (document.fullscreenElement) await document.exitFullscreen();
      stage.focus();
      status.textContent = document.fullscreenElement ? "Fullscreen inspection active. Use arrow keys to change patterns and Escape to leave." : "Fullscreen closed. In-page pattern remains available.";
    } catch {
      status.textContent = "Fullscreen was unavailable or declined. Continue using the in-page pattern and controls.";
    }
  });
  document.addEventListener("fullscreenchange", () => {
    document.querySelector("#pattern-fullscreen").textContent = document.fullscreenElement ? "Exit fullscreen" : "Enter fullscreen";
    if (!document.fullscreenElement) {
      controlsHidden = false;
      controls.hidden = false;
      document.querySelector("#pattern-restore").hidden = true;
      document.querySelector("#pattern-hide").textContent = "Hide controls";
      status.textContent = "Fullscreen closed. The in-page pattern and controls are available.";
    }
  });
  document.addEventListener("keydown", (event) => {
    if (!stage.contains(document.activeElement) && document.fullscreenElement !== stage) return;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      showPattern(patternIndex + 1);
      event.preventDefault();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      showPattern(patternIndex - 1);
      event.preventDefault();
    }
  });
  showPattern(0);

  const frameStatus = document.querySelector("#frame-status");
  let frameActive = false;
  let rafId = 0;
  let deadline = 0;
  let previousTimestamp = null;
  let intervals = [];

  function finishFrame(cancelled) {
    if (!frameActive) return;
    frameActive = false;
    cancelAnimationFrame(rafId);
    rafId = 0;
    document.querySelector("#frame-start").disabled = false;
    document.querySelector("#frame-stop").disabled = true;
    if (cancelled) {
      intervals = [];
      document.querySelector("#frame-count").textContent = "0";
      document.querySelector("#frame-median").textContent = "—";
      document.querySelector("#frame-hz").textContent = "—";
      document.querySelector("#frame-long").textContent = "—";
      frameStatus.textContent = "Frame timing cancelled because the tab was hidden or the run was stopped.";
      return;
    }
    const positive = intervals.filter((value) => Number.isFinite(value) && value > 0);
    document.querySelector("#frame-count").textContent = String(positive.length);
    if (positive.length < 30) {
      document.querySelector("#frame-median").textContent = "—";
      document.querySelector("#frame-hz").textContent = "—";
      document.querySelector("#frame-long").textContent = "—";
      frameStatus.textContent = "Too few visible frame intervals for an estimate. Repeat while the page stays in front.";
      return;
    }
    const sorted = positive.slice().sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    const longFrames = positive.filter((value) => value > median * 1.5).length;
    document.querySelector("#frame-median").textContent = median.toFixed(2) + " ms";
    document.querySelector("#frame-hz").textContent = (1000 / median).toFixed(1) + " Hz";
    document.querySelector("#frame-long").textContent = String(longFrames);
    frameStatus.textContent = "Estimate complete. Browser animation timing can differ from the panel refresh rate.";
  }

  function sampleFrame(timestamp) {
    if (!frameActive || document.hidden) return;
    if (previousTimestamp !== null) {
      const interval = timestamp - previousTimestamp;
      if (interval > 0 && intervals.length < 3000) intervals.push(interval);
    }
    previousTimestamp = timestamp;
    document.querySelector("#frame-count").textContent = String(intervals.length);
    if (timestamp >= deadline) {
      finishFrame(false);
      return;
    }
    rafId = requestAnimationFrame(sampleFrame);
  }

  document.querySelector("#frame-start").addEventListener("click", () => {
    finishFrame(true);
    intervals = [];
    previousTimestamp = null;
    frameActive = true;
    deadline = performance.now() + 5000;
    document.querySelector("#frame-start").disabled = true;
    document.querySelector("#frame-stop").disabled = false;
    frameStatus.textContent = "Measuring visible requestAnimationFrame intervals for five seconds.";
    rafId = requestAnimationFrame(sampleFrame);
  });
  document.querySelector("#frame-stop").addEventListener("click", () => finishFrame(true));
  document.querySelector("#frame-reset").addEventListener("click", () => {
    finishFrame(true);
    intervals = [];
    document.querySelector("#frame-count").textContent = "0";
    document.querySelector("#frame-median").textContent = "—";
    document.querySelector("#frame-hz").textContent = "—";
    document.querySelector("#frame-long").textContent = "—";
    frameStatus.textContent = "Ready. Start a five-second visible-page timing sample.";
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) finishFrame(true); });

  document.querySelector("#save-observation").addEventListener("click", () => {
    const note = document.querySelector("#observation-note").value.trim();
    document.querySelector("#saved-observation").textContent = note ? "Local note for this page: “" + note + "”" : "No note entered.";
  });
}
