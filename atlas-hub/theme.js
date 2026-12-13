(() => {
  const modes = ["system", "light", "dark"];
  let choice = "system";
  try {
    const stored = localStorage.getItem("atlas.theme.v1");
    if (modes.includes(stored)) choice = stored;
  } catch {}
  document.documentElement.dataset.theme = choice;
  document.addEventListener("DOMContentLoaded", () => {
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
