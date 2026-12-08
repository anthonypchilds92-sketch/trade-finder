// One-off: compare letter grade and verdict for every trade on real data
import { readFile } from 'node:fs/promises';
const html = await readFile('index.html', 'utf8');
const module = { exports: {} }; new Function('module', html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0])(module);
const E = module.exports, L = '1312072052827521024', S = 'https://api.sleeper.app/v1';
const get = async u => (await fetch(u)).json();
const league = await get(`${S}/league/${L}`);
const [users, rosters, fc, sp, stats, tp] = await Promise.all([get(`${S}/league/${L}/users`), get(`${S}/league/${L}/rosters`),
  get('https://api.fantasycalc.com/values/current?isDynasty=true&numQbs=2&numTeams=10&ppr=0.5'), get(`${S}/players/nfl`), get(`${S}/stats/nfl/regular/${league.season}`), get(`${S}/league/${L}/traded_picks`)]);
const last = league.settings.last_scored_leg, reg = league.settings.playoff_week_start - 1, matchups = {}, schedule = {};
for (let w = 1; w <= reg; w++) { const ms = await get(`${S}/league/${L}/matchups/${w}`); if (w <= last) matchups[w] = ms; else schedule[w] = ms.map(m => ({ roster_id: m.roster_id, matchup_id: m.matchup_id })); }
const txns = []; for (let w = 0; w <= Math.min(18, last + 1); w++) txns.push(...(await get(`${S}/league/${L}/transactions/${w}`)).filter(t => t.type === 'trade'));
const ktc = JSON.parse(await readFile('data/ktc.json', 'utf8')), historyKtc = JSON.parse(await readFile('data/history-ktc.json', 'utf8'));
const m = E.buildModel(E.applyValues({ league, users, rosters, fc, sleeperPlayers: sp, stats, matchups, tradedPicks: tp, myUsername: 'childsy14', ktc, historyKtc,
  tradeHistory: [{ season: league.season, rosters: rosters.map(r => ({ roster_id: r.roster_id, owner_id: r.owner_id })), txns }] }, 'ktc'), { strategy: {}, marks: {} });
const gradeOf = pct => pct >= 0.3 ? 'A+' : pct >= 0.15 ? 'A' : pct >= 0.05 ? 'B+' : pct > -0.05 ? 'B' : pct > -0.15 ? 'C' : pct > -0.3 ? 'D' : 'F';
const thenL = l => l.map(a => ({ value: a.then ?? a.value }));
for (const e of m.tradeLog.slice(0, 15)) {
  const odds = e.leg != null && e.leg <= reg ? E.playoffOdds(m, matchups, schedule, Math.max(0, e.leg - 1), reg, 600) : null;
  console.log(`\n== ${new Date(e.when).toISOString().slice(0, 10)} leg ${e.leg} atTime ${e.atTime}`);
  for (const sd of e.sides) {
    const k = e.atTime ? E.ktcCompare(thenL(sd.gave), thenL(sd.got)) : E.ktcCompare(sd.gave, sd.got);
    sd.pct = (k.b - k.a) / Math.max(k.a, k.b, 1);
    const j = E.judgeSide(sd, m, odds, { entry: e, weeksLeft: Math.max(1, reg - last) + 3 });
    console.log(`  ${sd.teamName} [${sd.team?.strategy}] GRADE ${gradeOf(sd.pct)} (${Math.round(sd.pct * 100)}%) | got ${sd.got.map(a => a.name + ' ' + Math.round(a.value) + (a.age ? ' age' + Math.floor(a.age) : '')).join(', ')} | gave ${sd.gave.map(a => a.name + ' ' + Math.round(a.value) + (a.age ? ' age' + Math.floor(a.age) : '')).join(', ')}`);
    console.log(`     VERDICT ${j?.label}: ${j?.text}`);
  }
}
