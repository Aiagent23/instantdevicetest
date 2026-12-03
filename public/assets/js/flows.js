const flows = {
  desk: {
    title: "Check my desk setup",
    steps: [
      { path: "/mouse/", name: "Mouse" },
      { path: "/keyboard/", name: "Keyboard" },
      { path: "/monitor/", name: "Monitor" },
    ],
  },
  call: {
    title: "Get ready for a call",
    steps: [
      { path: "/sound/", name: "Speakers" },
      { path: "/microphone/", name: "Microphone" },
      { path: "/webcam/", name: "Webcam" },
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
    "Hardware Lab — Guided Setup Summary",
    "Flow: " + selectedFlow.title,
    "Captured: " + timestamp,
    "Viewport: " + viewport,
    "User agent: " + userAgent,
    "",
    "Steps:",
  ];
  for (const step of selectedFlow.steps) {
    lines.push("- " + step.name + " (" + step.path + "): " + (state.steps[step.path] || "Not recorded"));
  }
  lines.push("", "This report was created in your browser. Hardware Lab does not upload it.");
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
    const note = makeElement("span", "", currentIndex === flow.steps.length - 1 ? "You can finish this check or leave the guide." : "Mark this step, then continue when you are ready.");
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
    const summaryNote = makeElement("p", "guide-summary-note", "Review each step, then copy or download a plain-text report. The browser details below are added only when you export; they are not saved with your step statuses.");
    const stepList = makeElement("ol", "guide-summary-steps");
    for (const step of flow.steps) {
      const item = makeElement("li", "guide-summary-step");
      const stepName = makeElement("strong", "", step.name);
      const route = makeElement("code", "", step.path);
      const stepStatus = makeElement("span", "guide-summary-status", state.steps[step.path] || "Not recorded");
      stepStatus.dataset.summaryStatus = step.path;
      item.append(stepName, route, stepStatus);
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
      note.textContent = "Flow progress cleared. Choose a status when you are ready.";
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
        link.download = "hardware-lab-" + flowId + "-report.txt";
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
    refreshSummary();
    if (currentIndex === flow.steps.length - 1) summaryToggle.setAttribute("aria-expanded", "true");
  }
}
