"use strict";

const workflow = window.CustomsWorkflow;
const tradeContext = window.CustomsTradeContext;
const screen = document.querySelector("#screen");
const notice = document.querySelector("#notice");
const storageKey = "egypt-customs-compass:declarations-v1";
const demoTariffs = window.CustomsDemoTariffs ?? [];
const dutyReference = window.CustomsDutyReference;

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
const serverMode = document.documentElement.dataset.mode === "pilot";
let actor = null;
const accountPanel = document.querySelector("#account-panel");

async function requestApi(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...options.headers,
      ...(options.body ? { "Content-Type": "application/json", "X-Compass-Request": "1" } : {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && path !== "/api/login") {
      actor = null;
      declarations = [];
      renderAccount(!accountPanel.querySelector("#account-form"));
      if (route !== "trader") render();
    }
    throw new Error(data.error ?? "تعذّر الاتصال بخادم البوصلة.");
  }
  return data;
}

async function refreshDeclarations() {
  declarations = actor ? (await requestApi("/api/declarations")).rows : [];
}

function renderAccount(expanded = false) {
  if (!serverMode) return;
  accountPanel.hidden = false;
  if (actor) {
    accountPanel.innerHTML = `<div class="account-summary"><span>حساب ${escapeHtml(actor.name)} · ${{ trader: "متعامل", examiner: "فاحص", ministry: "إدارة" }[actor.role]}</span>
      <button class="button secondary small" type="button" id="logout">تسجيل الخروج</button></div>`;
    return;
  }
  accountPanel.innerHTML = expanded || route !== "trader"
    ? `<form id="account-form"><div class="form-layout">
        <label class="field">اسم الحساب<input name="username" autocomplete="username" required maxlength="64"></label>
        <label class="field">كلمة المرور<input name="password" type="password" autocomplete="current-password" required maxlength="128"></label>
      </div><div class="actions"><button class="button primary small" type="submit">سجّل الدخول</button></div></form>`
    : '<button class="button secondary small" type="button" id="show-login">تسجيل الدخول</button>';
}

async function submitDeclaration(input) {
  if (!serverMode) {
    const row = workflow.createDeclaration(input, demoTariffs);
    storeDeclarations([row, ...(readDeclarations() ?? declarations)]);
    return row;
  }
  if (!actor) {
    renderAccount(true);
    accountPanel.querySelector("[name=username]")?.focus();
    throw new Error("سجّل الدخول بحساب متعامل لإرسال التصريح.");
  }
  const { row } = await requestApi("/api/declarations", { method: "POST", body: JSON.stringify(input) });
  declarations = [row, ...declarations];
  return row;
}

accountPanel.addEventListener("submit", async event => {
  event.preventDefault();
  clearNotice();
  const button = event.submitter;
  if (button) button.disabled = true;
  try {
    const input = Object.fromEntries(new FormData(event.target));
    ({ actor } = await requestApi("/api/login", { method: "POST", body: JSON.stringify(input) }));
    await refreshDeclarations();
    if (location.hash !== `#${actor.role}` && actor.role !== route) location.hash = actor.role;
    else if (route === "trader" && document.querySelector("#declaration-list")) {
      document.querySelector("#declaration-list").innerHTML = `<h3>متابعة التصريحات</h3>${declarationTable(declarations)}`;
    } else render();
    renderAccount();
  } catch (error) {
    showNotice(handleError(error), true);
  } finally {
    if (button) button.disabled = false;
  }
});

accountPanel.addEventListener("click", async event => {
  if (event.target.id === "show-login") {
    renderAccount(true);
    accountPanel.querySelector("[name=username]").focus();
  }
  if (event.target.id !== "logout") return;
  event.target.disabled = true;
  try {
    await requestApi("/api/logout", { method: "POST", body: "{}" });
    actor = null;
    declarations = [];
    selectedId = "";
    renderAccount();
    render();
    clearNotice();
  } catch (error) {
    showNotice(handleError(error), true);
  } finally {
    event.target.disabled = false;
  }
});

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
  return /[؀-ۿ]/.test(error.message ?? "") ? error.message :
    "تعذّر تنفيذ الخطوة. راجع الحقول المطلوبة وحالة التصريح ثم حاول مرة أخرى.";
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
    <div><dt>إجمالي الرسوم والضريبة</dt><dd>${formatMoney(total)}</dd></div>
    <div><dt>القيمة بعد الرسوم والضريبة في المحاكاة</dt><dd>${formatMoney(assessment.customsValue + total)}</dd></div>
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
  return `<details class="audit-history"><summary>سجل الإجراءات (${formatNumber(row.events.length)})</summary><ul>${row.events.map(event =>
    `<li><strong>${escapeHtml(actionLabels[event.action] || event.action)}</strong> · ${formatDate(event.at)}${event.actorName ? ` · ${escapeHtml(event.actorName)}` : ""}${event.note ? ` · ${escapeHtml(event.note)}` : ""}</li>`
  ).join("")}</ul></details>`;
}

