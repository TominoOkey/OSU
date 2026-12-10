(() => {
  const key = "study_theme_v1";
  const root = document.documentElement;

  function applyTheme(value, persist = false) {
    const dark = value === "dark";
    if (dark) root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");

    const button = document.getElementById("globalThemeToggle");
    if (button) {
      button.textContent = dark ? "☀️" : "🌙";
      button.setAttribute("aria-label", dark ? "Zapnout světlý režim" : "Zapnout tmavý režim");
      button.title = dark ? "Zapnout světlý režim" : "Zapnout tmavý režim";
    }

    if (persist) {
      try { localStorage.setItem(key, dark ? "dark" : "light"); } catch {}
    }
  }

  try { applyTheme(localStorage.getItem(key) || "light"); }
  catch { applyTheme("light"); }

  function connectThemeControl() {
    const button = document.getElementById("globalThemeToggle");
    if (button) button.addEventListener("click", () => {
      applyTheme(root.getAttribute("data-theme") === "dark" ? "light" : "dark", true);
    });
    window.addEventListener("storage", event => {
      if (event.key === key) applyTheme(event.newValue || "light");
    });

    const menuButton = document.getElementById("siteNavMenuToggle");
    const controls = menuButton && menuButton.closest(".site-nav-controls");
    if (menuButton && controls) {
      const setMenuOpen = open => {
        controls.dataset.navOpen = String(open);
        menuButton.setAttribute("aria-expanded", String(open));
        menuButton.setAttribute("aria-label", open ? "Zavřít navigaci" : "Otevřít navigaci");
        menuButton.textContent = open ? "×" : "☰";
      };
      menuButton.addEventListener("click", () => setMenuOpen(controls.dataset.navOpen !== "true"));
      controls.querySelectorAll(".site-nav-links a").forEach(link => link.addEventListener("click", () => setMenuOpen(false)));
      document.addEventListener("keydown", event => { if (event.key === "Escape") setMenuOpen(false); });
      window.addEventListener("resize", () => { if (window.innerWidth > 760) setMenuOpen(false); });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", connectThemeControl, { once: true });
  } else {
    connectThemeControl();
  }
})();
