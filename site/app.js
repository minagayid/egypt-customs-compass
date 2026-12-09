"use strict";

const workflow = window.CustomsWorkflow;
const tradeContext = window.CustomsTradeContext;
const screen = document.querySelector("#screen");
const notice = document.querySelector("#notice");
const storageKey = "egypt-customs-compass:declarations-v1";
const demoTariffs = window.CustomsDemoTariffs ?? [];

const statusLabels = {
  pending_review: "قيد الفحص",
  changes_requested: "مطلوب استيفاء",
  rejected: "غير مطابق",
  awaiting_payment: "بانتظار التسوية",
  paid: "سُوّي تجريبيًا",
  released: "تم الإفراج تجريبيًا"
};
const actionLabels = {
  submitted: "قُدّم التصريح",
  submit: "قُدّم التصريح",
  approve: "مطابق",
  request_changes: "طلب استيفاء",
  reject: "عدم مطابقة",
  resubmit: "إعادة الإرسال",
  pay: "تسوية تجريبية",
  release: "إفراج تجريبي"
};
const routeMeta = {
  trader: {
    eyebrow: "منصة مقترحة للتجارة عبر الحدود",
    title: ["الرحلة الجمركية", "من التصريح إلى الإفراج."],
    description: "جهّز بيانات شحنتك، اطّلع على تقدير الرسوم، وتابع نتيجة الفحص والتسوية في مكان واحد.",
    action: "ابدأ تصريحًا"
  },
  examiner: {
    eyebrow: "مساحة الفحص الجمركي",
    title: ["قائمة مهام الفحص", "وقرارات المطابقة."],
    description: "راجع تفاصيل التصريحات وسجّل نتيجة الفحص أو متطلبات الاستيفاء، ثم تابع جاهزية الإفراج.",
    action: "استعرض قائمة العمل"
  },
  ministry: {
    eyebrow: "مساحة الوزارة",
    title: ["المؤشرات التجارية", "وحركة التصاريح."],
    description: "استعرض اتجاهات الاستيراد والتصدير وتوزيع المعاملات حسب الفئة والمنفذ.",
    action: "افتح لوحة المؤشرات"
  }
};
const quantityFormat = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });
const directionLabels = { import: "استيراد", export: "تصدير" };
let route = "trader";
let selectedId = "";
let queueFilter = "today";
let declarations = [];
let imageUrl = "";
let scenario;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function formatNumber(value) {
  return quantityFormat.format(value);
}

function formatMoney(value) {
  return `${formatNumber(value)} ج.م.`;
}

function formatDate(value) {
  return value ? dateFormat.format(new Date(value)) : "—";
}

function clearNotice() {
  notice.hidden = true;
  notice.classList.remove("error");
}

function showNotice(message, error = false) {
  notice.textContent = message;
  notice.classList.toggle("error", error);
  notice.hidden = false;
  notice.scrollIntoView({ block: "nearest" });
}

function handleError(error) {
  console.error(error);
  return "تعذّر تنفيذ الخطوة. راجع الحقول المطلوبة وحالة التصريح ثم حاول مرة أخرى.";
}

function storeDeclarations(next) {
  localStorage.setItem(storageKey, JSON.stringify(next));
  declarations = next;
}

function readDeclarations() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved) && saved.every(row => row.id && statusLabels[row.status] && Array.isArray(row.events))) {
      return saved;
    }
  } catch (error) {
    console.info("Local demonstration state unavailable", error);
  }
  return null;
}

function statusTag(status) {
  return `<span class="status ${escapeHtml(status)}">${escapeHtml(statusLabels[status] || status)}</span>`;
}

function heading(title, description) {
  return `<div class="view-heading"><h2>${title}</h2><p>${description}</p></div>`;
}

function selectOptions(choices, selected = "") {
  return choices.map(([value, label]) => `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(label)}</option>`).join("");
}

