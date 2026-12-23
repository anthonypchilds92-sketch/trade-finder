// One-off: work out how KTC's page loads its player pool now
const UA = 'Mozilla/5.0 (personal dynasty trade-finder)';
const html = await (await fetch('https://keeptradecut.com/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2', { headers: { 'User-Agent': UA } })).text();
const dc = (html.match(/<script[^>]+src=["']([^"']*dataCache[^"']*)["']/) || [])[1];
const js = await (await fetch(new URL(dc, 'https://keeptradecut.com').href, { headers: { 'User-Agent': UA } })).text();
console.log('===== dataCache.js (code lines) =====');
console.log(js.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n').slice(0, 7000));
console.log('===== page globals mentioning data/cache/pool/history =====');
for (const m of html.matchAll(/(window\.[A-Za-z_$][\w$]*|var\s+[A-Za-z_$][\w$]*|const\s+[A-Za-z_$][\w$]*)\s*=\s*([^;\n]{0,300})/g))
  if (/data|cache|pool|histor|player|version|url/i.test(m[0])) console.log(m[0].slice(0, 400));
