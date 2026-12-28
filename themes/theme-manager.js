/* Theme preference is isolated from orders, menu, staff and accounting data. */
(function () {
  const allowed = new Set(["light", "dark", "tent"]);
  function apply(name) {
    const theme = allowed.has(name) ? name : "light";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("cc_visual_theme", theme); } catch (_) {}
    return theme;
  }
  window.getCurrentTheme = function () {
    try {
      const saved = localStorage.getItem("cc_visual_theme");
      return allowed.has(saved) ? saved : "light";
    } catch (_) { return "light"; }
  };
  window.setTheme = apply;
  apply(window.getCurrentTheme());
})(); 