function quoteHtml(assessment) {
  const total = assessment?.total;
  if (assessment?.available !== true || !Number.isFinite(total)) {
    const message = assessment?.reason === "export_review_required"
      ? "يحتاج طلب التصدير إلى مراجعة المستندات ومتطلبات الفئة."
      : "هذا البند يحتاج مراجعة يدوية قبل تقدير الرسوم.";
    return `<p class="info">${message} يمكنك إرسال التصريح للفحص.</p>`;
  }
  return `<dl class="result-list">
    <div><dt>القيمة الجمركية في المحاكاة</dt><dd>${formatMoney(assessment.customsValue)}</dd></div>
    <div><dt>الرسم الجمركي التجريبي (${formatNumber(assessment.dutyRate)}٪)</dt><dd>${formatMoney(assessment.duty)}</dd></div>
    <div><dt>ضريبة المحاكاة (${formatNumber(assessment.vatRate)}٪)</dt><dd>${formatMoney(assessment.vat)}</dd></div>
    <div><dt>الإجمالي التجريبي</dt><dd>${formatMoney(total)}</dd></div>
    </dl>`;
}

function declarationTable(rows) {
  if (!rows.length) return '<p class="empty">لا توجد تصريحات ضمن هذه القائمة.</p>';
  return `<div class="table-wrap declarations-table"><table role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">المرجع</th><th role="columnheader" scope="col">السلعة</th><th role="columnheader" scope="col">الحالة</th><th role="columnheader" scope="col">الإجراء</th></tr></thead><tbody role="rowgroup">
    ${rows.map(row => `<tr role="row"><td role="cell" data-number><bdi>${escapeHtml(row.id)}</bdi></td>
    <td role="cell">${escapeHtml(row.product)}<br><small>${directionLabels[row.direction] || ""} · ${escapeHtml(row.port || "منفذ غير محدد")}</small></td>
    <td role="cell">${statusTag(row.status)}</td>
    <td role="cell"><button class="button secondary small" type="button" data-declaration="${escapeHtml(row.id)}" aria-expanded="${row.id === selectedId}">التفاصيل</button></td></tr>`).join("")}
    </tbody></table></div>`;
}

function auditHistory(row) {
  return `<details class="audit-history"><summary>سجل الإجراءات</summary><ul>${row.events.map(event =>
    `<li>${escapeHtml(actionLabels[event.action] || event.action)} · ${formatDate(event.at)}${event.note ? ` · ${escapeHtml(event.note)}` : ""}</li>`
  ).join("")}</ul></details>`;
}

function declarationDetail(row) {
  if (!row) return "";
  const action = (id, label, style = "secondary") =>
    `<button class="button ${style} small" data-action="${id}" type="button">${label}</button>`;
  let controls = "";
  if (route === "examiner" && row.status === "pending_review") {
    controls = `<label class="field">ملاحظات الفحص<textarea id="review-note" maxlength="500" placeholder="سجّل المستند الناقص أو سبب عدم المطابقة"></textarea></label>
      ${row.assessment?.available ? "" : '<label class="field">مبلغ التسوية اليدوي التجريبي (ج.م.)<input id="manual-total" type="number" min="0" step="0.01" placeholder="يلزم للتصريح الذي يتعذّر تقديره تلقائيًا"></label>'}
      <div class="actions">${action("approve", "تسجيل المطابقة", "primary")}${action("request_changes", "طلب استيفاء")}${action("reject", "عدم مطابقة", "danger")}</div>`;
  }
  if (route === "examiner" && row.status === "paid") {
    controls = `<div class="actions">${action("release", "سجّل الإفراج التجريبي", "primary")}</div>`;
  }
  if (route === "trader" && row.status === "changes_requested") {
    controls = `<div class="form-layout">
      <label class="field">وصف السلعة بعد الاستيفاء<input id="supplement-product" value="${escapeHtml(row.product)}" maxlength="140"></label>
      <label class="field">المستند المستكمل (اسم افتراضي)<input id="supplement-document" value="${escapeHtml(row.documentName)}" maxlength="160"></label>
      <label class="field wide">ملاحظات الاستيفاء<textarea id="supplement-note" maxlength="500"></textarea></label>
      </div><div class="actions">${action("resubmit", "أعد الإرسال للفحص", "primary")}</div>`;
  }
  if (route === "trader" && row.status === "awaiting_payment") {
    const due = row.assessment?.total;
    controls = `<p>${Number.isFinite(due) ? `المبلغ المعتمد في العرض · ${formatMoney(due)}.` : ""} التسوية محاكاة وقد تُنتج إيصالًا تجريبيًا.</p>
      <div class="actions">${action("pay", "نفّذ التسوية التجريبية", "primary")}</div>`;
  }
  return `<section id="declaration-detail" class="declaration-detail" aria-label="تفاصيل التصريح" tabindex="-1">
    <h3>${escapeHtml(row.product)} · <bdi>${escapeHtml(row.id)}</bdi></h3>
    <p>${statusTag(row.status)} · ${directionLabels[row.direction]} · آخر تحديث ${formatDate(row.updatedAt)}</p>
    <p>بند <bdi>${escapeHtml(row.code)}</bdi> · المنشأ ${escapeHtml(row.origin)} · الكمية ${formatNumber(row.quantity)} · قيمة الفاتورة ${formatMoney(row.value)}</p>
    ${row.reference ? `<p>مرجع المنتج · <bdi>${escapeHtml(row.reference)}</bdi></p>` : ""}
    ${row.documentName ? `<p>المرفق · <bdi>${escapeHtml(row.documentName)}</bdi></p>` : ""}
    ${row.reviewNote ? `<p class="info">ملاحظة الفحص · ${escapeHtml(row.reviewNote)}</p>` : ""}
    ${row.payment ? `<p>إيصال تجريبي · <bdi>${escapeHtml(row.payment.reference)}</bdi> · ${formatMoney(row.payment.amount)}</p>` : ""}
    ${controls}${auditHistory(row)}
    </section>`;
}

