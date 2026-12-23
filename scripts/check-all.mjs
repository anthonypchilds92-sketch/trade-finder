// One-off: check the Jefferson trade verdict and the free-agent stash list on real data
import { readFile } from 'node:fs/promises';
const html = await readFile('index.html', 'utf8');
const module = { exports: {} }; new Function('module', html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0])(module);
const E = module.exports, L = '1312072052827521024', S = 'https://api.sleeper.app/v1';
const get = async u => (await fetch(u)).json();
const league = await get(`${S}/league/${L}`);
const [users, rosters, fc, sp, stats, tp, bracket, trending] = await Promise.all([get(`${S}/league/${L}/users`), get(`${S}/league/${L}/rosters`),
  get('https://api.fantasycalc.com/values/current?isDynasty=true&numQbs=2&numTeams=10&ppr=0.5'), get(`${S}/players/nfl`), get(`${S}/stats/nfl/regular/${league.season}`), get(`${S}/league/${L}/traded_picks`), get(`${S}/league/${L}/winners_bracket`), get(`${S}/players/nfl/trending/add?lookback_hours=72&limit=200`)]);
const reg = league.settings.playoff_week_start - 1, last = league.settings.last_scored_leg, matchups = {};
for (let w = 1; w <= Math.min(reg, last); w++) matchups[w] = await get(`${S}/league/${L}/matchups/${w}`);
const txns = []; for (let w = 0; w <= 18; w++) txns.push(...(await get(`${S}/league/${L}/transactions/${w}`)).filter(t => t.type === 'trade'));
const rd = f => readFile(f, 'utf8').then(JSON.parse).catch(() => null);
const [ktc, historyKtc, extra] = await Promise.all([rd('data/ktc.json'), rd('data/history-ktc.json'), rd('data/extra.json')]);
console.log('extra:', extra ? `draft ${Object.keys(extra.draft).length}, usage ${Object.keys(extra.usage).length}` : 'missing', '| leg', league.settings.leg, 'last scored', last);
const m = E.buildModel(E.applyValues({ league, users, rosters, fc, sleeperPlayers: sp, stats, matchups, tradedPicks: tp, trending, myUsername: 'childsy14', ktc, historyKtc, extra,
  tradeHistory: [{ season: league.season, rosters: rosters.map(r => ({ roster_id: r.roster_id, owner_id: r.owner_id })), txns }] }, 'ktc'), { strategy: {}, marks: {} });
const thenL = l => l.map(a => ({ value: a.then ?? a.value }));
for (const e of m.tradeLog.slice(0, 3)) {
  let playoff = null;
  if (e.leg > reg) { const round = e.leg - reg; const inB = new Set(bracket.flatMap(x => [x.t1, x.t2]).filter(x => typeof x === 'number')); const out = new Set(bracket.filter(x => x.r < round && x.l != null && !(x.p > 1)).map(x => x.l)); playoff = { round, alive: new Set([...inB].filter(i => !out.has(i))), gamesLeft: Math.max(1, 4 - round), name: ['', 'the wildcard round', 'the semi-finals', 'the Super Bowl'][round] }; }
  console.log(`\n== ${new Date(e.when).toISOString().slice(0, 10)} leg ${e.leg} playoff ${playoff ? 'round ' + playoff.round + ' alive ' + [...playoff.alive].join(',') : 'no'}`);
  for (const sd of e.sides) {
    const k = e.atTime ? E.ktcCompare(thenL(sd.gave), thenL(sd.got)) : E.ktcCompare(sd.gave, sd.got); sd.pct = (k.b - k.a) / Math.max(k.a, k.b, 1);
    const j = E.judgeSide(sd, m, null, { entry: e, weeksLeft: 3, playoff });
    console.log(`  ${sd.teamName}: got ${sd.got.map(a => a.name).join(', ')} | gave ${sd.gave.map(a => a.name).join(', ')} | KTC ${Math.round(sd.pct * 100)}%\n    ${j?.label}: ${j?.text}`);
  }
}
const fa = E.freeAgents(m, { marks: {} }).list.slice(0, 12);
console.log('\n== FREE AGENTS');
for (const f of fa) console.log(`  ${f.name} (${f.pos} ${f.team}, ${f.age ? Math.floor(f.age) : '?'}) score ${f.score.toFixed(2)}: ${f.notes.join(' · ')}${f.drop ? ' → drop ' + f.drop.name : ''}`);
