// One-off: consolidation trades with Brock and Roll Star for Pollard / Kelce / Kittle
import { readFile } from 'node:fs/promises';
const html = await readFile('index.html', 'utf8');
const module = { exports: {} }; new Function('module', html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0])(module);
const E = module.exports, L = '1312072052827521024', S = 'https://api.sleeper.app/v1';
const get = async u => (await fetch(u)).json();
const league = await get(`${S}/league/${L}`);
const [users, rosters, fc, sp, stats, tp] = await Promise.all([get(`${S}/league/${L}/users`), get(`${S}/league/${L}/rosters`),
  get('https://api.fantasycalc.com/values/current?isDynasty=true&numQbs=2&numTeams=10&ppr=0.5'), get(`${S}/players/nfl`), get(`${S}/stats/nfl/regular/${league.season}`), get(`${S}/league/${L}/traded_picks`)]);
const rd = f => readFile(f, 'utf8').then(JSON.parse).catch(() => null);
const [ktc, historyKtc, extra] = await Promise.all([rd('data/ktc.json'), rd('data/history-ktc.json'), rd('data/extra.json')]);
const m = E.buildModel(E.applyValues({ league, users, rosters, fc, sleeperPlayers: sp, stats, tradedPicks: tp, myUsername: 'childsy14', ktc, historyKtc, extra }, 'ktc'), { strategy: {}, marks: {} });
const brock = m.teams.find(t => /brock/i.test(t.name));
console.log('BROCK:', brock.name, `${brock.wins}-${brock.losses}`, 'strategy', brock.strategy, '| roster', brock.players.length, '| limit info: bench', league.roster_positions.filter(x => x === 'BN').length, 'taxi', league.settings.taxi_slots);
const show = p => `${p.name} (${p.pos} ${Math.floor(p.age)}, KTC ${Math.round(p.value)}, 2yr ${Math.round(p.future)}, proj ${p.projPpg?.toFixed(1) ?? '-'}/g${p.injury ? ', ' + p.injury : ''})`;
const targets = brock.players.filter(p => /Pollard|Kelce|Kittle/.test(p.name));
console.log('TARGETS:', targets.map(show).join(' | '));
const posCount = pos => brock.players.filter(p => p.pos === pos).sort((a, b) => b.value - a.value).slice(0, 6).map(p => `${p.name.split(' ').pop()} ${Math.round(p.value)}`).join(', ');
for (const pos of ['QB', 'RB', 'WR', 'TE']) console.log(`BROCK ${pos}:`, posCount(pos));
console.log('BROCK picks:', brock.assets.filter(a => a.kind === 'pick').map(a => a.name).join(', '));
const me = m.me;
console.log(`\nME: roster ${me.players.length} players, taxi ${me.taxiIds.length}`);
// My depth: pieces I'd plausibly cut this summer (not taxi-eligible, not young core)
const pool = me.players.filter(p => !p.taxiNext && !(p.ageMult >= 1 && p.value >= 1500) && p.value >= 150 && p.value <= 3500)
  .sort((a, b) => a.future - b.future);
console.log('MY DEPTH POOL:', pool.map(p => `${p.name} (${p.pos} ${Math.floor(p.age)}, ${Math.round(p.value)})`).join(' | '));
const combos = (arr, k) => { const out = []; const rec = (i, cur) => { if (cur.length && cur.length <= k) out.push(cur.slice()); if (cur.length === k) return; for (let j = i; j < arr.length; j++) { cur.push(arr[j]); rec(j + 1, cur); cur.pop(); } }; rec(0, []); return out; };
const sets = combos(pool.slice(0, 16), 3).filter(G => G.length >= 2);
for (const t of targets) {
  const res = [];
  for (const G of sets) {
    const k = E.ktcCompare(G, [t]); const diff = (k.b - k.a) / Math.max(k.a, k.b); // + = I receive more
    if (diff < -0.12 || diff > 0.05) continue; // I pay fair-to-slightly-over
    const myFutGive = G.reduce((s, p) => s + p.future, 0);
    res.push({ G, diff, k, spots: G.length - 1, myFutGive });
  }
  res.sort((a, b) => (b.spots - a.spots) || (a.myFutGive - b.myFutGive) || (Math.abs(a.diff) - Math.abs(b.diff)));
  console.log(`\n== ${show(t)}`);
  for (const r of res.slice(0, 4)) console.log(`  give ${r.G.map(p => `${p.name} (${p.pos} ${Math.floor(p.age)}, ${Math.round(p.value)})`).join(' + ')} | raw ${Math.round(r.k.rawA)} vs ${Math.round(r.k.rawB)}, KTC adj ${Math.round(Math.max(r.k.adjA, r.k.adjB))} to ${r.k.adjA > 1 ? 'my' : 'their'} side → ${Math.round(r.diff * 100)}% | frees ${r.spots} spot(s)`);
  if (!res.length) console.log('  no fair 2- or 3-for-1 from depth pieces');
}

// Roster-relief deals: take a vet off their hands + one of their young pieces, for 1-2 of mine
console.log('\n######## RELIEF DEALS');
const young = brock.players.filter(p => !targets.includes(p) && p.ageMult >= 1 && p.value >= 800 && p.value <= 4500).sort((a, b) => b.value - a.value);
console.log('BROCK YOUNG:', young.map(p => `${p.name} (${p.pos} ${Math.floor(p.age)}, ${Math.round(p.value)})`).join(' | '));
const mine = me.players.filter(p => !p.taxiNext && p.value >= 500 && p.value <= 6000 && !(p.pos === 'QB' && p.ageMult >= 1)).sort((a, b) => a.future - b.future);
const res2 = [];
for (const t of targets) for (const y of young) for (const G of combos(mine, 2)) {
  if (G.length > 2) continue;
  const R = [t, y];
  const k = E.ktcCompare(G, R); const diff = (k.b - k.a) / Math.max(k.a, k.b);
  if (diff < -0.15 || diff > 0.1) continue;
  const futGain = R.reduce((s, p) => s + p.future, 0) - G.reduce((s, p) => s + p.future, 0);
  if (futGain <= -400) continue;
  res2.push({ G, R, diff, futGain, theyFree: R.length - G.length });
}
res2.sort((a, b) => (b.futGain - a.futGain));
console.log('candidates', res2.length, '| my mid pool:', mine.map(p => p.name.split(' ').pop()).join(','));
const seen = new Set();
for (const r of res2) { const key = r.R.map(p => p.name).join(); if (seen.has(key)) continue; seen.add(key);
  console.log(`  get ${r.R.map(p => `${p.name} (${p.pos} ${Math.floor(p.age)}, ${Math.round(p.value)})`).join(' + ')} | give ${r.G.map(p => `${p.name} (${p.pos} ${Math.floor(p.age)}, ${Math.round(p.value)})`).join(' + ')} | KTC ${Math.round(r.diff * 100)}% | my 2yr value +${Math.round(r.futGain)} | their roster ${r.theyFree >= 0 ? '−' : '+'}${Math.abs(r.theyFree)}`);
  if (seen.size >= 8) break; }