function tariffResources() {
  return `<section class="panel list-panel">
    <h3>التعريفة والمصادر</h3>
    <p class="panel-description">استخدم البحث الرسمي للتحقق من البند والقواعد السارية في تاريخ المعاملة.</p>
    <div class="actions">
      <a href="https://nafeza.gov.eg/ar/tariff" target="_blank" rel="noopener" class="button secondary small">البحث في نافذة ↗</a>
      <a href="https://customs.gov.eg/" target="_blank" rel="noopener" class="button secondary small">مصلحة الجمارك المصرية ↗</a>
    </div>
    <details class="audit-history" id="historical-tariffs">
      <summary>استعراض التعريفة التاريخية لعام ٢٠٢٢</summary>
      <p class="panel-description">تُعرض البنود للأغراض المرجعية بتاريخ مصدرها. تظل حاسبة العرض على بيانات المحاكاة.</p>
      <label class="field">ابحث برقم البند أو الوصف<input id="historical-search" type="search" maxlength="80" placeholder="مثال 847130"></label>
      <div id="historical-result" aria-live="polite"></div>
    </details>
  </section>`;
}

function renderTrader() {
  const tariffOptions = demoTariffs.map(row => [row.code, `${row.code} · ${row.label}`]);
  screen.innerHTML = `${heading("خدمات المتعاملين", "تصريح جديد، تقدير الرسوم، ومتابعة المعاملات.")}
    <div class="section-grid">
      <section class="panel">
        <h3>بيانات الشحنة</h3>
        <p class="panel-description">أدخل القيم بالجنيه المصري. قيمة الفاتورة تخص كامل الكمية.</p>
        <form id="declaration-form">
          <div class="form-layout">
            <label class="field wide">وصف السلعة<input name="product" required maxlength="140" placeholder="مثال: جهاز حاسوب محمول"></label>
            <label class="field">نوع المعاملة<select name="direction">${selectOptions(Object.entries(directionLabels))}</select></label>
            <label class="field">بلد المنشأ<input name="origin" required maxlength="80" placeholder="مثال: ألمانيا"></label>
            <label class="field wide">بند التعريفة التجريبي<select name="tariffOption">${selectOptions([["", "اختر بندًا أو أدخل رقمًا يدويًا أدناه"], ...tariffOptions])}</select><small>نسب هذه القائمة افتراضية ومخصصة للمحاكاة.</small></label>
            <label class="field">رقم البند اليدوي<input name="code" maxlength="12" inputmode="numeric" placeholder="مثال: 847130"></label>
            <label class="field">الكمية<input name="quantity" type="number" step="1" min="1" max="100000000" value="1" required></label>
            <label class="field">قيمة الفاتورة<input name="value" type="number" min="0.01" max="1000000000" step="0.01" required></label>
            <label class="field">الشحن<input name="freight" type="number" min="0" max="1000000000" step="0.01" value="0"></label>
            <label class="field">التأمين<input name="insurance" type="number" min="0" max="1000000000" step="0.01" value="0"></label>
            <label class="field">المنفذ<select name="port">${selectOptions([["", "اختر المنفذ"], ...["ميناء بورسعيد", "ميناء الإسكندرية", "ميناء العين السخنة", "ميناء دمياط", "مطار القاهرة", "آخر"].map(port => [port, port])])}</select></label>
            <label class="field wide">رابط المنتج (اختياري)<input name="reference" type="url" maxlength="300" dir="ltr" placeholder="https://example.com/product"><small>مرجع للفاحص. أدخل مواصفات السلعة يدويًا.</small></label>
            <label class="field wide">صورة تجريبية (اختيارية)<input name="image" type="file" accept="image/jpeg,image/png,image/webp"><small>تُعرض الصورة مؤقتًا في جهازك. يُحفظ اسمها فقط مع التصريح.</small></label>
            <img class="local-image wide" alt="معاينة صورة السلعة" id="product-image" hidden>
          </div>
          <div class="actions"><button class="button primary" type="submit" value="send">أرسل للفحص</button><button class="button secondary" type="submit" value="estimate">احسب التقدير</button></div>
        </form>
      </section>
      <section class="panel">
        <h3>تقدير الرسوم</h3>
        <p class="panel-description">محاكاة بالجنيه المصري باستخدام معدلات افتراضية.</p>
        <div id="quote" role="status"><p class="empty">أدخل بيانات شحنة تجريبية للحصول على تفصيل التقدير.</p></div>
      </section>
    </div>
    <section class="panel list-panel" id="declaration-list">
      <h3>متابعة التصريحات</h3>
      ${declarationTable(declarations)}
      ${declarationDetail(declarations.find(row => row.id === selectedId))}
    </section>
    ${tariffResources()}`;
}

