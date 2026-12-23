// Reads KeepTradeCut's dynasty values once a day and saves them keyed by Sleeper ID, plus KTC's own value
// history (so 30-day trends and dip lengths are real). Unofficial: KTC's site loads its data from a
// "player pool" and a "histories" feed; if either changes, this step fails and the previous values are kept.
import { readFile, writeFile } from 'node:fs/promises';

const UA = 'Mozilla/5.0 (personal dynasty trade-finder; one read per day)';
const BASE = 'https://keeptradecut.com';
const page = await fetch(`${BASE}/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2`, { headers: { 'User-Agent': UA } });
const html = await page.text();
const cookies = (page.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).join('; ');
const pv = (html.match(/playersVersion\s*=\s*'([^']+)'/) || [])[1];
const hv = (html.match(/historiesVersion\s*=\s*'([^']+)'/) || [])[1];
const H = { 'User-Agent': UA, Cookie: cookies, Referer: `${BASE}/dynasty-rankings`, Accept: 'application/json' };
const getJ = async path => { const r = await fetch(BASE + path, { headers: H }); if (!r.ok) throw new Error(`${path.split('?')[0]} → ${r.status}`); return r.json(); };

const arr = await getJ(`/dynasty-rankings/player-pool?v=${encodeURIComponent(pv || '')}&sr=2`);
if (!Array.isArray(arr) || arr.length < 200) throw new Error(`only ${arr?.length} players in KTC's pool; keeping the previous saved values`);
let histories = [];
try { histories = await getJ(`/dynasty-rankings/histories?v=${encodeURIComponent(hv || '')}&sr=2`); } catch (e) { console.log('histories unavailable:', e.message); }

// Name matching against Sleeper IDs (FantasyCalc gives names + Sleeper IDs; Sleeper's player list covers the rest)
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, '').replace(/[^a-z]/g, '');
const fc = await (await fetch('https://api.fantasycalc.com/values/current?isDynasty=true&numQbs=2&numTeams=10&ppr=0.5')).json();
const sleeper = await (await fetch('https://api.sleeper.app/v1/players/nfl')).json();
const byKey = new Map(), byName = new Map();
const add = (name, pos, id) => { const k = norm(name) + '|' + pos; if (!byKey.has(k)) byKey.set(k, String(id)); };
for (const r of fc) if (r.player?.sleeperId) { add(r.player.name, r.player.position, r.player.sleeperId); byName.set(norm(r.player.name), String(r.player.sleeperId)); }
for (const [id, p] of Object.entries(sleeper)) if (p.active && ['QB', 'RB', 'WR', 'TE'].includes(p.position)) add(p.full_name || `${p.first_name} ${p.last_name}`, p.position, id);

const isPick = p => p.position === 'RDP' || (/\b20\d\d\b/.test(p.playerName) && /(1st|2nd|3rd|4th|round|pick)/i.test(p.playerName));
const pickKey = name => { const y = (name.match(/\b(20\d\d)\b/) || [])[1], r = (name.match(/(\d)(?:st|nd|rd|th)\b/i) || [])[1]; return y && r ? `pick:${y}:${r}` : null; };
const values = {}, picks = [], unmatched = [], idOf = new Map(); // KTC playerID -> sleeper id or pick key
for (const p of arr) {
  const sf = p.superflexValues || {}, one = p.oneQBValues || {};
  const v = sf.value ?? p.value;
  if (isPick(p)) { picks.push({ name: p.playerName, value: v }); const k = pickKey(p.playerName); if (k) idOf.set(p.playerID, k); continue; }
  const id = byKey.get(norm(p.playerName) + '|' + p.position) || byName.get(norm(p.playerName));
  if (!id) { unmatched.push(p.playerName); continue; }
  values[id] = { v, tep: sf.tep?.value ?? null, oneQB: one.value ?? null, name: p.playerName, dy: p.draftYear ?? null, dr: p.pickRound ?? null, dp: p.pickNum ?? null };
  idOf.set(p.playerID, id);
}
const today = new Date().toISOString().slice(0, 10);
await writeFile('data/ktc.json', JSON.stringify({ date: today, count: Object.keys(values).length, values, picks, unmatched }));

// History: start from what we've saved, then fill in from KTC's own superflex value history
let hist = { dates: [], values: {} };
try { hist = JSON.parse(await readFile('data/history-ktc.json', 'utf8')); } catch {}
const byDate = new Map(); // date -> Map(key -> [values]) (picks average across early/mid/late)
const put = (d, k, v) => { if (!byDate.has(d)) byDate.set(d, new Map()); const m = byDate.get(d); if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
hist.dates.forEach((d, i) => { for (const [k, vals] of Object.entries(hist.values)) if (vals[i] != null) put(d, k, vals[i]); });
let filled = 0;
for (const h of Array.isArray(histories) ? histories : []) {
  const key = idOf.get(h.playerID); if (!key) continue;
  for (const s of h.superflex?.valueHistory || h.superflexValues?.valueHistory || []) {
    const str = String(s); if (str.length < 7) continue;
    const d = `20${str.slice(0, 2)}-${str.slice(2, 4)}-${str.slice(4, 6)}`, v = +str.slice(6);
    if (!byDate.has(d) || !byDate.get(d).has(key)) { put(d, key, v); filled++; }
  }
}
for (const [id, x] of Object.entries(values)) put(today, id, x.v);
for (const pk of picks) { const k = pickKey(pk.name); if (k) put(today, k, pk.value); }
const cutoff = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
const dates = [...byDate.keys()].filter(d => d >= cutoff).sort();
const keys = new Set(); for (const d of dates) for (const k of byDate.get(d).keys()) keys.add(k);
const out = { dates, values: {} };
for (const k of keys) out.values[k] = dates.map(d => { const a = byDate.get(d).get(k); return a ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null; });
await writeFile('data/history-ktc.json', JSON.stringify(out));
console.log(`KTC: ${arr.length} entries, ${Object.keys(values).length} matched, ${picks.length} picks, ${unmatched.length} unmatched (${unmatched.slice(0, 8).join(', ')}); history ${dates.length} days (${dates[0]}–${dates[dates.length - 1]}), ${filled} points filled from KTC`);
