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

const params = new URLSearchParams(window.location.search);
const flowId = params.get("flow");
const flow = Object.hasOwn(flows, flowId) ? flows[flowId] : null;
if (flow) {
  const currentPath = window.location.pathname.endsWith("/") ? window.location.pathname : window.location.pathname + "/";
  const currentIndex = flow.steps.findIndex((step) => step.path === currentPath);
  if (currentIndex >= 0) {
    const banner = document.createElement("section");
    banner.className = "guide-banner";
    banner.setAttribute("aria-label", flow.title + " guided sequence");
    const copy = document.createElement("div");
    copy.className = "guide-banner-copy";
    const eyebrow = document.createElement("p");
    eyebrow.className = "eyebrow";
    eyebrow.textContent = "GUIDED CHECK · " + flow.title.toUpperCase();
    const title = document.createElement("strong");
    title.textContent = "Step " + (currentIndex + 1) + " of " + flow.steps.length + " · " + flow.steps[currentIndex].name;
    const note = document.createElement("span");
    note.textContent = currentIndex === flow.steps.length - 1 ? "You can finish this check or leave the guide." : "Next stays available if a device is missing.";
    copy.append(eyebrow, title, note);

    const actions = document.createElement("div");
    actions.className = "guide-banner-actions";
    if (currentIndex > 0) {
      const back = document.createElement("a");
      back.className = "button button-secondary button-small";
      back.href = flow.steps[currentIndex - 1].path + "?flow=" + encodeURIComponent(flowId);
      back.textContent = "Back";
      actions.append(back);
    }
    const next = document.createElement("a");
    next.className = "button button-dark button-small";
    if (currentIndex < flow.steps.length - 1) {
      next.href = flow.steps[currentIndex + 1].path + "?flow=" + encodeURIComponent(flowId);
      next.textContent = "Next: " + flow.steps[currentIndex + 1].name;
    } else {
      next.href = "/";
      next.textContent = "Finish guide";
    }
    const leave = document.createElement("a");
    leave.className = "guide-leave";
    leave.href = flow.steps[currentIndex].path;
    leave.textContent = "Leave guide";
    actions.append(next, leave);
    banner.append(copy, actions);

    const main = document.querySelector("#main-content");
    const breadcrumb = main && main.querySelector(".breadcrumbs");
    if (breadcrumb) breadcrumb.insertAdjacentElement("afterend", banner);
    else if (main) main.insertAdjacentElement("afterbegin", banner);
  }
}
