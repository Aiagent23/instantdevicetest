const flows = {
  desk: {
    title: "Check my desk setup",
    steps: [
      {
        path: "/mouse/", name: "Mouse",
        check: "Hold the primary button and draw a slow circle inside the pad. Does the button stay lit until you release it?",
        retry: "Repeat the drag with another mouse on the same surface. Compare the press count and the held highlight.",
      },
      {
        path: "/keyboard/", name: "Keyboard",
        check: "Start the keyboard check. Hold A and S together, then release A. Look for two held keys, then just S.",
        retry: "Try each key separately, then reverse the order of the pair. Record which combination loses a key.",
      },
      {
        path: "/monitor/", name: "Monitor",
        check: "Step through white, black and middle gray. Look for a mark that stays in the same spot on each background.",
        retry: "View a screenshot on another display. Note whether the mark appears there or stays on the original panel.",
      },
    ],
  },
  call: {
    title: "Get ready for a call",
    steps: [
      {
        path: "/sound/", name: "Speakers",
        check: "At low volume, play Left and Right in turn. Check which side you hear, then play Both.",
        retry: "Check the selected output, balance and mono setting. Compare headphones with the built-in speakers.",
      },
      {
        path: "/microphone/", name: "Microphone",
        check: "Start the microphone, choose your call input and count to five. Check that the level falls when you pause, then press Stop.",
        retry: "Compare the system input meter with the browser meter using the same microphone and phrase.",
      },
      {
        path: "/webcam/", name: "Webcam",
        check: "Start the camera, check the background and move your hand to check motion. Stop the camera before joining your call.",
        retry: "Check the camera cover and site permission. Try the same camera in the meeting app after closing the preview.",
      },
    ],
  },
};

const statuses = ["Passed", "Issue noted", "Skipped"];
const params = new URLSearchParams(window.location.search);
const flowId = params.get("flow");
const flow = Object.hasOwn(flows, flowId) ? flows[flowId] : null;

function readFlowState(id) {
  const fresh = { version: 1, steps: {} };
  try {
    const stored = window.sessionStorage.getItem("hl_flow_state_" + id);
    if (!stored) return { state: fresh, available: true };
    const parsed = JSON.parse(stored);
    if (!parsed || parsed.version !== 1 || !parsed.steps || typeof parsed.steps !== "object") {
      return { state: fresh, available: true };
    }
    const steps = {};
    for (const step of flows[id].steps) {
      if (statuses.includes(parsed.steps[step.path])) steps[step.path] = parsed.steps[step.path];
    }
    return { state: { version: 1, steps }, available: true };
  } catch {
    return { state: fresh, available: false };
  }
}

