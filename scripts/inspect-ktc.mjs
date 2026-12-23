// One-off: find KTC's player-pool URL and the page's dataset versions
const UA = 'Mozilla/5.0 (personal dynasty trade-finder)';
const html = await (await fetch('https://keeptradecut.com/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2', { headers: { 'User-Agent': UA } })).text();
const site = (html.match(/<script[^>]+src=["']([^"']*site\.min\.js[^"']*)["']/) || [])[1];
const js = await (await fetch(new URL(site, 'https://keeptradecut.com').href, { headers: { 'User-Agent': UA } })).text();
let i = 0, n = 0;
while ((i = js.indexOf('ktcFetchVersionedData(', i)) !== -1 && n < 8) { console.log('CALL:', js.slice(Math.max(0, i - 250), i + 350).replace(/\s+/g, ' ')); i += 20; n++; }
for (const k of ['PLAYERS_VERSION', 'Version', 'version']) {
  let j = 0, c = 0; while ((j = html.indexOf(k, j)) !== -1 && c < 6) { console.log('PAGE', k, ':', html.slice(Math.max(0, j - 120), j + 160).replace(/\s+/g, ' ')); j += k.length; c++; }
}
