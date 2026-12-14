(() => {
  const modes = ["system", "light", "dark"];
  let choice = "system";
  try {
    const stored = localStorage.getItem("atlas.theme.v1");
    if (modes.includes(stored)) choice = stored;
  } catch {}
  document.documentElement.dataset.theme = choice;
  document.addEventListener("DOMContentLoaded", () => {
    const language = document.querySelector("#atlas-locale");
    if (language) {
      const summary = language.querySelector("summary");
      document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || !language.open) return;
        language.open = false;
        if (language.contains(document.activeElement)) summary.focus();
      });
      document.addEventListener("click", (event) => {
        if (language.open && !language.contains(event.target)) language.open = false;
      });
    }
    const picker = document.querySelector("#atlas-theme");
    if (!picker) return;
    picker.value = choice;
    picker.addEventListener("change", () => {
      if (!modes.includes(picker.value)) return;
      document.documentElement.dataset.theme = picker.value;
      try { localStorage.setItem("atlas.theme.v1", picker.value); } catch {}
    });
  });
})();