const cairoDay = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone: "Africa/Cairo" });

function renderExaminer() {
  const cases = declarations.filter(row => {
    if (queueFilter === "today") {
      return ["pending_review", "paid"].includes(row.status)
        && cairoDay.format(new Date(row.updatedAt)) === cairoDay.format(new Date());
    }
    return queueFilter === "all" || row.status === queueFilter;
  });
  const due = declarations.filter(row => row.status === "pending_review").length;
  const needsCorrection = declarations.filter(row => row.status === "changes_requested").length;
  const ready = declarations.filter(row => row.status === "paid").length;
  screen.innerHTML = `${heading("قائمة مهام الفحص", "اختر تصريحًا لمراجعة بياناته وتسجيل قرار المطابقة.")}
    <div class="metrics">${metric("في انتظار الفحص", due)}${metric("بانتظار الاستيفاء", needsCorrection)}${metric("جاهز للإفراج", ready)}</div>
    <section class="panel">
      <h3>التصاريح</h3>
      <label class="field filter">القائمة<select id="queue-filter">${selectOptions([
        ["today", "مهام اليوم"], ["all", "كافة التصاريح"], ...Object.entries(statusLabels)
      ], queueFilter)}</select></label>
      ${declarationTable(cases)}
      ${declarationDetail(cases.find(row => row.id === selectedId))}
    </section>`;
}

function metric(label, value, isMoney = false) {
  return `<div class="metric"><b>${isMoney ? formatMoney(value) : formatNumber(value)}</b><span>${label}</span></div>`;
}

function bars(rows) {
  if (!rows.length) return '<p class="empty">لا توجد بيانات ضمن النطاق.</p>';
  const max = Math.max(1, ...rows.map(item => item.count));
  return rows.map(item => `<div class="bar-row">
    <div class="bar-label"><span>${escapeHtml(item.label)} · وارد ${formatNumber(item.imports)} / صادر ${formatNumber(item.exports)}</span><b>${formatNumber(item.count)}</b></div>
    <meter min="0" max="${max}" value="${item.count}" aria-label="${escapeHtml(item.label)}"></meter>
    </div>`).join("");
}

