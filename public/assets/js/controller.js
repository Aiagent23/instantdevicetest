const controllerPage = document.querySelector("#controller-page");
if (controllerPage) {
  const status = document.querySelector("#controller-status");
  const select = document.querySelector("#gamepad-select");
  let scanning = false;
  let rafId = 0;
  let selectedIndex = null;
  let restRun = null;
  let vibrating = null;
  let deviceSignature = null;
  let lastMapping = null;
  let lastStatus = "";
  let selectedProfile = "xbox";
  const faceNames = {
    xbox: ["A", "B", "X", "Y"], ps5: ["×", "○", "□", "△"],
    switch: ["B", "A", "Y", "X"], elite: ["A", "B", "X", "Y"],
    retro: ["Bottom", "Right", "Left", "Top"], hybrid: ["0", "1", "2", "3"],
    arcade: ["0", "1", "2", "3"], mobile: ["A", "B", "X", "Y"], sim: ["0", "1", "2", "3"],
  };
  const profileNotes = {
    xbox: "Xbox style reference selected. Browser-reported button and axis indexes remain the source of readings.",
    ps5: "PS5 style reference selected. The diagram labels standard face-button positions with PlayStation symbols; it does not identify the connected model.",
    switch: "Switch Pro style reference selected. Nintendo face letters reflect the selected visual layout; browser values are still reported by index.",
    elite: "Pro / Elite reference selected. Paddles, trigger locks and polling rate are not exposed as standard Gamepad readings.",
    retro: "Retro reference selected. Retro layouts vary, so face positions use neutral labels rather than guessing button names.",
    hybrid: "Trackpad / hybrid reference selected. Touch-contact count appears only if this browser exposes optional gamepad touch data; gyro is not inferred.",
    arcade: "Arcade / fight-stick reference selected. Stick and button layouts vary; raw browser values are not assigned guessed names.",
    mobile: "Mobile / telescopic reference selected. The browser reports available inputs; the attached phone display is not inspected.",
    sim: "Sim gear reference selected. Racing and flight controls vary; button and axis indexes are shown without guessing their physical role.",
  };

  function applyProfile(profile) {
    selectedProfile = profile;
    document.querySelectorAll(".profile-card").forEach((button) => {
      const selected = button.dataset.profile === profile;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    document.querySelector("#profile-note").textContent = profileNotes[profile];
    const visual = document.querySelector(".controller-visual");
    if (visual) {
      visual.dataset.profile = profile;
      visual.setAttribute("aria-label", profileNotes[profile]);
    }
    (faceNames[profile] || faceNames.xbox).forEach((label, index) => {
      const control = document.querySelector('[data-pad-control="' + index + '"] b');
      if (control) control.textContent = label;
    });
  }
  document.querySelectorAll(".profile-card").forEach((button) => {
    button.addEventListener("click", () => applyProfile(button.dataset.profile));
  });

  function say(message) {
    if (message === lastStatus) return;
    lastStatus = message;
    status.textContent = message;
  }
  function games() {
    if (typeof navigator.getGamepads !== "function") return [];
    try { return Array.from(navigator.getGamepads()); } catch { return []; }
  }
  function clearReadings() {
    document.querySelectorAll("[data-pad-control]").forEach((node) => {
      node.classList.remove("is-active");
      const value = node.querySelector("output");
      if (value) value.textContent = "—";
    });
    ["#stick-left-x", "#stick-left-y", "#stick-left-offset", "#stick-right-x", "#stick-right-y", "#stick-right-offset", "#trigger-left", "#trigger-right", "#rest-left", "#rest-right"].forEach((id) => {
      const node = document.querySelector(id);
      if (node) node.textContent = "—";
    });
    document.querySelector("#generic-readings").replaceChildren();
    document.querySelector("#standard-controller-view").hidden = true;
    document.querySelector("#standard-trigger-readings").hidden = true;
    document.querySelector("#generic-panel").hidden = true;
    document.querySelector("#gamepad-touch-section").hidden = true;
  }
  function stop(message) {
    stopRumble();
    scanning = false;
    select.replaceChildren(new Option("Start detection to select a controller", ""));
    select.disabled = true;
    document.querySelector("#selected-gamepad").textContent = "No controller selected";
    document.querySelector("#rumble-start").disabled = true;
    cancelAnimationFrame(rafId);
    rafId = 0;
    restRun = null;
    document.querySelector("#controller-start").disabled = false;
    document.querySelector("#controller-stop").disabled = true;
    document.querySelector("#rest-start").disabled = true;
    selectedIndex = null;
    deviceSignature = null;
    lastMapping = null;
    clearReadings();
    say(message || "Detection stopped. Readings were cleared.");
  }
  function updateChoices(pads) {
    const available = pads.filter((pad) => pad && pad.connected);
    const signature = available.map((pad) => pad.index + ":" + pad.id + ":" + pad.mapping).join("|");
    if (signature === deviceSignature) return available;
    deviceSignature = signature;
    const prior = select.value;
    select.replaceChildren();
    if (!available.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No connected controller detected";
      select.append(option);
      select.disabled = true;
      selectedIndex = null;
      return available;
    }
    available.forEach((pad) => {
      const option = document.createElement("option");
      option.value = String(pad.index);
      option.textContent = "Slot " + pad.index + " · " + (pad.id || "Controller") + (pad.mapping === "standard" ? " · standard mapping" : " · generic mapping");
      select.append(option);
    });
    select.disabled = false;
    if (available.some((pad) => String(pad.index) === prior)) select.value = prior;
    selectedIndex = Number(select.value);
    return available;
  }
  function setControl(index, active, value) {
    document.querySelectorAll('[data-pad-control="' + index + '"]').forEach((node) => {
      node.hidden = value === "Unavailable";
      node.classList.toggle("is-active", active);
      const output = node.querySelector("output");
      if (output) output.textContent = value;
    });
  }
  function showStick(name, x, y, deadzone) {
    const root = document.querySelector("#stick-" + name);
    const max = 1;
    const dot = root.querySelector(".stick-dot");
    const px = Math.max(-1, Math.min(1, x));
    const py = Math.max(-1, Math.min(1, y));
    dot.style.transform = "translate(calc(-50% + " + (px * 46) + "px), calc(-50% + " + (py * 46) + "px))";
    root.style.setProperty("--deadzone-size", (deadzone * 0.79) + "%");
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      dot.style.transform = "translate(-50%, -50%)";
      document.querySelector("#stick-" + name + "-x").textContent = "Unavailable";
      document.querySelector("#stick-" + name + "-y").textContent = "Unavailable";
      document.querySelector("#stick-" + name + "-offset").textContent = "Unavailable";
      return;
    }
    document.querySelector("#stick-" + name + "-x").textContent = x.toFixed(3);
    document.querySelector("#stick-" + name + "-y").textContent = y.toFixed(3);
    document.querySelector("#stick-" + name + "-offset").textContent = (100 * Math.hypot(x / max, y / max)).toFixed(1) + "%";
  }
  function renderPad(pad, timestamp) {
    const deadzone = Number(document.querySelector("#deadzone").value);
    document.querySelector("#deadzone-value").textContent = deadzone + "%";
    if (!pad) {
      lastMapping = null;
      if (selectedIndex !== null) stop("Selected controller is no longer available. Reconnect it and start detection again.");
      else say("No controller detected. Connect one to the computer, then press a controller button.");
      return false;
    }
    document.querySelector("#selected-gamepad").textContent = "Slot " + pad.index + " · " + (pad.mapping === "standard" ? "standard mapping" : "generic mapping");
    const standardMapping = pad.mapping === "standard";
    document.querySelector("#standard-controller-view").hidden = !standardMapping;
    document.querySelector("#standard-trigger-readings").hidden = !standardMapping;
    document.querySelector("#generic-panel").hidden = standardMapping;
    const touchSection = document.querySelector("#gamepad-touch-section");
    touchSection.hidden = selectedProfile !== "hybrid";
    if (selectedProfile === "hybrid") {
      const touches = pad.touches;
      document.querySelector("#gamepad-touch-readout").textContent = Array.isArray(touches)
        ? "The browser currently reports " + touches.length + " active touch contact" + (touches.length === 1 ? "." : "s.")
        : "Not exposed by this browser or controller. This check does not infer touchpad or gyro activity.";
    }
    const currentMapping = standardMapping ? "standard" : "generic";
    if (lastMapping !== currentMapping) {
      lastMapping = currentMapping;
      say(standardMapping ? "Standard mapping detected. Press controls to see their reported state." : "This controller reports a nonstandard mapping. Values below are shown by index without guessing button names.");
    }
    if (standardMapping) {
      const mapping = [
        [0, "A"], [1, "B"], [2, "X"], [3, "Y"], [4, "LB"], [5, "RB"],
        [8, "View"], [9, "Menu"], [10, "L3"], [11, "R3"], [12, "D-pad up"],
        [13, "D-pad down"], [14, "D-pad left"], [15, "D-pad right"],
      ];
      mapping.forEach(([index]) => {
        const button = pad.buttons[index];
        setControl(index, Boolean(button && button.pressed), button ? (button.value * 100).toFixed(0) + "%" : "Unavailable");
      });
      [6, 7].forEach((index) => {
        const button = pad.buttons[index];
        const value = button ? button.value : 0;
        setControl(index, Boolean(button && (button.pressed || value > 0.01)), button ? (value * 100).toFixed(0) + "%" : "Unavailable");
      });
      showStick("left", pad.axes[0], pad.axes[1], deadzone);
      showStick("right", pad.axes[2], pad.axes[3], deadzone);
      document.querySelector("#trigger-left").textContent = pad.buttons[6] ? (pad.buttons[6].value * 100).toFixed(0) + "%" : "—";
      document.querySelector("#trigger-right").textContent = pad.buttons[7] ? (pad.buttons[7].value * 100).toFixed(0) + "%" : "—";
      document.querySelector("#trigger-left").closest("article").hidden = !pad.buttons[6];
      document.querySelector("#trigger-right").closest("article").hidden = !pad.buttons[7];
    } else {
      const generic = document.querySelector("#generic-readings");
      const values = [];
      pad.buttons.forEach((button, index) => {
        values.push("Button " + index + ": " + (button.pressed ? "pressed · " : "released · ") + (button.value * 100).toFixed(0) + "%");
      });
      pad.axes.forEach((axis, index) => {
        values.push("Axis " + index + ": " + axis.toFixed(3));
      });
      while (generic.childElementCount > values.length) generic.lastElementChild.remove();
      values.forEach((value, index) => {
        let row = generic.children[index];
        if (!row) {
          row = document.createElement("div");
          row.className = "generic-row";
          generic.append(row);
        }
        if (row.textContent !== value) row.textContent = value;
      });
    }

    if (restRun) {
      const left = Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) * 100;
      const right = Math.hypot(pad.axes[2] || 0, pad.axes[3] || 0) * 100;
      // Keep the full two seconds even on a high-refresh display.
      if (restRun.left.length < 3000) {
        restRun.left.push(left);
        restRun.right.push(right);
      }
      if (timestamp - restRun.startedAt >= 2000) {
        const describe = (values) => {
          const sorted = values.slice().sort((a, b) => a - b);
          const middle = Math.floor(sorted.length / 2);
          const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
          return "median " + median.toFixed(1) + "% · max " + Math.max(...values).toFixed(1) + "%";
        };
        document.querySelector("#rest-left").textContent = describe(restRun.left);
        document.querySelector("#rest-right").textContent = describe(restRun.right);
        restRun = null;
        document.querySelector("#rest-start").disabled = false;
        say("Resting position sample complete. Raw stick readings remain visible above.");
      }
    }
    return true;
  }
  function poll(timestamp) {
    if (!scanning || document.hidden) return;
    const pads = games();
    if (selectedIndex !== null && !pads[selectedIndex]?.connected) {
      stop("Controller disconnected. Reconnect it and start detection again.");
      return;
    }
    updateChoices(pads);
    const pad = Number.isInteger(selectedIndex) ? pads[selectedIndex] : pads.find((entry) => entry && entry.connected) || null;
    if (pad && selectedIndex === null) {
      selectedIndex = pad.index;
      select.value = String(pad.index);
    }
    if (!renderPad(pad, timestamp)) {
      if (scanning) rafId = requestAnimationFrame(poll);
      return;
    }
    document.querySelector("#rumble-start").disabled = Boolean(vibrating) || !pad.vibrationActuator?.playEffect;
    document.querySelector("#rest-start").disabled = pad.mapping !== "standard" || pad.axes.length < 4 || Boolean(restRun);
    rafId = requestAnimationFrame(poll);
  }

  document.querySelector("#controller-start").addEventListener("click", () => {
    if (typeof navigator.getGamepads !== "function") {
      say("This browser does not expose the Gamepad API. Try a current desktop browser, or read the connection steps below.");
      return;
    }
    scanning = true;
    selectedIndex = null;
    document.querySelector("#controller-start").disabled = true;
    document.querySelector("#controller-stop").disabled = false;
    say("Detection active. Press a button on the connected controller to wake it for this page.");
    poll(performance.now());
  });
  document.querySelector("#controller-stop").addEventListener("click", () => stop());
  select.addEventListener("change", () => {
    if (!scanning) return;
    stopRumble();
    lastMapping = null;
    selectedIndex = select.value === "" ? null : Number(select.value);
    restRun = null;
    clearReadings();
    say("Controller selection changed. Stale readings cleared; live values will refresh on the next frame.");
  });
  document.querySelector("#rest-start").addEventListener("click", () => {
    if (!scanning || !Number.isInteger(selectedIndex)) return;
    restRun = { startedAt: performance.now(), left: [], right: [] };
    document.querySelector("#rest-left").textContent = "Sampling… release the stick";
    document.querySelector("#rest-right").textContent = "Sampling… release the stick";
    document.querySelector("#rest-start").disabled = true;
    say("Resting position sampling for two seconds. Release both sticks now.");
  });
  document.querySelector("#deadzone").addEventListener("input", () => {
    document.querySelector("#deadzone-value").textContent = document.querySelector("#deadzone").value + "%";
  });
  function stopRumble() {
    const actuator = vibrating;
    vibrating = null;
    document.querySelector("#rumble-stop").disabled = true;
    if (actuator?.reset) Promise.resolve().then(() => actuator.reset()).catch(() => {});
  }
  document.querySelector("#rumble-start").addEventListener("click", async () => {
    const actuator = games()[selectedIndex]?.vibrationActuator;
    if (!scanning || !actuator?.playEffect || vibrating) return;
    vibrating = actuator;
    document.querySelector("#rumble-stop").disabled = false;
    say("Requesting a brief vibration.");
    try {
      await actuator.playEffect("dual-rumble", { duration: 350, strongMagnitude: 0.2, weakMagnitude: 0.2 });
      if (vibrating === actuator) say("Rumble request finished. Check whether you felt it.");
    } catch {
      if (vibrating === actuator) say("Rumble was declined. The button and stick checks remain available.");
    } finally {
      if (vibrating === actuator) {
        vibrating = null;
        document.querySelector("#rumble-stop").disabled = true;
      }
    }
  });
  document.querySelector("#rumble-stop").addEventListener("click", () => {
    stopRumble();
    say("Rumble stop requested.");
  });

  window.addEventListener("gamepadconnected", () => {
    if (scanning) say("A controller connection was reported. Press a button if it does not appear yet.");
  });
  window.addEventListener("gamepaddisconnected", (event) => {
    if (scanning && (selectedIndex === null || event.gamepad.index === selectedIndex)) stop("Controller disconnected. Readings cleared; reconnect it and start detection again.");
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && scanning) stop("Detection stopped and readings cleared because this tab was hidden."); });
  window.addEventListener("blur", () => { if (scanning) stop("Detection stopped and readings cleared because this window lost focus."); });
  document.querySelector("#controller-stop").disabled = true;
  document.querySelector("#rest-start").disabled = true;
  document.querySelector("#rumble-stop").disabled = true;
  applyProfile(selectedProfile);
}
