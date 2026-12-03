// Read the preference before the stylesheet paints the page.
(() => {
  const key = "hardware-lab-theme";
  let theme = "light";
  try {
    if (localStorage.getItem(key) === "dark") theme = "dark";
  } catch { /* Storage can be disabled by the browser. */ }

  function apply(value) {
    theme = value;
    document.documentElement.dataset.theme = value;
    const dark = value === "dark";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#111820" : "#ffffff";
    const button = document.querySelector(".theme-toggle");
    if (button) {
      button.hidden = false;
      button.setAttribute("aria-pressed", String(dark));
      button.title = dark ? "Switch to light mode" : "Switch to dark mode";
      button.firstElementChild.textContent = dark ? "☀" : "☾";
    }
  }

  apply(theme);
  document.addEventListener("DOMContentLoaded", () => {
    apply(theme);
    const button = document.querySelector(".theme-toggle");
    button?.addEventListener("click", () => {
      apply(theme === "dark" ? "light" : "dark");
      try { localStorage.setItem(key, theme); } catch { /* Page-only preference. */ }
    });
  });
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) apply(event.newValue === "dark" ? "dark" : "light");
  });
})();
