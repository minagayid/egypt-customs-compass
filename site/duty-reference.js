(function () {
  "use strict";
  const authority = "https://customs.gov.eg";
  const pdf = {
    2022: "d772d67c-ffad-4b8c-b89e-fcdd188d2064",
    2023: "d74c21ef-7441-499f-9a00-928533ad0c4a",
  };
  function item(code, labelAr, labelEn, ratePercent, year, page, evidenceHash) {
    const printedCode = code.match(/../g).join("/");
    return Object.freeze({
      code, labelAr, labelEn, ratePercent, observedOn: "2026-12-10",
      sourceUrl: authority + "/Services/Tarif?type=1&chapterId=" + Number(code.slice(0, 2)) + "&textSearch=" + printedCode,
      detailsPostUrl: authority + "/Services/TrfDetails?trfNumber=" + printedCode + "&trfType=1",
      gazetteUrl: authority + "/Upload/ECAAdminace/" + pdf[year] + ".pdf#page=" + page,
      gazetteEffectiveFrom: year === 2023 ? "2023-02-28" : "2022-06-07",
      responseSha256: evidenceHash,
    });
  }

  const rows = Object.freeze([
    item("0101210000", "خيول أصيلة للتناسل", "Purebred breeding horses", 5, 2022, 25, "a59cb32c4941cbace18707926d61dfe5f988912cdc98ffad55457453664ba71b"),
    item("0901110000", "بن غير محمص بالكافيين", "Unroasted, non-decaffeinated coffee", 0, 2022, 60, "c2a3c6bfb3e9c349f512916ee2cd09e51bf8289a4f6a9eb80424c332d27e1456"),
    item("0901210000", "بن محمص بالكافيين", "Roasted, non-decaffeinated coffee", 10, 2022, 60, "4405a354b91926b3fe6883e7a3044a001419fbe0bd80683e827ed2f4ab48c62f"),
    item("8524912000", "وحدات عرض من البلورات السائلة، غير الألواح المفتوحة لأصناف البند 85.28", "Other flat-panel display modules (LCD), other than open cells, for goods of heading 85.28", 20, 2023, 5, "a8dacfc213a331d0e932f9f766e0f94e537819f9d6acdeab47019d429d444df2"),
    item("8524922000", "وحدات عرض من الصمامات العضوية الباعثة للضوء، غير الألواح المفتوحة لأصناف البند 85.28", "Other flat-panel display modules (OLED), other than open cells, for goods of heading 85.28", 20, 2023, 5, "741986cd256f3cff5e679e21333e7af638cbd7cacb8c502bc6a6952146fcda9c"),
  ]);

  function quote({ code, customsValue, ordinaryImport } = {}) {
    if (ordinaryImport !== true) return { status: "review", reason: "scope" };
    const row = rows.find((entry) => entry.code === code);
    if (!row) return { status: "review", reason: "code" };
    if (typeof customsValue !== "string" && typeof customsValue !== "number") {
      return { status: "review", reason: "value" };
    }
    const amount = String(customsValue).trim()
      .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
      .replace(/٫/g, ".");
    const parts = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(amount);
    if (!parts) return { status: "review", reason: "value" };
    const piastres = BigInt(parts[1]) * 100n + BigInt((parts[2] || "").padEnd(2, "0"));
    if (piastres === 0n) return { status: "review", reason: "value" };
    const dutyPiastres = (piastres * BigInt(row.ratePercent) + 50n) / 100n;
    return { status: "estimated", ratePercent: row.ratePercent, dutyEGP: Number(dutyPiastres) / 100, row };
  }
  globalThis.CustomsDutyReference = Object.freeze({ rows, quote });
})();