function tradeContextPanel() {
  if (!tradeContext?.rows?.length) return "";
  return `<section class="panel list-panel"><h3>سياق التجارة الخارجية في مصر</h3>
    <p class="panel-description">أرقام تاريخية من ميزان المدفوعات للبنك المركزي المصري. القيم بملايين الدولارات الأمريكية.</p>
    <div class="table-wrap"><table><thead><tr><th scope="col">السنة المالية</th><th scope="col">الواردات السلعية</th><th scope="col">الصادرات السلعية</th></tr></thead>
    <tbody>${tradeContext.rows.map(row => `<tr><td><bdi>${escapeHtml(row.year)}</bdi></td><td>${formatNumber(row.imports)}</td><td>${formatNumber(row.exports)}</td></tr>`).join("")}</tbody></table></div>
    <div class="actions"><a class="button secondary small" href="${escapeHtml(tradeContext.sourceUrl)}" rel="noopener" target="_blank">تقرير وزارة المالية · جدول ميزان المدفوعات ↗</a></div></section>`;
}

function renderMinistry() {
  const stats = workflow.statistics(declarations);
  scenario = undefined;
  screen.innerHTML = `${heading("لوحة مؤشرات الوزارة", "متابعة حركة الاستيراد والتصدير ضمن بيانات العرض الافتراضية.")}
    <div class="metrics">${metric("إجمالي التصاريح", stats.total)}${metric("تصاريح الاستيراد", stats.imports)}${metric("تصاريح التصدير", stats.exports)}${metric("التسويات التجريبية", stats.paymentsTotal, true)}</div>
    <div class="section-grid">
      <section class="panel"><h3>التصاريح حسب الفئة</h3>${bars(stats.byCategory)}</section>
      <section class="panel"><h3>التصاريح حسب المنفذ</h3>${bars(stats.byPort)}</section>
    </div>
    <section class="panel list-panel"><h3>محاكاة تغير قيمة الواردات</h3>
      <p class="panel-description">قدّر أثر تغير القيمة على عينة التصاريح الواردة. حصر توافر السلع في السوق يحتاج بيانات إنتاج ومخزون مستقلة عن التصاريح.</p>
      <form id="scenario-form"><div class="form-layout">
        <label class="field">التغير المفترض في قيمة الواردات (٪)<input name="delta" type="number" min="-100" max="1000" step="0.1" value="10" required></label>
      </div><div class="actions"><button class="button primary" type="submit">احسب أثر السيناريو</button><button type="button" class="button secondary" id="download-report">تنزيل المؤشرات المجمعة CSV</button></div></form>
      <p id="scenario-result" role="status" class="info" hidden></p>
    </section>
    ${tradeContextPanel()}`;
}

function render() {
  if (imageUrl) {
    URL.revokeObjectURL(imageUrl);
    imageUrl = "";
  }
  if (route === "examiner") renderExaminer();
  else if (route === "ministry") renderMinistry();
  else renderTrader();
}

