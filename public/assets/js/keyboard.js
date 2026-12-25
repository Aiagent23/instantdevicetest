const pad = document.querySelector("#keyboard-pad");
if (pad) {
  const status = document.querySelector("#keyboard-status");
  const profileButtons = [...document.querySelectorAll("button[data-keyboard-profile]")];
  const profileCurrent = document.querySelector("#keyboard-profile-current");
  const profileNote = document.querySelector("#keyboard-profile-note");
  const numpad = pad.querySelector(".numpad-layout");
  const macOnlyKey = pad.querySelector(".mac-only-key");
  const windowsOnlyKey = pad.querySelector(".windows-only-key");
  const profileKeyLabels = [...pad.querySelectorAll(".profile-key-label")];
  const keyboardProfiles = {
    office: {
      label: "Full-size / Office",
      note: "Full-size reference with alphanumeric, function, arrow and number-pad keys. This profile changes the visual guide, not the browser events being measured.",
      hideNumpad: false,
    },
    gaming: {
      label: "Gaming / Mechanical",
      note: "Highlights common WASD and modifier keys. You can compare browser-delivered simultaneous key events; this cannot certify switch type, actuation, debounce, scan rate or hardware N-key rollover.",
      hideNumpad: false,
    },
    tkl: {
      label: "Tenkeyless (TKL)",
      note: "Shows a compact layout without a dedicated number pad while keeping the function and arrow groups. Key events are measured the same way as full-size boards.",
      hideNumpad: true,
    },
    compact: {
      label: "Compact 60%",
      note: "Hides the number pad and dims function and arrow keys to suggest Fn layers. Compact layouts vary; the browser still reports only key events that reach this page.",
      hideNumpad: true,
    },
    ergonomic: {
      label: "Ergonomic / Split",
      note: "Split, tented and ortholinear boards change key position and shape. This ANSI drawing is only a code reference; compare the reported physical key code for your board.",
      hideNumpad: false,
    },
    laptop: {
      label: "Laptop / Low-profile",
      note: "Laptop layouts may share keys or require Fn for media and function actions. Firmware and the operating system can handle those actions before a webpage receives an event.",
      hideNumpad: false,
    },
    mac: {
      label: "Mac layout",
      note: "Shows Command and Option modifier labels. macOS and browsers can reserve Command shortcuts before a webpage receives them; the test records only delivered key codes.",
      hideNumpad: false,
    },
  };
  const held = new Set();
  // Aggregate by physical key only. Keep the list sorted, without a typing timeline.
  const touched = new Map();
  const lastReleased = new Map();
  const chatterCounts = new Map();
  let armed = false;
  let maximumHeld = 0;
  let repeatObserved = false;

  function selectKeyboardProfile(profile) {
    const configuration = keyboardProfiles[profile];
    if (!configuration) return;

    document.body.dataset.activeKeyboardProfile = profile;
    profileButtons.forEach((button) => {
      const selected = button.dataset.keyboardProfile === profile;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("is-selected", selected);
    });
    profileCurrent.textContent = configuration.label;
    profileNote.textContent = configuration.note;
    numpad.hidden = configuration.hideNumpad;
    macOnlyKey.hidden = profile !== "mac";
    windowsOnlyKey.hidden = profile === "mac";
    profileKeyLabels.forEach((label) => {
      label.textContent = profile === "mac" ? label.dataset.labelMac : label.dataset.labelDefault;
    });
    renderMissingCodes();
  }

  function say(message) {
    status.textContent = message;
  }

  function clearHeld() {
    held.clear();
    document.querySelectorAll("[data-key-code].is-down").forEach((key) => key.classList.remove("is-down"));
    render();
  }

  function render() {
    document.querySelector("#held-count").textContent = String(held.size);
    document.querySelector("#max-held").textContent = String(maximumHeld);
    document.querySelector("#repeat-indicator").textContent = repeatObserved ? "Yes — browser repeated a held key" : "Not observed";
    const chord = document.querySelector("#current-chord");
    chord.textContent = held.size ? [...held].join(" + ") : "No keys held";
    const touchedList = document.querySelector("#touched-keys");
    touchedList.replaceChildren();
    if (!touched.size) {
      const item = document.createElement("li");
      item.textContent = "No keys recorded this run.";
      touchedList.append(item);
    } else {
      [...touched.keys()].sort().forEach((code) => {
        const item = document.createElement("li");
        const count = touched.get(code);
        item.textContent = code + " · " + count + (count === 1 ? " press" : " presses")
          + (chatterCounts.has(code) ? " · quick re-presses: " + chatterCounts.get(code) : "");
        touchedList.append(item);
      });
    }
    renderMissingCodes();
    document.querySelector("#chatter-count").textContent = String([...chatterCounts.values()].reduce((sum, count) => sum + count, 0));
  }

  function renderMissingCodes() {
    const missing = [...touched.keys()].filter((code) => {
      const keycap = document.querySelector('[data-key-code="' + CSS.escape(code) + '"]');
      return !keycap || Boolean(keycap.closest("[hidden]"));
    });
    document.querySelector("#missing-codes").textContent = missing.length ? missing.join(", ") : "None observed.";
  }

  function startRun() {
    document.querySelector("#last-key-value").textContent = "—";
    clearHeld();
    touched.clear();
    lastReleased.clear();
    chatterCounts.clear();
    maximumHeld = 0;
    repeatObserved = false;
    armed = true;
    document.querySelector("#keyboard-arm").disabled = true;
    document.querySelector("#keyboard-stop").disabled = false;
    pad.focus();
    say("Keyboard check is armed. Focus stays in the test area while you press keys.");
    render();
  }

  profileButtons.forEach((button) => {
    button.addEventListener("click", () => selectKeyboardProfile(button.dataset.keyboardProfile));
  });
  selectKeyboardProfile("office");

  function stopRun(reason) {
    armed = false;
    clearHeld();
    document.querySelector("#keyboard-arm").disabled = false;
    document.querySelector("#keyboard-stop").disabled = true;
    say(reason || "Keyboard check stopped. Key activity is no longer being observed.");
  }

  document.querySelector("#keyboard-arm").addEventListener("click", startRun);
  document.querySelector("#keyboard-stop").addEventListener("click", () => stopRun());
  document.querySelector("#keyboard-reset").addEventListener("click", () => {
    document.querySelector("#last-key-value").textContent = "—";
    stopRun("Run reset. No key history is stored after this page closes.");
    touched.clear();
    lastReleased.clear();
    chatterCounts.clear();
    maximumHeld = 0;
    repeatObserved = false;
    render();
  });
  pad.addEventListener("blur", () => {
    clearHeld();
    if (armed) say("Focus left the test area. Held styling cleared; click or tab back to the pad to continue.");
  });
  pad.addEventListener("focus", () => {
    if (armed) say("Test area focused. Press keys to observe browser events.");
  });

  document.addEventListener("keydown", (event) => {
    if (!armed || document.activeElement !== pad) return;
    if (event.key === "Escape") {
      stopRun("Escape stopped the check. Browser navigation keys remain available.");
      return;
    }
    if (event.key === "Tab") return;
    if (!event.metaKey && !event.ctrlKey && !event.altKey) event.preventDefault();
    if (event.repeat) {
      repeatObserved = true;
      render();
      return;
    }
    if (held.has(event.code)) return;
    const threshold = Number(document.querySelector("#chatter-threshold").value) || 50;
    const releasedAt = lastReleased.get(event.code);
    if (document.querySelector("#chatter-enabled").checked && Number.isFinite(releasedAt)) {
      const interval = event.timeStamp - releasedAt;
      if (interval > 0 && interval < threshold) chatterCounts.set(event.code, (chatterCounts.get(event.code) || 0) + 1);
    }
    held.add(event.code);
    touched.set(event.code, (touched.get(event.code) || 0) + 1);
    maximumHeld = Math.max(maximumHeld, held.size);
    const visualKey = document.querySelector('[data-key-code="' + CSS.escape(event.code) + '"]');
    if (visualKey && !visualKey.closest("[hidden]")) visualKey.classList.add("is-down");
    document.querySelector("#last-key-value").textContent = event.key === " " ? "Space" : event.key;
    render();
  });

  document.addEventListener("keyup", (event) => {
    if (!armed || document.activeElement !== pad) return;
    if (!held.has(event.code)) return;
    held.delete(event.code);
    lastReleased.set(event.code, event.timeStamp);
    const visualKey = document.querySelector('[data-key-code="' + CSS.escape(event.code) + '"]');
    if (visualKey) visualKey.classList.remove("is-down");
    render();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopRun("Check stopped because this tab was hidden. Start again when ready.");
  });
  window.addEventListener("blur", () => {
    if (armed) {
      clearHeld();
      say("Window focus changed. Held styling cleared. Return to the focused test area to continue.");
    }
  });
  render();
}
