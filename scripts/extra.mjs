// Saves extra player context the site uses for free-agent "stash" ranking:
// - draft capital (NFL draft year/round/pick) from the open dynastyprocess player-ID database
// - usage trend: snap share and opportunities over the last 3 games vs earlier this season (Sleeper weekly stats)
import { writeFile } from 'node:fs/promises';

const S = 'https://api.sleeper.app/v1';
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };

// Draft capital
const draft = {};
try {
  const csv = await (await get('https://raw.githubusercontent.com/dynastyprocess/data/master/files/db_playerids.csv')).text();
  const [head, ...lines] = csv.trim().split('\n');
  const cols = head.split(',').map(c => c.replace(/"/g, ''));
  const ix = n => cols.indexOf(n);
  const iS = ix('sleeper_id'), iY = ix('draft_year'), iR = ix('draft_round'), iP = ix('draft_pick'), iPos = ix('position');
  const split = l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
  for (const l of lines) {
    const f = split(l), sid = f[iS];
    if (!sid || sid === 'NA' || !['QB', 'RB', 'WR', 'TE'].includes(f[iPos])) continue;
    const y = +f[iY]; if (!y || y < 2016) continue;
    draft[sid] = [y, f[iR] && f[iR] !== 'NA' ? +f[iR] : 0, f[iP] && f[iP] !== 'NA' ? +f[iP] : 0]; // round 0 = undrafted
  }
} catch (e) { console.log('draft capital unavailable:', e.message); }

// Usage trend from weekly stats
const usage = {};
try {
  const state = await (await get(`${S}/state/nfl`)).json();
  const season = state.season, lastWeek = Math.max(1, Math.min(18, (state.week || 1) - 1));
  const weeks = [];
  for (let w = 1; w <= lastWeek; w++) { try { weeks.push(await (await get(`${S}/stats/nfl/regular/${season}/${w}`)).json()); } catch { weeks.push({}); } }
  const ids = new Set(weeks.flatMap(w => Object.keys(w)));
  for (const id of ids) {
    const games = weeks.map(w => w[id]).filter(st => st && (st.off_snp || 0) > 0 && st.tm_off_snp);
    if (games.length < 2) continue;
    const share = st => st.off_snp / st.tm_off_snp, opp = st => (st.rec_tgt || 0) + (st.rush_att || 0) + (st.pass_att || 0) * 0.3;
    const recent = games.slice(-3), early = games.slice(0, -3);
    const avg = (a, f) => a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : null;
    usage[id] = [+(avg(recent, share) ?? 0).toFixed(2), early.length ? +avg(early, share).toFixed(2) : null, +(avg(recent, opp) ?? 0).toFixed(1), early.length ? +avg(early, opp).toFixed(1) : null];
  }
} catch (e) { console.log('usage trends unavailable:', e.message); }

await writeFile('data/extra.json', JSON.stringify({ date: new Date().toISOString().slice(0, 10), draft, usage }));
console.log(`extra: draft capital for ${Object.keys(draft).length} players, usage trends for ${Object.keys(usage).length}`);