function navigate({ focus = false } = {}) {
  const hash = location.hash.slice(1);
  const next = Object.hasOwn(routeMeta, hash) ? hash : "trader";
  if (next !== route) selectedId = "";
  route = next;

  const meta = routeMeta[route];
  document.querySelector("#hero-eyebrow").textContent = meta.eyebrow;
  document.querySelector("#hero-title").innerHTML = meta.title.join("<br>");
  document.querySelector("#hero-description").textContent = meta.description;
  document.querySelector("#hero-action").innerHTML = `${meta.action} <span aria-hidden="true">←</span>`;
  document.querySelectorAll("[data-route]").forEach(link => {
    if (link.dataset.route === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  clearNotice();
  render();
  if (focus) document.querySelector("#workspace").focus();
}

function declarationInput(form) {
  const fields = Object.fromEntries(new FormData(form));
  const { image, tariffOption, ...input } = fields;
  input.code = input.code.trim() || tariffOption;
  input.documentName = image?.name || "";
  return input;
}

function processDeclaration(form, action) {
  const input = declarationInput(form);
  if (action === "estimate") {
    const assessment = workflow.estimate(input, demoTariffs);
    document.querySelector("#quote").innerHTML = quoteHtml(assessment);
    return;
  }
  const row = workflow.createDeclaration(input, demoTariffs);
  storeDeclarations([row, ...(readDeclarations() ?? declarations)]);
  selectedId = row.id;
  render();
  showNotice("تم إرسال التصريح التجريبي إلى قائمة الفحص.");
}

function processAction(action) {
  declarations = readDeclarations() ?? declarations;
  const row = declarations.find(item => item.id === selectedId);
  const note = document.querySelector("#review-note, #supplement-note")?.value.trim();
  const manual = document.querySelector("#manual-total")?.value;
  const input = action === "resubmit" ? {
    product: document.querySelector("#supplement-product").value,
    documentName: document.querySelector("#supplement-document").value
  } : undefined;
  if (["request_changes", "reject"].includes(action) && !note) {
    showNotice("اكتب ملاحظة توضح سبب القرار أو المطلوب استيفاؤه.", true);
    document.querySelector("#review-note").focus();
    return;
  }
  if (action === "approve" && !row.assessment?.available && (!manual || Number(manual) < 0 || !note)) {
    showNotice("أدخل مبلغ التسوية التجريبي وملاحظة تبرّر التقييم اليدوي.", true);
    return;
  }
  const options = { note, input, tariffs: demoTariffs };
  if (manual) options.manualTotal = Number(manual);
  const updated = workflow.transition(row, action, options);
  storeDeclarations(declarations.map(item => item.id === updated.id ? updated : item));
  if (route === "examiner") queueFilter = "all";
  render();
  showNotice(`تم تحديث التصريح · ${statusLabels[updated.status]}.`);
  document.querySelector("#declaration-detail")?.focus({ preventScroll: true });
}

function downloadReport() {
  const stats = workflow.statistics(declarations);
  const lines = [
    ["المصدر", "بيانات عرض تجريبي"],
    ["المؤشر", "القيمة"],
    ["إجمالي التصاريح", stats.total],
    ["تصاريح الاستيراد", stats.imports],
    ["تصاريح التصدير", stats.exports],
    ["التسويات التجريبية بالجنيه", stats.paymentsTotal]
  ];
  if (scenario) {
    lines.push(
      ["تغير قيمة الواردات المفترض (٪)", scenario.delta],
      ["قيمة فواتير الواردات في العينة (ج.م.)", scenario.declared],
      ["قيمة الفواتير بعد السيناريو (ج.م.)", scenario.projected]
    );
  }
  const csv = lines.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "customs-compass-demo-statistics.csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let tariffHistoryRequest;
async function renderTariffHistory() {
  const target = document.querySelector("#historical-result");
  if (!target) return;
  target.textContent = "جارٍ تحميل العينة التاريخية…";
  try {
    if (!tariffHistoryRequest) {
      tariffHistoryRequest = fetch("./historical-rates-2022.json").then(response => {
        if (!response.ok) throw new Error("Historical tariff sample unavailable");
        return response.json();
      });
    }
    const data = await tariffHistoryRequest;
    if (!target.isConnected) return;
    const term = document.querySelector("#historical-search").value.trim().toLowerCase();
    const rows = data.rows.filter(row =>
      [row.code, row.labelAr, row.labelEn].some(value => String(value ?? "").toLowerCase().includes(term))
    );
    if (!rows.length) {
      target.innerHTML = '<p class="empty">لا توجد بنود مطابقة في العينة التاريخية.</p>';
      return;
    }
    target.innerHTML = `<p class="panel-description">${formatNumber(rows.length)} بندًا في نتائج العينة · <a target="_blank" rel="noopener" href="${escapeHtml(data.source.url)}">القرار الأصلي</a></p>
      <div class="table-wrap"><table><thead><tr><th scope="col">البند</th><th scope="col">الوصف التاريخي</th><th scope="col">الرسم التاريخي</th><th scope="col">المصدر</th></tr></thead>
      <tbody>${rows.map(row => `<tr>
        <td data-number><bdi>${escapeHtml(row.code)}</bdi></td>
        <td>${escapeHtml(row.labelAr || row.labelEn)}</td>
        <td>${Number.isFinite(row.dutyRate) ? `${formatNumber(row.dutyRate)}٪` : "راجع المصدر"}</td>
        <td><a target="_blank" rel="noopener" href="${escapeHtml(data.source.url)}#page=${Number(row.sourcePage)}">صفحة ${formatNumber(row.sourcePage)}</a></td>
      </tr>`).join("")}</tbody></table></div>`;
  } catch (error) {
    tariffHistoryRequest = undefined;
    target.textContent = "تعذّر تحميل العينة التاريخية. البحث الرسمي متاح عبر نافذة.";
  }
}

screen.addEventListener("submit", event => {
  event.preventDefault();
  clearNotice();
  try {
    if (event.target.id === "declaration-form") {
      processDeclaration(event.target, event.submitter?.value);
    }
    if (event.target.id === "scenario-form") {
      const delta = Number(new FormData(event.target).get("delta"));
      const declared = declarations.filter(row => row.direction === "import").reduce((sum, row) => sum + row.value, 0);
      scenario = { delta, declared, projected: declared * (1 + delta / 100) };
      const output = document.querySelector("#scenario-result");
      output.hidden = false;
      output.textContent = `قيمة الفواتير في العينة ${formatMoney(declared)}، والقيمة بعد تطبيق السيناريو ${formatMoney(scenario.projected)}.`;
    }
  } catch (error) {
    showNotice(handleError(error), true);
  }
});

screen.addEventListener("click", event => {
  const target = event.target.closest("button");
  if (!target) return;
  clearNotice();
  try {
    if (target.dataset.declaration) {
      selectedId = target.dataset.declaration === selectedId ? "" : target.dataset.declaration;
      const container = target.closest("section.panel");
      container.querySelector("#declaration-detail")?.remove();
      container.querySelectorAll("[data-declaration]").forEach(button => {
        button.setAttribute("aria-expanded", String(button.dataset.declaration === selectedId));
      });
      if (selectedId) {
        container.insertAdjacentHTML("beforeend", declarationDetail(declarations.find(row => row.id === selectedId)));
        document.querySelector("#declaration-detail").focus();
      }
    }
    if (target.dataset.action) processAction(target.dataset.action);
    if (target.id === "download-report") downloadReport();
  } catch (error) {
    showNotice(handleError(error), true);
  }
});

screen.addEventListener("change", event => {
  const target = event.target;
  if (target.id === "queue-filter") {
    queueFilter = target.value;
    selectedId = "";
    render();
    document.querySelector("#queue-filter").focus({ preventScroll: true });
  }
  if (target.name === "image") {
    const preview = document.querySelector("#product-image");
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = "";
    preview.hidden = true;
    preview.removeAttribute("src");
    const file = target.files[0];
    if (file && ["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= 5000000) {
      imageUrl = URL.createObjectURL(file);
      preview.src = imageUrl;
      preview.hidden = false;
    } else if (file) {
      target.value = "";
      showNotice("اختر صورة JPEG أو PNG أو WebP بحجم لا يتجاوز ٥ ميغابايت.", true);
    }
  }
});

screen.addEventListener("input", event => {
  if (event.target.id === "historical-search") renderTariffHistory();
  if (event.target.closest("#scenario-form")) {
    scenario = undefined;
    document.querySelector("#scenario-result").hidden = true;
  }
  if (event.target.closest("#declaration-form")) {
    document.querySelector("#quote").innerHTML = '<p class="empty">احسب التقدير باستخدام أحدث القيم المدخلة.</p>';
  }
});

screen.addEventListener("toggle", event => {
  if (event.target.id === "historical-tariffs" && event.target.open) renderTariffHistory();
}, true);

if (workflow) {
  declarations = readDeclarations() ?? workflow.seedDeclarations(demoTariffs);
  try {
    localStorage.setItem(storageKey, JSON.stringify(declarations));
  } catch (error) {
    console.info("Local demonstration state unavailable", error);
  }
  document.querySelector("#hero-action").addEventListener("click", event => {
    event.preventDefault();
    document.querySelector("#workspace").focus();
  });
  document.querySelector(".skip").addEventListener("click", event => {
    event.preventDefault();
    document.querySelector("#main").focus();
  });
  window.addEventListener("hashchange", () => navigate({ focus: true }));
  navigate();
} else {
  screen.textContent = "تعذّر تحميل وظائف العرض.";
}
