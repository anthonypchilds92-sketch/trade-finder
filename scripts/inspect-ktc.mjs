// One-off: read ktcFetchPlayerPool and test the pool + histories endpoints
const UA = 'Mozilla/5.0 (personal dynasty trade-finder)';
const html = await (await fetch('https://keeptradecut.com/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2', { headers: { 'User-Agent': UA } })).text();
const dcUrl = (html.match(/<script[^>]+src=["']([^"']*dataCache[^"']*)["']/) || [])[1];
const dc = await (await fetch(new URL(dcUrl, 'https://keeptradecut.com').href, { headers: { 'User-Agent': UA } })).text();
const i = dc.indexOf('function ktcFetchPlayerPool');
console.log('DEF:', dc.slice(i, i + 1800).replace(/\s+/g, ' '));
const pv = (html.match(/playersVersion\s*=\s*'([^']+)'/) || [])[1], hv = (html.match(/historiesVersion\s*=\s*'([^']+)'/) || [])[1];
console.log('versions', pv, hv);
for (const u of [`/dynasty-rankings/histories?v=${hv}&sr=2`]) {
  const r = await fetch('https://keeptradecut.com' + u, { headers: { 'User-Agent': UA } });
  const t = await r.text(); console.log('GET', u, r.status, t.length, t.slice(0, 300));
}
