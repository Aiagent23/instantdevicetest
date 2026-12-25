(() => {
  if (document.querySelector("#site-sidebar")) return;

  const groups = [
    ["Device labs", [
      ["Mouse", "/mouse/", "MS"], ["Keyboard", "/keyboard/", "KB"],
      ["Monitor", "/monitor/", "MN"], ["Controller", "/controller/", "GP"],
      ["Speakers", "/sound/", "SP"], ["Microphone", "/microphone/", "MI"],
      ["Webcam", "/webcam/", "WC"],
    ]],
    ["Mouse tools", [
      ["Double-click", "/mouse/double-click/", "DC"],
      ["Scroll direction", "/mouse/scroll/", "SC"], ["Movement rate", "/mouse/movement-rate/", "MR"],
      ["Click speed", "/mouse/cps/", "CP"],
    ]],
    ["Mobile tools", [
      ["Touch & multi-touch", "/mobile/touch/", "TT"],
      ["Orientation & screen", "/mobile/orientation/", "OR"],
      ["Vibration", "/mobile/vibration/", "VB"],
    ]],
    ["More tools", [
      ["Online Dictaphone", "/dictaphone/", "D"],
      ["Online Mirror", "/mirror/", "MR"],
    ]],
    ["Site information", [
      ["About", "/about/", "A"], ["Contact", "/contact/", "C"],
      ["Privacy", "/privacy/", "P"], ["Terms", "/terms/", "T"],
    ]],
  ];

  const sidebar = document.createElement("aside");
  sidebar.id = "site-sidebar";
  sidebar.className = "site-sidebar";
  sidebar.setAttribute("aria-label", "Instant Device Test navigation");
  const top = document.createElement("div");
  top.className = "sidebar-top";
  const heading = document.createElement("a");
  heading.className = "sidebar-brand";
  heading.href = "/";
  heading.innerHTML = '<span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span><span class="sidebar-brand-label">Instant Device <strong>Test</strong></span>';
  const close = document.createElement("button");
  close.className = "sidebar-close";
  close.type = "button";
  close.setAttribute("aria-label", "Close navigation");
  close.textContent = "×";
  top.append(heading, close);

  const navigation = document.createElement("nav");
  navigation.className = "sidebar-nav";
  navigation.setAttribute("aria-label", "Tools and information");
  const currentPath = location.pathname.replace(/index\.html$/, "").replace(/\/?$/, "/");
  for (const [groupName, links] of groups) {
    const section = document.createElement("section");
    section.className = "sidebar-group";
    const groupHeading = document.createElement("h2");
    groupHeading.textContent = groupName;
    section.append(groupHeading);
    for (const [label, href, icon] of links) {
      const link = document.createElement("a");
      link.className = "sidebar-link";
      link.href = href;
      link.title = label;
      if (currentPath === href) link.setAttribute("aria-current", "page");
      const glyph = document.createElement("span");
      glyph.className = "sidebar-glyph";
      glyph.setAttribute("aria-hidden", "true");
      glyph.dataset.glyph = icon;
      const text = document.createElement("span");
      text.className = "sidebar-link-label";
      text.textContent = label;
      link.append(glyph, text);
      section.append(link);
    }
    navigation.append(section);
  }
  sidebar.append(top, navigation);

  const backdrop = document.createElement("button");
  backdrop.className = "sidebar-backdrop";
  backdrop.type = "button";
  backdrop.tabIndex = -1;
  backdrop.setAttribute("aria-hidden", "true");
  backdrop.addEventListener("mousedown", (event) => event.preventDefault());
  backdrop.hidden = true;

  const header = document.querySelector(".header-inner");
  const brand = header?.querySelector(":scope > .brand");
  if (header && brand) {
    const brandGroup = document.createElement("div");
    brandGroup.className = "header-brand-group";
    const trigger = document.createElement("button");
    trigger.id = "sidebar-trigger";
    trigger.className = "sidebar-trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-controls", sidebar.id);
    trigger.setAttribute("aria-expanded", "true");
    trigger.innerHTML = '<span aria-hidden="true">☰</span><span class="visually-hidden">Toggle navigation</span>';
    brandGroup.append(trigger, brand);
    header.insertBefore(brandGroup, header.firstChild);
  }

  const skipLink = document.querySelector(".skip-link");
  document.body.insertBefore(backdrop, skipLink?.nextSibling || document.body.firstChild);
  document.body.insertBefore(sidebar, backdrop);
  document.body.classList.add("has-sidebar");
  const trigger = document.querySelector("#sidebar-trigger");
  const background = document.querySelectorAll(".skip-link, .site-header, main, .site-footer");
  const mobileQuery = window.matchMedia("(max-width: 1050px)");
  const storageKey = "hardware-lab-sidebar-collapsed";
  let collapsed = false;
  try { collapsed = localStorage.getItem(storageKey) === "true"; } catch {}

  function setDesktopCollapsed(value) {
    collapsed = value;
    document.body.classList.toggle("sidebar-collapsed", value);
    trigger?.setAttribute("aria-expanded", String(!value));
    trigger?.setAttribute("aria-label", value ? "Expand navigation" : "Collapse navigation");
    trigger?.setAttribute("title", value ? "Expand navigation" : "Collapse navigation");
    try { localStorage.setItem(storageKey, String(value)); } catch {}
  }

  function closeDrawer(restoreFocus = true) {
    document.body.classList.remove("sidebar-drawer-open");
    backdrop.hidden = true;
    sidebar.inert = true;
    sidebar.removeAttribute("role");
    sidebar.removeAttribute("aria-modal");
    background.forEach((element) => { element.inert = false; });
    trigger?.setAttribute("aria-expanded", "false");
    trigger?.setAttribute("aria-label", "Open navigation");
    trigger?.setAttribute("title", "Open navigation");
    if (restoreFocus) trigger?.focus();
  }

  function openDrawer() {
    document.body.classList.add("sidebar-drawer-open");
    backdrop.hidden = false;
    sidebar.inert = false;
    sidebar.setAttribute("role", "dialog");
    sidebar.setAttribute("aria-modal", "true");
    trigger?.setAttribute("aria-expanded", "true");
    trigger?.setAttribute("aria-label", "Close navigation");
    trigger?.setAttribute("title", "Close navigation");
    close.focus();
    background.forEach((element) => { element.inert = true; });
  }

  function updateLayout() {
    if (mobileQuery.matches) {
      document.body.classList.remove("sidebar-collapsed");
      closeDrawer(sidebar.contains(document.activeElement));
    } else {
      document.body.classList.remove("sidebar-drawer-open");
      backdrop.hidden = true;
      sidebar.inert = false;
      sidebar.removeAttribute("role");
      sidebar.removeAttribute("aria-modal");
      background.forEach((element) => { element.inert = false; });
      setDesktopCollapsed(collapsed);
    }
  }

  trigger?.addEventListener("click", () => {
    if (mobileQuery.matches) {
      if (document.body.classList.contains("sidebar-drawer-open")) closeDrawer();
      else openDrawer();
    } else setDesktopCollapsed(!collapsed);
  });
  close.addEventListener("click", () => closeDrawer());
  backdrop.addEventListener("click", () => closeDrawer());
  sidebar.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
    if (mobileQuery.matches) closeDrawer();
  }));
  document.addEventListener("keydown", (event) => {
    if (!document.body.classList.contains("sidebar-drawer-open")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key === "Tab") {
      const focusable = [...sidebar.querySelectorAll("a[href], button:not([disabled])")];
      const focused = document.activeElement;
      if (event.shiftKey && (focused === focusable[0] || !sidebar.contains(focused))) {
        event.preventDefault();
        focusable[focusable.length - 1]?.focus();
      } else if (!event.shiftKey && (focused === focusable.at(-1) || !sidebar.contains(focused))) {
        event.preventDefault();
        focusable[0]?.focus();
      }
    }
  });
  if (mobileQuery.addEventListener) mobileQuery.addEventListener("change", updateLayout);
  else mobileQuery.addListener(updateLayout);
  updateLayout();
})();
