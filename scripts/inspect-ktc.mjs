// One-off: fetch KTC player pool + histories with the page's cookies
const UA = 'Mozilla/5.0 (personal dynasty trade-finder)';
const page = await fetch('https://keeptradecut.com/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2', { headers: { 'User-Agent': UA } });
const html = await page.text();
const cookies = (page.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).join('; ');
console.log('cookies:', cookies.replace(/=([^;]{6})[^;]*/g, '=$1…'));
const pv = (html.match(/playersVersion\s*=\s*'([^']+)'/) || [])[1], hv = (html.match(/historiesVersion\s*=\s*'([^']+)'/) || [])[1];
const H = { 'User-Agent': UA, Cookie: cookies, Referer: 'https://keeptradecut.com/dynasty-rankings', Accept: 'application/json' };
for (const u of [`/dynasty-rankings/player-pool?v=${encodeURIComponent(pv)}&sr=2`, `/dynasty-rankings/histories?v=${encodeURIComponent(hv)}&sr=2`]) {
  const r = await fetch('https://keeptradecut.com' + u, { headers: H });
  const t = await r.text();
  console.log('GET', u.split('?')[0], r.status, t.length);
  try { const j = JSON.parse(t); const a = Array.isArray(j) ? j : Object.values(j).find(Array.isArray) || j;
    console.log('  type', Array.isArray(j) ? 'array ' + j.length : 'object keys ' + Object.keys(j).slice(0, 10).join(','));
    const first = Array.isArray(a) ? a[0] : a[Object.keys(a)[0]];
    console.log('  first:', JSON.stringify(first).slice(0, 700)); } catch { console.log('  body:', t.slice(0, 300)); }
}
