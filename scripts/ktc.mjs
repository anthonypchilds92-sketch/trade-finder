// Reads KeepTradeCut's public dynasty rankings once a day and saves values keyed by Sleeper ID,
// so the site can use KTC values (browsers can't read KTC directly). Unofficial: if KTC changes its
// page, this step fails quietly and the site keeps using FantasyCalc.
import { readFile, writeFile } from 'node:fs/promises';

const UA = 'Mozilla/5.0 (personal dynasty trade-finder; one request per day)';
const res = await fetch('https://keeptradecut.com/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2', { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
const html = await res.text();
const m = html.match(/<script[^>]*id=["']ktc-players["'][^>]*>([\s\S]*?)<\/script>/) || html.match(/(?:var|let|const)\s+playersArray\s*=\s*(\[[\s\S]*?\]);\s*\n/) || [null, '[]'];
if (!m) {
  console.log('status', res.status, 'length', html.length);
  console.log('title', (html.match(/<title>([^<]*)/) || [])[1]);
  for (const key of ['playersArray', 'superflexValues', 'oneQBValues', 'cf-chl', 'challenge', '__NEXT_DATA__']) {
    const i = html.indexOf(key); console.log(key, i, i >= 0 ? JSON.stringify(html.slice(Math.max(0, i - 80), i + 160)) : '');
  }
  throw new Error('KTC playersArray not found (page format changed?)');
}
let parsed = JSON.parse(m[1]);
console.log('ktc-players type:', Array.isArray(parsed) ? 'array ' + parsed.length : typeof parsed, Array.isArray(parsed) ? JSON.stringify(parsed[0] || null).slice(0, 600) : JSON.stringify(Object.keys(parsed || {})).slice(0, 300));
// Accept the list directly, or the first array found inside an object
const findArr = o => Array.isArray(o) ? o : o && typeof o === 'object' ? Object.values(o).map(findArr).find(x => x && x.length) : null;
let arr = (Array.isArray(parsed) && parsed.length ? parsed : findArr(parsed)) || [];
// KTC sometimes moves the player list: parse every array of player objects on the page and keep the largest
const arrayAt = (start, text = html) => {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') { depth--; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; } } }
  }
  return null;
};
if (arr.length < 100) {
  const re = /\[\s*\{"playerName"/g; let mm, bestArr = arr;
  while ((mm = re.exec(html))) { const a2 = arrayAt(mm.index); if (a2 && a2.length > bestArr.length) bestArr = a2; }
  arr = bestArr;
}
// The full list now loads from a separate data script on KTC's site
if (arr.length < 200) {
  const dc = (html.match(/<script[^>]+src=["']([^"']*dataCache[^"']*)["']/) || [])[1];
  if (dc) {
    const js = await (await fetch(new URL(dc, 'https://keeptradecut.com').href, { headers: { 'User-Agent': UA } })).text();
    console.log('dataCache.js length', js.length);
    const re2 = /\[\s*\{"playerName"/g; let m2;
    while ((m2 = re2.exec(js))) { const a3 = arrayAt(m2.index, js); if (a3 && a3.length > arr.length) arr = a3; }
    if (arr.length < 200) console.log('dataCache sample:', JSON.stringify(js.slice(0, 400)));
  }
}
console.log('player lists on page:', (html.match(/\[\s*\{"playerName"/g) || []).length);
if (arr.length < 200) {
  // Diagnostics: where might the full rankings come from now?
  const urls = [...new Set([...html.matchAll(/["'`](\/[^"'`\s]*(?:api|ranking|players|values)[^"'`\s]*)["'`]/gi)].map(x => x[1]))].slice(0, 40);
  console.log('candidate data URLs:', urls.join(' | '));
  const srcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map(x => x[1]).filter(x => !/google|gtag|ads|cloudflare/i.test(x));
  console.log('scripts:', srcs.join(' | '));
  for (const src of srcs.filter(x => /site|rank|app|main/i.test(x)).slice(0, 3)) {
    try {
      const js = await (await fetch(new URL(src, 'https://keeptradecut.com').href, { headers: { 'User-Agent': UA } })).text();
      const hits = [...new Set([...js.matchAll(/["'`](\/[^"'`\s]{3,80})["'`]/g)].map(x => x[1]).filter(u => /api|rank|player|value|dynasty/i.test(u)))].slice(0, 40);
      console.log('urls in', src, ':', hits.join(' | '));
    } catch (e) { console.log('js fetch failed', src, e.message); }
  }
  throw new Error(`only ${arr.length} players found on the KTC page; keeping the previous saved values`);
}
console.log('players found:', arr.length, arr[0] ? 'keys: ' + Object.keys(arr[0]).join(',') : '');
if (!arr.length) { const i = html.indexOf('superflexValues'); console.log('superflexValues at', i, JSON.stringify(html.slice(Math.max(0, i - 400), i + 200))); throw new Error('no players in KTC data'); }
const sv0 = arr[0].superflexValues || {};
console.log('history sample:', JSON.stringify(sv0.history || null).slice(0, 400), '| len', (sv0.history || []).length);
console.log('tep sample:', JSON.stringify(sv0.tep || null).slice(0, 200));

// Name matching against Sleeper IDs (FantasyCalc gives names + Sleeper IDs; Sleeper's player list covers the rest)
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, '').replace(/[^a-z]/g, '');
const fc = await (await fetch('https://api.fantasycalc.com/values/current?isDynasty=true&numQbs=2&numTeams=10&ppr=0.5')).json();
const sleeper = await (await fetch('https://api.sleeper.app/v1/players/nfl')).json();
const byKey = new Map();
const add = (name, pos, id) => { const k = norm(name) + '|' + pos; if (!byKey.has(k)) byKey.set(k, String(id)); };
const byName = new Map();
for (const r of fc) if (r.player?.sleeperId) { add(r.player.name, r.player.position, r.player.sleeperId); byName.set(norm(r.player.name), String(r.player.sleeperId)); }
for (const [id, p] of Object.entries(sleeper)) if (p.active && ['QB', 'RB', 'WR', 'TE'].includes(p.position)) add(p.full_name || `${p.first_name} ${p.last_name}`, p.position, id);

const values = {}, picks = [], unmatched = [];
for (const p of arr) {
  const sf = p.superflexValues || {}, one = p.oneQBValues || {};
  const v = sf.value ?? p.value;
  const tep = sf.tep?.value ?? null;       // TE-premium variant, when KTC provides it
  if (p.position === 'RDP' || /\b20\d\d\b/.test(p.playerName) && /(1st|2nd|3rd|4th|round|pick)/i.test(p.playerName)) {
    picks.push({ name: p.playerName, value: v }); continue;
  }
  const id = byKey.get(norm(p.playerName) + '|' + p.position) || byName.get(norm(p.playerName));
  if (!id) { unmatched.push(p.playerName); continue; }
  values[id] = { v, tep, oneQB: one.value ?? null, name: p.playerName, dy: p.draftYear ?? null, dr: p.pickRound ?? null, dp: p.pickNum ?? null };
}
const out = { date: new Date().toISOString().slice(0, 10), count: Object.keys(values).length, values, picks, unmatched };
await writeFile('data/ktc.json', JSON.stringify(out));

// Keep a KTC history too, so buy-low dips can be measured on KTC values
let hist = { dates: [], values: {} };
try { hist = JSON.parse(await readFile('data/history-ktc.json', 'utf8')); } catch {}
const today = out.date;
let idx = hist.dates.indexOf(today);
if (idx === -1) { hist.dates.push(today); idx = hist.dates.length - 1; for (const k of Object.keys(hist.values)) hist.values[k].push(null); }
for (const [id, x] of Object.entries(values)) { hist.values[id] ??= new Array(hist.dates.length).fill(null); hist.values[id][idx] = x.v; }
const pickAgg = {};
for (const pk of picks) {
  const y = (pk.name.match(/\b(20\d\d)\b/) || [])[1];
  const rd = (pk.name.match(/(\d)(?:st|nd|rd|th)\b/i) || [])[1];
  if (y && rd) (pickAgg[`pick:${y}:${rd}`] ??= []).push(pk.value);
}
for (const [k, vs] of Object.entries(pickAgg)) { hist.values[k] ??= new Array(hist.dates.length).fill(null); hist.values[k][idx] = Math.round(vs.reduce((a, b) => a + b, 0) / vs.length); }
const cutoff = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
const from = hist.dates.findIndex(d => d >= cutoff);
if (from > 0) { hist.dates = hist.dates.slice(from); for (const k of Object.keys(hist.values)) hist.values[k] = hist.values[k].slice(from); }
await writeFile('data/history-ktc.json', JSON.stringify(hist));
console.log(`KTC: ${arr.length} entries, ${out.count} matched, ${picks.length} picks, ${unmatched.length} unmatched: ${unmatched.slice(0, 15).join(', ')}`);
