// Public read-only lookup. Never forward request headers, cookies or declared values.
export async function onRequestGet({ request }) {
  const code = new URL(request.url).searchParams.get('code') || '';
  const fail = (status, reason) => Response.json({error:'unverified',reason}, {status,headers:{'Cache-Control':'no-store'}});
  if (!/^(?!00)[0-9]{10}$/.test(code)) return fail(400);
  const printed = code.match(/../g).join('/');
  let stage = 'connect';
  const unavailable = () => fail(502, stage);
  try {
    const source = await fetch('https://customs.gov.eg/Services/TrfDetails?trfNumber='+printed+'&trfType=1', {
      method:'POST', redirect:'error', body:new Uint8Array(0), headers:{'Content-Type':'application/x-www-form-urlencoded'},
      signal: AbortSignal.timeout?.(12000)
    });
    if (!source.ok) return fail(502,'upstream-'+source.status);
    stage = 'decode';
    const row = await source.json();
    const strings = a => Array.isArray(a) && a.every(s => typeof s === 'string' && s.length <= 8000);
    if (row?.Number !== printed || typeof row.Desc !== 'string' || !row.Desc.trim() ||
        !strings(row.Taxes) || !row.Taxes.length || !strings(row.Instructions)) return fail(422);
    return Response.json({code, description:row.Desc, taxes:row.Taxes, instructions:row.Instructions,
      retrieved:new Date().toISOString()}, {headers:{'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
  } catch { return unavailable(); }
}
