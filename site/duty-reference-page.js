(() => {
  const $ = (id) => document.getElementById(id);
  const { rows, quote } = globalThis.CustomsDutyReference;
  let en = false;
  const t = (ar, english) => en ? english : ar;

  function render() {
    document.documentElement.lang = en ? "en" : "ar";
    document.documentElement.dir = en ? "ltr" : "rtl";
    $("lang").textContent = en ? "العربية" : "English";
    $("home").textContent = t("العودة للمنصة", "Back to Customs Compass");
    $("title").textContent = t("تقدير ضريبة الوارد", "Estimate Egyptian import duty");
    $("scope").textContent = t("اختر بنداً ورد في عينة البحث في استعلام مصلحة الجمارك يوم 10 ديسمبر 2026 وفقًا لسجل المشروع. التقدير استرشادي وغير ملزم، ويجب مراجعة آخر التعديلات. تعتمد المقارنة على القيمة الجمركية المحددة بالجنيه المصري وتستبعد القيمة المضافة والرسوم الأخرى.", "Illustration only. Check for later changes before use. Compare an established customs value in EGP with a standard import duty observed in the Egyptian Customs Authority lookup on 10 December 2026 and checked against the Gazette. The estimate excludes VAT and other charges.");
    $("codeLabel").textContent = t("البند الجمركي المصري", "Egyptian tariff line");
    $("valueLabel").textContent = t("القيمة الجمركية المعتمدة بالجنيه المصري", "Established customs value in EGP");
    $("ordinaryLabel").textContent = t("أفترض الاستيراد العادي دون معاملة تفضيلية أو إعفاء خاص أو حصة.", "Assume ordinary importation with no preference, special relief or quota.");
    $("calc").textContent = t("احسب ضريبة الوارد", "Calculate import duty");
    const previous = $("code").value;
    $("code").replaceChildren(...rows.map(row => new Option(row.code + " · " + (en ? row.labelEn : row.labelAr), row.code)));
    if (previous) $("code").value = previous;
    $("result").hidden = true;
  }

  function calculate(event) {
    event.preventDefault();
    const result = quote({ code: $("code").value, customsValue: $("amount").value, ordinaryImport: $("ordinary").checked });
    const panel = $("result");
    panel.hidden = false;
    if (result.status === "review") {
      panel.textContent = t("تحتاج هذه الحالة إلى مراجعة. يتطلب التقدير قيمة موجبة وافتراض الاستيراد العادي.", "Review required. This estimate needs a positive customs value and confirmation of ordinary import treatment.");
      return;
    }
    const amount = new Intl.NumberFormat(en ? "en-EG" : "ar-EG", {style:"currency", currency:"EGP"}).format(result.dutyEGP);
    const value = document.createElement("strong");
    value.textContent = t("ضريبة الوارد التقديرية", "Estimated import duty") + " · " + amount;
    const details = document.createElement("p");
    details.textContent = result.row.code + " · " + result.ratePercent + "%";
    const source = document.createElement("a");
    source.href = result.row.sourceUrl;
    source.textContent = t("تفاصيل البند بمصلحة الجمارك", "Official tariff lookup");
    const gazette = document.createElement("a");
    gazette.href = result.row.gazetteUrl;
    gazette.textContent = t("صفحة الجريدة الرسمية", "Gazette page");
    panel.replaceChildren(value, details, source, " · ", gazette);
  }
  $("quoteForm").addEventListener("submit", calculate);
  $("quoteForm").addEventListener("input", () => { $("result").hidden = true; });
  $("lang").addEventListener("click", () => { en = !en; render(); });
  render();
})();
