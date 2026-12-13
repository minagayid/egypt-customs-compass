(() => {
  "use strict";
  const btn = document.querySelector("#uk-lookup");
  const out = document.querySelector("#uk-result");
  if (!btn || !out) return;
  const code = "0901110000";
  const endpoint = "https://www.trade-tariff.service.gov.uk/uk/api/v2/commodities/" + code;
  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    out.textContent = "جاري استرجاع الوصف من المصدر البريطاني الرسمي…";
    try {
      const r = await fetch(endpoint, {
        credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
        headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000)
      });
      if (!r.ok || !/^application\/(?:[\w.-]+\+)?json\b/i.test(r.headers.get("content-type") || "")) throw Error("invalid response");
      const payload = await r.json();
      const item = payload?.data;
      const v = item?.attributes;
      if (item?.type !== "commodity" || v?.goods_nomenclature_item_id !== code || typeof v?.description !== "string" || !v.description.trim() || v.description.length > 150 || /[<>]/.test(v.description)) throw Error("invalid identity");
      out.textContent = code + " — " + v.description + ". وصف من HMRC فقط، من غير رسوم أو تصنيف لشحنة.";
    } catch {
      out.textContent = "المصدر المباشر مش متاح دلوقتي. افتح HMRC من اللينك الرسمي أو استخدم اللقطة المؤرخة كمرجع فقط.";
    } finally { btn.disabled = false; }
  });
})();
