(function (root) {
  "use strict";

  const ports = ["ميناء بورسعيد", "ميناء الإسكندرية", "ميناء العين السخنة", "ميناء دمياط", "مطار القاهرة", "آخر"];
  const demoPatterns = {
    "090121": /(?:بن|قهوه) (?:محمص|محمصه)|roasted coffee/i,
    "610910": /(?:قمصان|قميص|تي شيرت(?:ات)?) قطني[ه]?(?: محبوك[ه]?)?|cotton (?:knit )?(?:t-shirts?|shirts?)/i,
    "481910": /(?:عبوات|صناديق|علب|كرتون(?:ات)?) (?:من )?(?:ورق )?(?:مقوي|مموج|كرتوني[ه]?)|(?:corrugated )?cardboard (?:boxes|box|cartons?)/i,
    "847130": /(?:حاسوب|كمبيوتر) (?:محمول[ه]?|محموله)|(?:اجهزه )?حاسوب محموله|لابتوب|لاب توب|\blaptops?\b|\bnotebook computers?\b/i,
    "854143": /(?:الواح|لوح) (?:خلايا )?شمسي[ه]?|\bsolar (?:panels?|modules?)\b/i,
    "870899": /(?:اجزاء|قطع غيار|مستلزمات) (?:و(?:مستلزمات|قطع غيار) )?(?:السيارات|سيارات|مركبات)|\b(?:vehicle|car|automotive) (?:spare )?parts\b/i
  };
  const labelPattern = /(?:^|[\s،,؛;])(?:و)?(بلد\s+(?:المنشأ|المنشا)|المنشأ|المنشا|origin|قيمة\s+الفاتورة|الفاتورة|invoice(?:\s+value)?|الكمية|كمية|quantity|qty|تكلفة\s+الشحن|الشحن|شحن|freight|shipping|التأمين|تأمين|insurance|المنفذ|منفذ|port|رقم\s+البند|بند\s+التعريفة|البند|رمز\s+التعريفة|hs(?:\s+code)?|وصف\s+السلعة|السلعة|الصنف|product|description|نوع\s+المعاملة|direction)\s*[:=]\s*/giu;
  const portNames = {
    "ميناء بورسعيد": /بور\s*سعيد|port said/i,
    "ميناء الإسكندرية": /الاسكندري[هة]|alexandria/i,
    "ميناء العين السخنة": /العين السخن[هة]|ain sokhna/i,
    "ميناء دمياط": /دمياط|damietta/i,
    "مطار القاهرة": /مطار القاهر[هة]|cairo airport/i
  };
  const countryNames = /(?:من(?:ش(?:أ|ا|إ)(?:ها)?)?|from)\s+(البرازيل|ألمانيا|المانيا|الصين|الهند|تركيا|فيتنام|مصر|اليابان|كوريا الجنوبية|المغرب|السعودية|الولايات المتحدة|إيطاليا|ايطاليا|فرنسا|كندا|المملكة المتحدة|المكسيك|جنوب أفريقيا|تايوان|Brazil|Germany|China|India|Turkey|Vietnam|Egypt|Japan|South Korea|Morocco|Saudi Arabia|United States|Italy|France|Canada|United Kingdom|Mexico|South Africa|Taiwan)(?=$|[\s،,؛;.!])/iu;
  const amountPattern = "[0-9][0-9,٬]*(?:[.٫][0-9]{1,2})?";
  const egpPattern = "(?:جنيه(?:ا|ًا)?(?: مصر(?:ي|يا|يًا))?|ج\\s*\\.\\s*م\\.?|EGP)";

  function digits(text) {
    return String(text ?? "").replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15))
      .replace(/٫/g, ".");
  }

  function normalizeCode(value) {
    return digits(value).replace(/[.\s-]/g, "");
  }

  function matchText(text) {
    return String(text ?? "").toLowerCase().normalize("NFC").replace(/[\u064b-\u065f\u0670ـ]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
  }

  function direction(text) {
    const normalized = matchText(text);
    const importing = /(?:^|[\s:،,])(?:استيراد|وارد(?:ات)?|import)(?=$|[\s:،,])/i.test(normalized);
    const exporting = /(?:^|[\s:،,])(?:تصدير|صادر(?:ات)?|export)(?=$|[\s:،,])/i.test(normalized);
    return importing === exporting ? "" : importing ? "import" : "export";
  }

  function safeReference(text) {
    try {
      const url = new URL(text);
      return url.protocol === "https:" && !url.username && !url.password && url.href.length <= 300 ? url.href : "";
    } catch {
      return "";
    }
  }

  function parseNumber(text, { currency = false } = {}) {
    const normalized = digits(text).trim();
    const plain = new RegExp(`^(${amountPattern})${currency ? `(?:\\s*${egpPattern})?` : ""}$`, "iu");
    const prefixed = new RegExp(`^${egpPattern}\\s*(${amountPattern})$`, "iu");
    const amount = normalized.match(plain)?.[1] ?? (currency ? normalized.match(prefixed)?.[1] : undefined);
    if (!amount || (/[٬,]/.test(amount) && !/^\d{1,3}(?:[٬,]\d{3})+(?:\.\d{1,2})?$/.test(amount))) return "";
    return amount.replace(/[,٬]/g, "");
  }

  function setField(fields, key, value) {
    if (value && !fields[key]) fields[key] = value;
  }

  function monetaryPhrase(text, label) {
    const pattern = new RegExp(`(?:^|[\\s،,])(?:${label})\\s+(${amountPattern}\\s*${egpPattern})(?=$|[\\s،,؛;.])`, "iu");
    return parseNumber(text.match(pattern)?.[1], { currency: true });
  }

  function labeledFields(text, fields) {
    const labels = [...text.matchAll(labelPattern)];
    labels.forEach((label, index) => {
      const end = labels[index + 1]?.index ?? text.length;
      const value = text.slice(label.index + label[0].length, end)
        .split(/[\n؛;،]|,\s/u)[0].trim();
      const key = matchText(label[1]);
      if (/^(بلد |origin|المنشا)/.test(key)) setField(fields, "origin", value.slice(0, 80));
      else if (/الفاتوره|^invoice/.test(key)) setField(fields, "value", parseNumber(value, { currency: true }));
      else if (/كميه|^quantity$|^qty$/.test(key)) setField(fields, "quantity", digits(value).match(/^\d+(?=$|\s)/)?.[0]);
      else if (/شحن|^freight$|^shipping$/.test(key)) setField(fields, "freight", parseNumber(value, { currency: true }));
      else if (/تامين|^insurance$/.test(key)) setField(fields, "insurance", parseNumber(value, { currency: true }));
      else if (/منفذ|^port$/.test(key)) setField(fields, "port", Object.keys(portNames).find(port => portNames[port].test(matchText(value))));
      else if (/بند|تعريفه|^hs/.test(key)) {
        const code = normalizeCode(value);
        if (/^\d{6,12}$/.test(code)) setField(fields, "code", code);
      } else if (/^نوع المعامله$|^direction$/.test(key)) setField(fields, "direction", direction(value));
      else setField(fields, "product", value.slice(0, 140));
    });
    return labels[0]?.index ?? text.length;
  }

  function classify(product, tariffs, code = "") {
    const description = matchText(product);
    const matching = tariffs.filter(row => row.kind === "demo" && (code ? row.code === code : (
      description && (
        description === matchText(row.label) || demoPatterns[row.code]?.test(description)
      )
    )));
    if (matching.length !== 1) return null;
    const { code: match, label } = matching[0];
    return { code: match, label, source: code ? "provided" : "suggested" };
  }

  function analyze(source, tariffs = [], image = false) {
    const raw = String(source ?? "").trim();
    const fields = {};
    const issues = [];
    const web = raw.match(/https?:\/\/[^\s<>"،؛]+/iu)?.[0]?.replace(/[.,;!?)]*$/u, "") ?? "";
    const description = web ? raw.replace(web, "").replace(/^[\s،,؛;]+|[\s،,؛;]+$/g, "") : raw;
    const invalidLink = !web && /^(?:\w+:\/\/|www\.|https?:|data:|javascript:)/i.test(raw);
    const kind = description && !invalidLink ? "text" : web || invalidLink ? "link" : image ? "image" : "empty";
    if (web || invalidLink) {
      setField(fields, "reference", safeReference(web));
      if (!fields.reference) issues.push("invalid_link");
    }
    if (kind === "text") {
      const firstLabel = labeledFields(description, fields);
      const normalized = digits(description);
      const leading = description.slice(0, firstLabel).split(/[\n؛;،]|,\s/u)[0].trim()
        .replace(/^(?:استيراد|تصدير|import|export)\s+/iu, "");
      const product = leading.split(/(?:\s+(?:بالكمية|بكمية|بقيمة|بقيمة فاتورة|عبر|من|from|with)\s+)|\s+\d[\d٬,.]*\s*(?:جنيه|EGP)/iu)[0]
        .replace(/^[٠-٩۰-۹\d]+\s*(?:(?:قطعة|قطع|وحدة|وحدات|جهاز|أجهزة|items?|units?)\s+(?:من\s+)?)?/iu, "").trim();
      if (/\p{L}/u.test(product)) setField(fields, "product", product.slice(0, 140));
      setField(fields, "direction", direction(description));
      setField(fields, "origin", description.match(countryNames)?.[1]);
      setField(fields, "quantity", normalized.match(/(?:^|[\s،,])(?:ب?كمية\s+|(?:quantity|qty)\s+)(\d+)(?=$|[\s،,؛;])/iu)?.[1]
        ?? normalized.match(/(?:^|[\s،,])(\d+)\s*(?:قطعة|قطع|وحدة|وحدات|جهاز|أجهزة|items?|units?)(?=$|[\s،,؛;])/iu)?.[1]);
      setField(fields, "value", monetaryPhrase(normalized, "بقيمة|قيمة الفاتورة|invoice(?: value)?|price"));
      setField(fields, "freight", monetaryPhrase(normalized, "تكلفة الشحن|الشحن|freight|shipping"));
      setField(fields, "insurance", monetaryPhrase(normalized, "تكلفة التأمين|التأمين|insurance"));
      const port = matchText(description).match(/(?:^|\s)(?:عبر|في ميناء|في مطار|ميناء|مطار|via)\s+([^،,؛;]+)/iu)?.[0];
      if (port) setField(fields, "port", Object.keys(portNames).find(name => portNames[name].test(port)));
      const code = normalized.match(/(?:^|\s)(?:HS(?:\s+code)?|بند(?:\s+التعريفة)?)\s+([0-9][0-9. -]{4,15}[0-9])(?=$|[\s،,؛;])/iu)?.[1]?.replace(/[. -]/g, "");
      if (code && /^\d{6,12}$/.test(code)) setField(fields, "code", code);
    }
    const classification = classify(fields.product, tariffs, fields.code);
    if (classification?.source === "suggested") fields.code = classification.code;
    return { kind, fields, classification, issues };
  }

  root.CustomsIntake = { analyze, classify, normalizeCode, safeReference, ports };
})(globalThis);