function writeFlowState(id, state) {
  try {
    window.sessionStorage.setItem("hl_flow_state_" + id, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function setStatusButtons(container, currentStatus) {
  for (const button of container.querySelectorAll("[data-flow-status]")) {
    button.setAttribute("aria-pressed", String(button.dataset.flowStatus === currentStatus));
  }
}

function setFeedback(region, message) {
  region.textContent = "";
  window.requestAnimationFrame(() => { region.textContent = message; });
}

function makeReport(selectedFlow, state) {
  const timestamp = new Date().toISOString();
  const viewport = window.innerWidth + " x " + window.innerHeight;
  const userAgent = String(navigator.userAgent || "Unavailable").replace(/[\u0000-\u001f\u007f]/g, " ");
  const lines = [
    "Instant Device Test — Guided Setup Summary",
    "Flow: " + selectedFlow.title,
    "Captured: " + timestamp,
    "Viewport: " + viewport,
    "User agent: " + userAgent,
    "",
    "Steps:",
  ];
  for (const step of selectedFlow.steps) {
    lines.push("- " + step.name + " (" + step.path + "): " + (state.steps[step.path] || "Not recorded"));
    if (state.steps[step.path] === "Issue noted") lines.push("  " + step.retry);
  }
  lines.push("", "This report was created in your browser. Instant Device Test does not upload it.");
  return lines.join("\n");
}

async function copyReport(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Clipboard permission may be unavailable; try the older document API below.
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.setAttribute("aria-hidden", "true");
  textarea.style.position = "fixed";
  textarea.style.inset = "0 auto auto -9999px";
  document.body.append(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = typeof document.execCommand === "function" && document.execCommand("copy");
  } catch {
    copied = false;
  }
  textarea.remove();
  return Boolean(copied);
}

if (flow && document.querySelector("#main-content")) {
  const currentPath = window.location.pathname.endsWith("/") ? window.location.pathname : window.location.pathname + "/";
  const currentIndex = flow.steps.findIndex((step) => step.path === currentPath);
  if (currentIndex >= 0) {
    const storage = readFlowState(flowId);
    const state = storage.state;
    const currentStep = flow.steps[currentIndex];
    const banner = makeElement("section", "guide-banner");
    banner.setAttribute("aria-label", flow.title + " guided sequence");

    const mainGroup = makeElement("div", "guide-banner-main");
    const copy = makeElement("div", "guide-banner-copy");
    const eyebrow = makeElement("p", "eyebrow", "GUIDED CHECK · " + flow.title.toUpperCase());
    const title = makeElement("strong", "", "Step " + (currentIndex + 1) + " of " + flow.steps.length + " · " + currentStep.name);
    const note = makeElement("span", "", currentStep.check);
    copy.append(eyebrow, title, note);

    const statusFieldset = makeElement("fieldset", "guide-step-status");
    const statusLegend = makeElement("legend", "", "Mark this step");
    const statusChoices = makeElement("div", "guide-status-choices");
    statusChoices.setAttribute("role", "group");
    statusChoices.setAttribute("aria-label", "Status for current step");
    const savedStatus = state.steps[currentStep.path] || "";
    for (const label of statuses) {
      const button = makeElement("button", "button button-secondary button-small guide-status-button", label);
      button.type = "button";
      button.dataset.flowStatus = label;
      button.setAttribute("aria-pressed", String(label === savedStatus));
      statusChoices.append(button);
    }
    statusFieldset.append(statusLegend, statusChoices);
    mainGroup.append(copy, statusFieldset);

    const actions = makeElement("div", "guide-banner-actions");
    if (currentIndex > 0) {
      const back = makeElement("a", "button button-secondary button-small", "Back");
      back.href = flow.steps[currentIndex - 1].path + "?flow=" + encodeURIComponent(flowId);
      actions.append(back);
    }

    const summaryToggle = makeElement("button", "button button-secondary button-small", "Summary & export");
    summaryToggle.type = "button";
    summaryToggle.setAttribute("aria-expanded", String(currentIndex === flow.steps.length - 1));
    summaryToggle.setAttribute("aria-controls", "guide-summary");
    const next = makeElement("a", "button button-dark button-small");
    if (currentIndex < flow.steps.length - 1) {
      next.href = flow.steps[currentIndex + 1].path + "?flow=" + encodeURIComponent(flowId);
      next.textContent = "Next: " + flow.steps[currentIndex + 1].name;
    } else {
      next.href = "/";
      next.textContent = "Finish guide";
    }
    const reset = makeElement("button", "button button-secondary button-small", "Reset flow");
    reset.type = "button";
    const leave = makeElement("a", "guide-leave", "Leave guide");
    leave.href = currentStep.path;
    actions.append(summaryToggle, reset, next, leave);

    const storageNote = makeElement("p", "guide-storage-note");
    storageNote.hidden = storage.available;
    storageNote.textContent = "Session storage is unavailable. This page still works, but step statuses may not carry to another page.";

    const summary = makeElement("section", "guide-summary");
    summary.id = "guide-summary";
    summary.hidden = currentIndex !== flow.steps.length - 1;
    summary.setAttribute("aria-labelledby", "guide-summary-title");
    const summaryHeading = makeElement("h2", "", "Summary & export");
    summaryHeading.id = "guide-summary-title";
    summaryHeading.tabIndex = -1;
    const summaryNote = makeElement("p", "guide-summary-note", "Your choices stay in this tab. Copying or downloading adds the time, window size and browser user agent. The report leaves out readings, notes and recordings.");
    const stepList = makeElement("ol", "guide-summary-steps");
    for (const step of flow.steps) {
      const item = makeElement("li", "guide-summary-step");
      const stepName = makeElement("strong", "", step.name);
      const route = makeElement("a", "", "Revisit " + step.name.toLowerCase());
      route.href = step.path + "?flow=" + flowId;
      const stepStatus = makeElement("span", "guide-summary-status", state.steps[step.path] || "Not recorded");
      stepStatus.dataset.summaryStatus = step.path;
      item.append(stepName, route, stepStatus);
      const followUp = makeElement("p", "guide-follow-up", step.retry);
      followUp.hidden = true;
      item.append(followUp);
      stepList.append(item);
    }
    const summaryActions = makeElement("div", "guide-summary-actions");
    const copyButton = makeElement("button", "button button-dark button-small", "Copy summary");
    copyButton.type = "button";
    copyButton.dataset.copySummary = "";
    const downloadButton = makeElement("button", "button button-secondary button-small", "Download report (.txt)");
    downloadButton.type = "button";
    downloadButton.dataset.downloadSummary = "";
    summaryActions.append(copyButton, downloadButton);
    const feedback = makeElement("p", "guide-summary-feedback");
    feedback.setAttribute("aria-live", "polite");
    feedback.setAttribute("aria-atomic", "true");
    summary.append(summaryHeading, summaryNote, stepList, summaryActions, feedback);

    banner.append(mainGroup, storageNote, actions);
    const main = document.querySelector("#main-content");
    const breadcrumb = main.querySelector(".breadcrumbs");
    if (breadcrumb) breadcrumb.insertAdjacentElement("afterend", banner);
    else main.insertAdjacentElement("afterbegin", banner);
    banner.insertAdjacentElement("afterend", summary);

    function refreshSummary() {
      for (const step of flow.steps) {
        const target = summary.querySelector('[data-summary-status="' + step.path + '"]');
        target.textContent = state.steps[step.path] || "Not recorded";
        target.parentElement.querySelector(".guide-follow-up").hidden = state.steps[step.path] !== "Issue noted";
      }
      setStatusButtons(statusChoices, state.steps[currentStep.path] || "");
    }

    function persistState() {
      const saved = writeFlowState(flowId, state);
      if (!saved) storageNote.hidden = false;
      return saved;
    }

    statusChoices.addEventListener("click", (event) => {
      const button = event.target.closest("[data-flow-status]");
      if (!button) return;
      state.steps[currentStep.path] = button.dataset.flowStatus;
      const saved = persistState();
      refreshSummary();
      setFeedback(feedback, saved ? currentStep.name + " marked " + button.dataset.flowStatus + "." : currentStep.name + " marked " + button.dataset.flowStatus + " for this page; storage is unavailable, so it may not carry to another page.");
    });

    reset.addEventListener("click", () => {
      state.steps = {};
      try {
        window.sessionStorage.removeItem("hl_flow_state_" + flowId);
      } catch {
        storageNote.hidden = false;
      }
      refreshSummary();
      setFeedback(feedback, "Flow progress cleared.");
      note.textContent = currentStep.check;
    });

    summaryToggle.addEventListener("click", () => {
      const opening = summary.hidden;
      summary.hidden = !opening;
      summaryToggle.setAttribute("aria-expanded", String(opening));
      if (opening) summaryHeading.focus();
    });

    summary.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        summary.hidden = true;
        summaryToggle.setAttribute("aria-expanded", "false");
        summaryToggle.focus();
      }
    });

    copyButton.addEventListener("click", async () => {
      const copied = await copyReport(makeReport(flow, state));
      setFeedback(feedback, copied ? "Summary copied to the clipboard." : "Clipboard access is unavailable here. Try a secure browser context or copy the report from another browser.");
    });

    downloadButton.addEventListener("click", () => {
      let objectUrl = "";
      try {
        const blob = new Blob([makeReport(flow, state)], { type: "text/plain;charset=utf-8" });
        objectUrl = URL.createObjectURL(blob);
        const link = makeElement("a");
        link.href = objectUrl;
        link.download = "instant-device-test-" + flowId + "-report.txt";
        link.hidden = true;
        document.body.append(link);
        link.click();
        link.remove();
        setFeedback(feedback, "Report download started.");
      } catch {
        setFeedback(feedback, "The report could not be downloaded in this browser.");
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    });

    // A new flow has no persisted entry until a status is selected. Invalid or
    // blocked storage never prevents this page, its controls, or export from working.
    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      const latest = readFlowState(flowId);
      if (latest.available) state.steps = latest.state.steps;
      refreshSummary();
    });
    refreshSummary();
    if (currentIndex === flow.steps.length - 1) summaryToggle.setAttribute("aria-expanded", "true");
  }
}
