// One-off: where would Jordan James rank as a free agent?
import { readFile } from 'node:fs/promises';
const html = await readFile('index.html', 'utf8');
const module = { exports: {} }; new Function('module', html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0])(module);
const E = module.exports, L = '1312072052827521024', S = 'https://api.sleeper.app/v1';
const get = async u => (await fetch(u)).json();
const league = await get(`${S}/league/${L}`);
const [users, rosters0, fc, sp, stats, trending] = await Promise.all([get(`${S}/league/${L}/users`), get(`${S}/league/${L}/rosters`),
  get('https://api.fantasycalc.com/values/current?isDynasty=true&numQbs=2&numTeams=10&ppr=0.5'), get(`${S}/players/nfl`), get(`${S}/stats/nfl/regular/${league.season}`), get(`${S}/players/nfl/trending/add?lookback_hours=72&limit=200`)]);
const jid = Object.entries(sp).find(([, p]) => p.full_name === 'Jordan James' && p.position === 'RB')?.[0];
const rosters = rosters0.map(r => ({ ...r, players: (r.players || []).filter(x => x !== jid) }));
const rd = f => readFile(f, 'utf8').then(JSON.parse).catch(() => null);
const [ktc, historyKtc, extra] = await Promise.all([rd('data/ktc.json'), rd('data/history-ktc.json'), rd('data/extra.json')]);
const m = E.buildModel(E.applyValues({ league, users, rosters, fc, sleeperPlayers: sp, stats, trending, myUsername: 'childsy14', ktc, historyKtc, extra }, 'ktc'), { strategy: {}, marks: {} });
const sfRB = Object.entries(sp).filter(([, p]) => p.team === 'SF' && p.position === 'RB' && p.depth_chart_order != null).sort((a, b) => a[1].depth_chart_order - b[1].depth_chart_order).map(([id, p]) => `${p.depth_chart_order}. ${p.full_name} (${p.age}, ${p.injury_status || 'healthy'}${m.players.get(id) ? ', owned by ' + m.teamById.get(m.players.get(id).owner).name : ''})`);
console.log('SF RB depth:', sfRB.join(' | '));
console.log('James draft', JSON.stringify(extra?.draft?.[jid]), 'usage', JSON.stringify(extra?.usage?.[jid]), 'KTC', JSON.stringify(ktc?.values?.[jid]));
const all = E.freeAgents(m, { marks: {} }, { all: true });
const list = all.list; const i = list.findIndex(f => f.id === jid);
console.log('rank among shown FAs:', i >= 0 ? i + 1 : 'not in top 25');
if (i >= 0) console.log('JAMES:', list[i].score.toFixed(2), list[i].notes.join(' · '));
list.slice(0, 10).forEach((f, k) => console.log(`  ${k + 1}. ${f.name} (${f.pos} ${f.team}) ${f.score.toFixed(2)}`));
