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
    $("scope").textContent = t(
      `آخر مطابقة مع استعلام مصلحة الجمارك المصرية بتاريخ ${rows[0].observedOn}. العينة تشمل خمسة بنود فقط. التقدير للرسم الأساسي على القيمة الجمركية بالجنيه، ولا يشمل القيمة المضافة أو رسوم التنمية أو أي مبالغ إضافية. راجع شروط المنشأ والتعديلات قبل الاستخدام.`,
      `Five sample lines checked against Egyptian Customs on ${rows[0].observedOn}. Estimates cover basic duty on the customs value in EGP only. VAT, development levies and other charges are excluded. Check origin conditions and amendments before use.`);
    $("lookupLabel").textContent = t("استعلم عن أي بند مصري من ١٠ أرقام", "Look up a ten-digit Egyptian tariff line");
    $("lookupButton").textContent = t("استعلم عن البند لدى الجمارك", "Check with Egyptian Customs");
    $("lookupResult").replaceChildren();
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
  $("lookup").addEventListener("input", () => $("lookupResult").replaceChildren());
  $("lookup").addEventListener("submit", event => {
    event.preventDefault();
    const code = $("lookupCode").value.replace(/[٠-٩]/g, x => x.charCodeAt(0)-1632)
      .replace(/[۰-۹]/g, x => x.charCodeAt(0)-1776).replace(/[ .\/]/g, "");
    const result = $("lookupResult");
    result.replaceChildren();
    if (!/^[0-9]{10}$/.test(code) || code.startsWith("00")) {
      result.textContent = t("اكتب عشرة أرقام بما فيها الأصفار الأولى.", "Enter ten digits, including any leading zeros.");
      return;
    }
    const link = document.createElement("a");
    link.href = "https://customs.gov.eg/Services/Tarif?type=1&chapterId=" + Number(code.slice(0,2)) + "&textSearch=" + code.match(/../g).join("/");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = t("البحث في موقع الجمارك عن ", "Search Egyptian Customs for ") + code + " ↗";
    const status = document.createElement("p");
    result.append(link, status);
    status.textContent = t("جارٍ الاستعلام…", "Looking up the tariff line…");
    fetch("/api/tariff?code=" + code, {credentials:"omit", signal:AbortSignal.timeout?.(16000)})
      .catch(() => ({status:502}))
      .then(async response => {
        if (response.status === 502 && rows.some(row => row.code === code)) {
          const archive = await fetch("reviewed-lines.json", {credentials:"omit"});
          if (!archive.ok) throw Error();
          const record = (await archive.json())[code];
          if (record?.Number !== code.match(/../g).join("/")) throw Error();
          return {code, description:record.Desc, taxes:record.Taxes, instructions:record.Instructions, snapshot:true};
        }
        if (!response.ok) throw Error();
        return response.json();
      }).then(data => {

        if (data.code !== code || !data.taxes?.length || !Array.isArray(data.instructions)) throw Error();
        if (!status.isConnected) return;
        const section = document.createElement("section");
        section.dir = "rtl";
        section.lang = "ar";
        const add = (type, text) => {
          const el = document.createElement(type);
          el.textContent = text;
          section.append(el);
          return el;
        };
        add("h2", data.description);
        for (const tax of data.taxes) add("p", tax);
        if (data.instructions.length) {
          const details = add("details", "");
          const summary = document.createElement("summary");
          summary.textContent = "التعليمات والشروط (" + data.instructions.length + ")";
          details.append(summary);
          for (const note of data.instructions) {
            const p = document.createElement("p");
            p.textContent = note;
            details.append(p);
          }
        }
        status.textContent = data.snapshot ? t(
          "الاتصال المباشر غير متاح. هذه نسخة محفوظة للمراجعة فقط بتاريخ ",
          "Live lookup unavailable. Archived reference only, checked on ") + rows.find(row => row.code === code).observedOn : t("نص مصلحة الجمارك وقت الاستعلام. راجع الشروط قبل الاستخدام. هذا ليس طلب سداد أو ربطًا رسميًا. ",
          "Egyptian Customs text in Arabic at lookup time. Check conditions. No payment or official integration. ") +
          new Date(data.retrieved).toLocaleString(en ? "en-EG" : "ar-EG");
        result.append(section);
      }).catch(() => {
        status.textContent = t("تعذر تأكيد تفاصيل البند. استخدم الرابط الرسمي أعلاه. لا تفترض الإعفاء.",
          "Details unavailable. Use the official link above. No exemption is implied.");
      });
  });
  $("quoteForm").addEventListener("submit", calculate);
  $("quoteForm").addEventListener("input", () => { $("result").hidden = true; });
  $("lang").addEventListener("click", () => { en = !en; render(); });
  render();
})();