function productReference(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) {
      return `<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">افتح رابط المنتج ↗</a>`;
    }
  } catch {
    // Older local declarations may contain a reference number instead of a URL.
  }
  return `<bdi>${escapeHtml(value)}</bdi>`;
}

const examinerBriefs = {
  changes_requested: "سُجّل طلب الاستيفاء، والتصريح بانتظار إعادة إرسال المتعامل. لا يلزم قرار مطابقة الآن.",
  rejected: "سُجّل قرار عدم المطابقة. لا يلزم إجراء فحص إضافي على هذا التصريح.",
  awaiting_payment: "سُجّل قرار المطابقة، والتصريح بانتظار التسوية التجريبية. لا يلزم إجراء فحص إضافي.",
  paid: "سُجّلت التسوية التجريبية. يمكن تسجيل الإفراج التجريبي من الإجراءات أدناه.",
  released: "سُجّل الإفراج التجريبي وأُغلق التصريح. لا يلزم إجراء إضافي."
};

function examinerBrief(row) {
  if (row.status === "pending_review") {
    return '<p class="panel-description">راجع وصف السلعة والمنشأ والبند والمرفق قبل تسجيل قرار المطابقة. القرار تجريبي ويعتمد على مراجعتك.</p>';
  }
  const brief = examinerBriefs[row.status] ?? "حالة التصريح لا تطلب قرار مطابقة في هذه المرحلة.";
  return `<p class="panel-description">${escapeHtml(brief)}</p>`;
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
    ${route === "examiner" ? examinerBrief(row) : ""}
    <p>${statusTag(row.status)} · ${directionLabels[row.direction]} · آخر تحديث ${formatDate(row.updatedAt)}</p>
    <p>بند <bdi>${escapeHtml(row.code)}</bdi> · المنشأ ${escapeHtml(row.origin)} · الكمية ${formatNumber(row.quantity)} · قيمة الفاتورة ${formatMoney(row.value)}</p>
    ${row.examinerName ? `<p>الفاحص المكلّف · ${escapeHtml(row.examinerName)}</p>` : ""}
    ${row.reference ? `<p>مرجع المنتج · ${productReference(row.reference)}</p>` : ""}
    ${row.documentName ? `<p>اسم ملف الصورة · <bdi>${escapeHtml(row.documentName)}</bdi></p>` : ""}
    ${route === "examiner" && row.status === "pending_review" && row.assessment?.available ? quoteHtml(row.assessment) : ""}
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
      <a href="./duty-reference.html" class="button secondary small">احسب الرسم من البنود المراجعة</a>
      <a href="https://nafeza.gov.eg/ar/tariff" target="_blank" rel="noopener" class="button secondary small">البحث في نافذة ↗</a>
      <a href="https://customs.gov.eg/" target="_blank" rel="noopener" class="button secondary small">مصلحة الجمارك المصرية ↗</a>
    </div>
    <details class="audit-history" id="historical-tariffs">
      <summary>استعراض قرارات التعريفة التاريخية ٢٠٢٢ و٢٠٢٣</summary>
      <p class="panel-description">تُعرض البنود للأغراض المرجعية بتاريخ مصدرها. تظل حاسبة العرض على بيانات المحاكاة.</p>
      <label class="field">ابحث برقم البند أو الوصف<input id="historical-search" type="search" maxlength="80" placeholder="مثال 847130"></label>
      <div id="historical-result" aria-live="polite"></div>
    </details>
  </section>`;
}

const intake = window.CustomsIntake;
const requiredIntakeFields = {
  product: "وصف السلعة",
  direction: "نوع المعاملة",
  origin: "بلد المنشأ",
  quantity: "الكمية",
  value: "قيمة الفاتورة"
};

const intakeFieldMarkup = {
  product: '<input name="product" required maxlength="140" placeholder="مثال: جهاز حاسوب محمول">',
  direction: `<select name="direction" required>${selectOptions([["", "اختر نوع المعاملة"], ...Object.entries(directionLabels)])}</select>`,
  origin: '<input name="origin" required maxlength="80" placeholder="مثال: ألمانيا">',
  quantity: '<input name="quantity" type="number" min="1" max="100000000" step="1" required>',
  value: '<input name="value" type="number" min="0.01" max="1000000000" step="0.01" required><small>قيمة الفاتورة لكامل الكمية بالجنيه المصري.</small>'
};

function renderTrader() {
  screen.innerHTML = `${heading("خدمات المتعاملين", "ابدأ تصريحًا وتابع الفحص والتسوية.")}
    <section class="panel trader-intake">
      <h3>ابدأ من بيانات السلعة</h3>
      <form id="source-form">
        <label class="field intake-source">الوصف أو رابط المنتج
          <textarea id="product-source" name="source" dir="auto" maxlength="2000" aria-describedby="source-hint" placeholder="مثال: استيراد ٢٠ جهاز حاسوب محمول من ألمانيا بقيمة ٢٠٠٠٠ جنيه"></textarea>
        </label>
        <p id="source-hint" class="panel-description">اكتب وصفًا لاستخراج بيانات الشحنة. في العرض العام الروابط والصور للمراجعة اليدوية فقط. استخدم بيانات افتراضية.</p>
        <div class="actions intake-actions">
          <button class="button primary" type="submit">حلّل بيانات السلعة</button>
          <button class="button secondary" id="attach-image" type="button">أرفق صورة</button>
          <input name="image" type="file" accept="image/jpeg,image/png,image/webp" hidden>
          <button class="button intake-manual" id="manual-intake" type="button">أدخل البيانات يدويًا</button>
        </div>
        <div class="intake-attachment" id="image-attachment" hidden>
          <img class="local-image" alt="معاينة صورة السلعة" id="product-image">
          <div><p id="image-name" dir="auto"></p><small>يُحفظ اسم المرفق مع التصريح.</small></div>
          <button class="button secondary small" type="button" id="remove-image">أزل الصورة</button>
        </div>
        <p id="intake-status" class="panel-description intake-status" role="status" hidden></p>
      </form>
    </section>
    <div id="intake-result" class="section-grid list-panel" hidden></div>
    <section class="panel list-panel" id="declaration-list">
      <h3>متابعة التصريحات</h3>
      ${declarationTable(declarations)}
      ${declarationDetail(declarations.find(row => row.id === selectedId))}
    </section>
    ${tariffResources()}`;
  bindTraderIntake();
}

function intakeField(name) {
  return `<label class="field${name === "product" ? " wide" : ""}">${requiredIntakeFields[name]}${intakeFieldMarkup[name]}</label>`;
}

function renderIntakeResult(result, image) {
  const target = document.querySelector("#intake-result");
  const missing = Object.keys(requiredIntakeFields).filter(name => !result.fields[name]);
  const captured = Object.keys(requiredIntakeFields).filter(name => result.fields[name]);
  target.hidden = false;
  target.innerHTML = `<section class="panel">
      <h3 id="intake-completion-title" tabindex="-1">راجع بيانات التصريح</h3>
      <p id="intake-missing" class="panel-description" role="status"></p>
      <form id="declaration-form">
        <div class="form-layout">${missing.map(intakeField).join("")}</div>
        ${captured.length ? `<details class="intake-details"><summary>راجع البيانات المستخرجة (${formatNumber(captured.length)})</summary>
          <div class="form-layout">${captured.map(intakeField).join("")}</div>
        </details>` : ""}
        <details class="intake-details"><summary>البند والتكاليف والمراجع</summary>
          <div class="form-layout">
            <label class="field">رقم البند (اختياري)<input name="code" maxlength="16" inputmode="numeric" pattern="[0-9٠-٩۰-۹. ]{6,16}" placeholder="مثال: 847130"><small>يمكن تركه فارغًا للفحص اليدوي.</small></label>
            <label class="field">المنفذ<select name="port">${selectOptions([["", "اختر المنفذ"], ...intake.ports.map(port => [port, port])])}</select></label>
            <label class="field">الشحن بالجنيه<input name="freight" type="number" min="0" max="1000000000" step="0.01"></label>
            <label class="field">التأمين بالجنيه<input name="insurance" type="number" min="0" max="1000000000" step="0.01"></label>
            <label class="field wide">رابط المنتج<input name="reference" type="url" maxlength="300" dir="ltr" placeholder="https://example.com/product"></label>
          </div>
          <p class="panel-description intake-cost-note">تُحتسب تكلفة الشحن أو التأمين بقيمة صفر عند ترك حقلها فارغًا.</p>
        </details>
        <input name="documentName" type="hidden" value="${escapeHtml(image?.name.slice(0, 160) ?? "")}">
        <div class="actions">
          <button class="button primary" type="submit" value="send">أرسل للفحص</button>
          <button class="button secondary" type="submit" value="estimate" formnovalidate>احسب التقدير</button>
        </div>
      </form>
    </section>
    <section class="panel">
      <h3>تصنيف السلعة</h3>
      <div id="intake-classification" class="intake-classification" aria-live="polite"></div>
      <h3 class="intake-fees">تقدير الرسوم</h3>
      <p class="panel-description">محاكاة بالجنيه المصري باستخدام معدلات افتراضية.</p>
      <div id="quote" role="status"></div>
      <section id="duty-reference-slot" hidden aria-label="تقدير الرسم الجمركي المرجعي"></section>
    </section>`;
  const form = target.querySelector("#declaration-form");
  for (const [name, value] of Object.entries(result.fields)) {
    if (form.elements.namedItem(name)) form.elements.namedItem(name).value = value;
  }
  form.dataset.suggestedCode = result.classification?.source === "suggested" ? result.classification.code : "";
  form.addEventListener("input", event => {
    if (event.target.name === "product" && (!form.elements.code.value || form.dataset.suggestedCode)) {
      const suggested = intake.classify(form.elements.product.value, demoTariffs);
      form.elements.code.value = suggested?.code ?? "";
      form.dataset.suggestedCode = suggested?.code ?? "";
    }
    if (event.target.name === "code") form.dataset.suggestedCode = "";
    updateIntakeResult(form);
  });
  form.addEventListener("invalid", event => {
    const details = event.target.closest("details");
    if (details) details.open = true;
    announceMissingIntake(form);
  }, true);
  updateIntakeResult(form);
  target.querySelector("#intake-completion-title").focus();
}

function renderMatchedDutyReference(code, direction) {
  const slot = document.querySelector("#duty-reference-slot");
  const row = direction === "import" && dutyReference?.rows.find(item => item.code === code);
  slot.hidden = !row;
  if (!row) {
    slot.replaceChildren();
    delete slot.dataset.code;
    return;
  }
  if (slot.dataset.code === code) return;
  slot.dataset.code = code;
  slot.innerHTML = `<h3 class="intake-fees">تقدير من تعريفة الجمارك</h3>
    <p class="panel-description">${escapeHtml(row.labelAr)} · <bdi>${escapeHtml(code)}</bdi>. رسم الاستيراد الأساسي حسب الاستعلام بتاريخ <bdi>${escapeHtml(row.observedOn)}</bdi>.</p>
    <form id="source-duty-form">
      <label class="field">القيمة الجمركية المحددة بالجنيه
        <input name="customsValue" type="text" inputmode="decimal" maxlength="18" required>
      </label>
      <label class="field"><span><input type="checkbox" name="ordinaryImport" required> استيراد عادي بالفئة العامة دون معاملة تفضيلية أو إعفاء خاص</span></label>
      <div class="actions"><button type="submit" class="button secondary small">احسب الرسم الأساسي</button></div>
    </form>
    <p class="panel-description">القيمة المطلوبة هي القيمة الجمركية بالفعل. الناتج لا يشمل ضريبة القيمة المضافة أو الرسوم الأخرى ولا يدخل في التسوية التجريبية.</p>
    <a href="${escapeHtml(row.sourceUrl)}" rel="noopener" target="_blank">استعلام مصلحة الجمارك</a>
    <output id="source-duty-output" aria-live="polite"></output>`;
  slot.querySelector("form").addEventListener("input", () => {
    slot.querySelector("output").textContent = "";
  });
}

function calculateMatchedDuty(form) {
  const fields = new FormData(form);
  const result = dutyReference.quote({
    code: form.closest("#duty-reference-slot").dataset.code,
    customsValue: fields.get("customsValue"),
    ordinaryImport: fields.has("ordinaryImport")
  });
  document.querySelector("#source-duty-output").textContent = result.status === "estimated"
    ? `الرسم الأساسي عند ${formatNumber(result.ratePercent)}٪ · ${formatMoney(result.dutyEGP)}`
    : "راجع الرمز والقيمة الجمركية وتأكد من انطباق الفئة العامة.";
}

function announceMissingIntake(form) {
  const target = document.querySelector("#intake-missing");
  if (!target) return;
  const unfilled = Object.entries(requiredIntakeFields)
    .filter(([name]) => !form.elements.namedItem(name).value.trim() || !form.elements.namedItem(name).validity.valid)
    .map(([, label]) => label);
  target.textContent = unfilled.length
    ? `أكمل البيانات المطلوبة · ${unfilled.join("، ")}. لم يُرسل التصريح بعد.`
    : "تحقّق من صحة الحقول المعلّمة ثم أرسل التصريح للفحص. لم يُرسل التصريح بعد.";
}

function updateIntakeResult(form) {
  const unfilled = Object.entries(requiredIntakeFields)
    .filter(([name]) => !form.elements.namedItem(name).value.trim() || !form.elements.namedItem(name).validity.valid)
    .map(([, label]) => label);
  document.querySelector("#intake-missing").textContent = unfilled.length
    ? `البيانات المطلوبة · ${unfilled.join("، ")}`
    : "راجع القيم قبل إرسال التصريح للفحص.";
  const reference = form.elements.reference.value.trim();
  form.elements.reference.setCustomValidity(reference && !intake.safeReference(reference)
    ? "أدخل رابط منتج صالحًا يبدأ بـ HTTPS." : "");
  const code = intake.normalizeCode(form.elements.code.value);
  form.elements.code.setCustomValidity(form.elements.code.value.trim() && !/^\d{6,12}$/.test(code)
    ? "أدخل رمزًا جمركيًا من ٦ إلى ١٢ رقمًا." : "");
  renderMatchedDutyReference(code, form.elements.direction.value);
  const match = code ? intake.classify("", demoTariffs, code) : null;
  const classification = document.querySelector("#intake-classification");
  if (match) {
    const label = form.dataset.suggestedCode === code ? "مطابقة مقترحة ضمن عينة المحاكاة" : "البند المدخل ضمن عينة المحاكاة";
    classification.innerHTML = `<p><strong>${escapeHtml(match.label)}</strong> <bdi>${escapeHtml(match.code)}</bdi></p><p>${label}</p>`;
  } else {
    classification.textContent = code
      ? "البند المدخل خارج عينة المحاكاة ويحتاج مراجعة الفاحص."
      : "لم تتوفر مطابقة في عينة المحاكاة. يمكن للفاحص تحديد البند.";
  }
  const quote = document.querySelector("#quote");
  const priced = ["value", "freight", "insurance", "code"].every(name => form.elements.namedItem(name).validity.valid);
  if (priced && form.elements.direction.value && !unfilled.includes(requiredIntakeFields.product)) {
    quote.innerHTML = quoteHtml(workflow.estimate(declarationInput(form), demoTariffs));
  } else {
    quote.innerHTML = '<p class="empty">أدخل وصف السلعة ونوع المعاملة وقيمة الفاتورة لحساب التقدير.</p>';
  }
}

function imageDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function bindTraderIntake() {
  const sourceForm = document.querySelector("#source-form");
  const source = sourceForm.elements.source;
  const picker = sourceForm.elements.image;
  const analyzeButton = sourceForm.querySelector('button[type="submit"]');
  const status = document.querySelector("#intake-status");
  const preview = document.querySelector("#product-image");
  const attachment = document.querySelector("#image-attachment");
  const result = document.querySelector("#intake-result");
  let image;
  let revision = 0;

  function showIntakeStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle("intake-error", error);
    status.hidden = !message;
  }

  function invalidate() {
    revision += 1;
    analyzeButton.disabled = false;
    result.hidden = true;
    result.replaceChildren();
    showIntakeStatus("");
  }

  function attach(file) {
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5000000 || !file.size)) {
      picker.value = "";
      showIntakeStatus("اختر صورة JPEG أو PNG أو WebP بحجم لا يتجاوز ٥ ميغابايت.", true);
      return;
    }
    invalidate();
    image = file;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = file ? URL.createObjectURL(file) : "";
    if (file) preview.src = imageUrl;
    else preview.removeAttribute("src");
    attachment.hidden = !file;
    document.querySelector("#image-name").textContent = file?.name ?? "";
  }

  source.addEventListener("input", invalidate);
  source.addEventListener("paste", event => {
    const file = Array.from(event.clipboardData?.files ?? []).find(item => item.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      attach(file);
    }
  });
  sourceForm.querySelector("#attach-image").addEventListener("click", () => picker.click());
  picker.addEventListener("change", () => {
    const file = picker.files[0];
    if (file) attach(file);
  });
  sourceForm.querySelector("#remove-image").addEventListener("click", () => {
    picker.value = "";
    attach();
    source.focus();
  });
  sourceForm.querySelector("#manual-intake").addEventListener("click", () => {
    invalidate();
    renderIntakeResult(intake.analyze(source.value, demoTariffs, Boolean(image)), image);
  });
  sourceForm.addEventListener("submit", async event => {
    event.preventDefault();
    const current = ++revision;
    const parsed = intake.analyze(source.value, demoTariffs, Boolean(image));
    if (parsed.kind === "empty") {
      showIntakeStatus("أدخل وصف السلعة أو رابطها، أو أرفق صورة.", true);
      source.focus();
      return;
    }
    let extraction;
    let message = "";
    if (parsed.kind === "link" || parsed.kind === "image") {
      if (serverMode && actor && (parsed.fields.reference || image) && !parsed.issues.includes("invalid_link")) {
        analyzeButton.disabled = true;
        showIntakeStatus("جارٍ تحليل المرفق…");
        try {
          const payload = parsed.fields.reference ? { url: parsed.fields.reference } : { image: await imageDataUrl(image) };
          if (!sourceForm.isConnected || current !== revision) return;
          const response = await requestApi("/api/intake", { method: "POST", body: JSON.stringify(payload) });
          if (typeof response?.description === "string" && response.description.trim()) {
            const interpreted = intake.analyze(response.description.slice(0, 2000), demoTariffs);
            if (interpreted.fields.product) extraction = interpreted;
          }
        } catch {
          // The attachment stays available as a reference if extraction fails.
        }
        if (!sourceForm.isConnected || current !== revision) return;
        analyzeButton.disabled = false;
      }
      if (extraction) {
        const { reference, ...fields } = extraction.fields;
        Object.assign(parsed.fields, fields);
        parsed.classification = extraction.classification;
        message = "راجع البيانات المستخرجة من المرفق قبل استخدامها.";
      } else if (serverMode && !actor) {
        message = "سجّل الدخول لتحليل الرابط أو الصورة، أو اكتب وصف السلعة في حقول التصريح.";
      } else {
        message = parsed.kind === "link"
          ? "تعذّرت قراءة محتوى الرابط. اكتب وصف السلعة في حقول التصريح."
          : "تعذّر استخراج وصف من الصورة. اكتب وصف السلعة في حقول التصريح.";
      }
    }
    if (parsed.issues.includes("invalid_link")) message = "أدخل رابط منتج صالحًا يبدأ بـ HTTPS، أو اكتب وصف السلعة.";
    showIntakeStatus(message, parsed.issues.includes("invalid_link"));
    renderIntakeResult(parsed, image);
  });
}

const cairoDay = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone: "Africa/Cairo" });

function renderExaminer() {
  const cases = declarations.filter(row => {
    if (queueFilter === "today") {
      return ["pending_review", "paid"].includes(row.status)
        && cairoDay.format(new Date(serverMode && row.status === "pending_review" ? (row.assignedAt || row.updatedAt) : row.updatedAt)) === cairoDay.format(new Date());
    }
    return queueFilter === "all" || row.status === queueFilter;
  });
  const due = declarations.filter(row => row.status === "pending_review").length;
  const needsCorrection = declarations.filter(row => row.status === "changes_requested").length;
  const ready = declarations.filter(row => row.status === "paid").length;
  screen.innerHTML = `${heading("قائمة مهام الفحص", "اختر تصريحًا لمراجعة البيانات وتسجيل قرار المطابقة أو طلب الاستيفاء.")}
    <div class="metrics">${metric("في انتظار الفحص", due)}${metric("بانتظار الاستيفاء", needsCorrection)}${metric("جاهز للإفراج", ready)}</div>
    <section class="panel">
      <h3>التصاريح</h3>
      ${serverMode ? '<div class="actions"><button id="refresh-queue" class="button secondary small" type="button">حدّث قائمة العمل</button></div>' : ""}
      <p class="panel-description">${serverMode ? "تعرض القائمة التصاريح المسندة إليك اليوم والتصاريح التي أصبحت جاهزة للإفراج اليوم." : "تعرض مهام اليوم التصاريح المحدثة اليوم في انتظار الفحص أو الجاهزة للإفراج. لا تتضمن بيانات العرض إسنادًا شخصيًا للفاحص."}</p>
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
  const importValue = declarations.filter(row => row.direction === "import").reduce((sum, row) => sum + (Number(row.value) || 0), 0);
  const exportValue = declarations.filter(row => row.direction === "export").reduce((sum, row) => sum + (Number(row.value) || 0), 0);
  screen.innerHTML = `${heading("لوحة مؤشرات الوزارة", "متابعة حركة الاستيراد والتصدير ضمن بيانات العرض الافتراضية.")}
    <div class="metrics">${metric("إجمالي التصاريح", stats.total)}${metric("تصاريح الاستيراد", stats.imports)}${metric("تصاريح التصدير", stats.exports)}${metric("التسويات التجريبية", stats.paymentsTotal, true)}</div>
    <div class="section-grid">
      <section class="panel"><h3>حركة الواردات</h3><p class="panel-description">عدد التصاريح ${formatNumber(stats.imports)} · إجمالي قيمة الفواتير ${formatMoney(importValue)}</p></section>
      <section class="panel"><h3>حركة الصادرات</h3><p class="panel-description">عدد التصاريح ${formatNumber(stats.exports)} · إجمالي قيمة الفواتير ${formatMoney(exportValue)}</p></section>
    </div>
    <div class="section-grid">
      <section class="panel"><h3>التصاريح حسب الفئة</h3><p class="panel-description">تجميع حسب أول رقمين من بند التعريفة.</p>${bars(stats.byCategory)}</section>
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
  if (serverMode && ((!actor && route !== "trader") || (actor && actor.role !== route))) {
    screen.innerHTML = actor
      ? `<p class="info">هذه المساحة تتطلب حسابًا بالصلاحية المناسبة. <a href="#${actor.role}">افتح مساحة حسابك</a>.</p>`
      : '<p class="info">سجّل الدخول بحساب العمل المخصص لهذه المساحة.</p>';
    return;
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
  renderAccount();
  render();
  if (focus) document.querySelector("#workspace").focus();
}

function declarationInput(form) {
  const input = Object.fromEntries(new FormData(form));
  for (const name of ["quantity", "value", "freight", "insurance"]) {
    const number = form.elements.namedItem(name).valueAsNumber;
    if (Number.isFinite(number)) input[name] = String(number);
  }
  return input;
}

async function processDeclaration(form, action) {
  if (action === "estimate") {
    updateIntakeResult(form);
    document.querySelector("#quote").scrollIntoView({ block: "nearest" });
    return;
  }
  const button = form.querySelector('button[value="send"]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const row = await submitDeclaration(declarationInput(form));
    if (!row || route !== "trader") return;
    selectedId = row.id;
    render();
    showNotice("تم إرسال التصريح التجريبي إلى قائمة الفحص.");
  } finally {
    button.disabled = false;
  }
}

async function processAction(action) {
  if (!serverMode) declarations = readDeclarations() ?? declarations;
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
  let updated;
  if (serverMode) {
    const body = JSON.stringify({ action, note, input, manualTotal: manual || undefined });
    ({ row: updated } = await requestApi(`/api/declarations/${encodeURIComponent(row.id)}/actions`, { method: "POST", body }));
    declarations = declarations.map(item => item.id === updated.id ? updated : item);
  } else {
    updated = workflow.transition(row, action, options);
    storeDeclarations(declarations.map(item => item.id === updated.id ? updated : item));
  }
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
      tariffHistoryRequest = Promise.all(["2022", "2023"].map(async year => {
        const response = await fetch(`./historical-rates-${year}.json`);
        if (!response.ok) throw new Error("Historical tariff sample unavailable");
        return response.json();
      }));
    }
    const datasets = await tariffHistoryRequest;
    if (!target.isConnected) return;
    const term = document.querySelector("#historical-search").value.trim().replace(/[٠-٩۰-۹]/g, digit => String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit) % 10)).toLowerCase();
    const groups = datasets.map(data => ({
      source: data.source,
      rows: data.rows.filter(row => [row.code, row.labelAr, row.labelEn].some(value =>
        String(value ?? "").toLowerCase().includes(term) || String(value ?? "").replace(/\./g, "").includes(term.replace(/\./g, ""))
      ))
    })).filter(data => data.rows.length);
    if (!groups.length) {
      target.innerHTML = '<p class="empty">لا توجد بنود مطابقة في العينة التاريخية.</p>';
      return;
    }
    target.innerHTML = groups.map(({ source, rows }) => `<p class="panel-description">${formatNumber(rows.length)} بندًا في نتائج العينة · <a target="_blank" rel="noopener" href="${escapeHtml(source.url)}">${escapeHtml(source.instrument || source.title || "القرار الأصلي")}</a></p>
      <div class="table-wrap"><table><thead><tr><th scope="col">البند</th><th scope="col">الوصف التاريخي</th><th scope="col">الرسم التاريخي</th><th scope="col">المصدر</th></tr></thead>
      <tbody>${rows.map(row => `<tr>
        <td data-number><bdi>${escapeHtml(row.code)}</bdi></td>
        <td>${escapeHtml(row.labelAr || row.labelEn)}</td>
        <td>${Number.isFinite(row.dutyRate) ? `${formatNumber(row.dutyRate)}٪` : "راجع المصدر"}</td>
        <td><a target="_blank" rel="noopener" href="${escapeHtml(source.url)}#page=${Number(row.sourcePage)}">صفحة ${formatNumber(row.sourcePage)}</a></td>
      </tr>`).join("")}</tbody></table></div>`).join("");
  } catch (error) {
    tariffHistoryRequest = undefined;
    target.textContent = "تعذّر تحميل العينة التاريخية. البحث الرسمي متاح عبر نافذة.";
  }
}

screen.addEventListener("submit", async event => {
  event.preventDefault();
  clearNotice();
  try {
    if (event.target.id === "declaration-form") {
      await processDeclaration(event.target, event.submitter?.value);
    }
    if (event.target.id === "source-duty-form") calculateMatchedDuty(event.target);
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

screen.addEventListener("click", async event => {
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
    if (target.dataset.action) {
      target.disabled = true;
      try {
        await processAction(target.dataset.action);
      } finally {
        target.disabled = false;
      }
    }
    if (target.id === "refresh-queue" && serverMode) {
      await refreshDeclarations();
      render();
    }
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
});

screen.addEventListener("input", event => {
  if (event.target.id === "historical-search") renderTariffHistory();
  if (event.target.closest("#scenario-form")) {
    scenario = undefined;
    document.querySelector("#scenario-result").hidden = true;
  }
});

screen.addEventListener("toggle", event => {
  if (event.target.id === "historical-tariffs" && event.target.open) renderTariffHistory();
}, true);

async function initialize() {
  if (!workflow) {
    screen.textContent = "تعذّر تحميل وظائف العرض.";
    return;
  }
  if (serverMode) {
    try {
      ({ actor } = await requestApi("/api/session"));
      await refreshDeclarations();
    } catch (error) {
      showNotice(handleError(error), true);
    }
  }
  if (!serverMode) {
    declarations = readDeclarations() ?? workflow.seedDeclarations(demoTariffs);
    try {
      localStorage.setItem(storageKey, JSON.stringify(declarations));
    } catch (error) {
      console.info("Local demonstration state unavailable", error);
    }
  }
  document.querySelector("#hero-action").addEventListener("click", event => {
    event.preventDefault();
    document.querySelector("#workspace").focus();
  });
  document.querySelector(".skip").addEventListener("click", event => {
    event.preventDefault();
    document.querySelector("#main").focus();
  });
  window.addEventListener("hashchange", async () => {
    navigate({ focus: true });
    if (serverMode && actor && actor.role === route) {
      try {
        await refreshDeclarations();
        render();
      } catch (error) {
        showNotice(handleError(error), true);
      }
    }
  });
  if (actor && !location.hash) history.replaceState(null, "", `#${actor.role}`);
  navigate();
}

initialize();
