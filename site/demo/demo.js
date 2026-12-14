(() => {
  "use strict";
  const l = document.documentElement.lang;
  const strings = JSON.parse(document.getElementById("customs-demo-copy").textContent);
  const api = window.CustomsWorkflow;
  const tariffs = window.CustomsDemoTariffs;
  const find = id => document.getElementById(id);
  const order = ["submit", "request_changes", "resubmit", "approve", "pay", "release"];
  const states = ["initial", "pending_review", "changes_requested", "awaiting_payment", "paid", "released"];
  const can = {
    initial: ["submit"], pending_review: ["request_changes", "approve"],
    changes_requested: ["resubmit"], awaiting_payment: ["pay"], paid: ["release"], released: [],
  };
  // Approve is the normal next step. Tab still reaches the optional
  // correction action within the same reviewer group.
  const groups = [[0, 2, 4], [3, 1], [5]];
  const money = new Intl.NumberFormat(l, { style: "currency", currency: "EGP" });
  const input = Object.freeze({
    product: strings.product, code: "481910", direction: "import",
    origin: "DE", port: "EGALY", quantity: 4, value: 18000, freight: 1200, insurance: 300,
  });
  let record = null;
  const steps = [];
  function render() {
    const current = record?.status || "initial";
    find("customs-status").textContent = strings.states[states.indexOf(current)];
    find("customs-quote").textContent = record?.assessment?.available ? money.format(record.assessment.total) : strings.unavailable;
    const breakdown = find("customs-breakdown");
    const assessment = record?.assessment;
    const showBreakdown = assessment?.kind === "demo" && assessment.available === true;
    breakdown.hidden = !showBreakdown;
    if (!showBreakdown) breakdown.open = false;
    for (const field of breakdown.querySelectorAll("[data-breakdown]")) {
      const value = showBreakdown ? record[field.dataset.breakdown] ?? assessment[field.dataset.breakdown] : null;
      field.textContent = Number.isFinite(value) ? money.format(value) : "";
    }
    find("customs-count").textContent = String(api.statistics(record ? [record] : []).cleared);
    find("customs-history").replaceChildren(...steps.map(action => {
      const line = document.createElement("li");
      line.textContent = strings.labels[order.indexOf(action)];
      return line;
    }));
    const buttons = document.querySelectorAll("[data-step]");
    for (const button of buttons) button.disabled = !can[current].includes(button.dataset.step);
  }
  groups.forEach((indexes, group) => {
    for (const i of indexes) {
      const action = order[i], button = document.createElement("button");
      button.type = "button"; button.textContent = strings.labels[i]; button.dataset.step = action;
      button.addEventListener("click", () => {
        if (!can[record?.status || "initial"].includes(action)) return;
        try {
          record = action === "submit" ? api.createDeclaration(input, tariffs)
            : api.transition(record, action, { note: strings.labels[i], input, tariffs });
          steps.push(action);
          render();
          const next = document.querySelector("[data-step]:enabled");
          if (next) next.focus(); else find("customs-reset").focus();
        } catch {
          find("customs-status").textContent = strings.error;
        }
      });
      find("customs-stage-" + group).append(button);
    }
  });
  find("customs-reset").addEventListener("click", () => {
    record = null; steps.length = 0; render();
    document.querySelector("[data-step=submit]").focus();
  });
  render();
})();
