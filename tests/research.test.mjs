import test from 'node:test';import assert from 'node:assert/strict';
import {americanToDecimal,impliedProbability,noVigProb,compareSameLine,researchEstimate,rollingBacktest,parseWatchlist,addWatchItem} from '../public/research.mjs';
import {parseNbaGamelog,getNbaPlayerGameLogs,clearGameLogsCache} from '../lib/game-logs.mjs';

test('official odds math, same-line comparator, and no-vig matched bookmaker',()=>{
 assert.ok(Math.abs(impliedProbability(-110)-110/210)<1e-8);
 assert.ok(Math.abs(americanToDecimal(150)-2.5)<1e-8);
 const fair=noVigProb(-110,-110);assert.ok(Math.abs(fair.over-0.5)<1e-9);
 const outcomes=[{participant:'A',market:'player_points',point:24.5,side:'Over',price:-120,bookmaker:'First'},
 {participant:'A',market:'player_points',point:24.5,side:'Over',price:105,bookmaker:'Second'},
 {participant:'A',market:'player_points',point:25.5,side:'Over',price:150,bookmaker:'Third'}];
 const compared=compareSameLine(outcomes,{participant:'A',market:'player_points',point:24.5});
 assert.equal(compared.length,2);assert.equal(compared[0].bookmaker,'Second');
});
test('walk-forward does not leak the current game into predicted probability',()=>{
 const games=Array.from({length:16},(_,i)=>({date:`2026-01-${String(i+1).padStart(2,'0')}`,value:i===10?5:30}));
 const report=rollingBacktest(games,20.5,'over');
 assert.equal(report.tested,6);assert.equal(report.predictions[0].date,'2026-01-11');
 assert.equal(report.predictions[0].predicted,(10+2)/(10+4));
 assert.equal(report.calibrated,false);
 const estimate=researchEstimate(games,20.5);assert.equal(estimate.decided,16);assert.ok(estimate.interval.low<estimate.empirical);
});
test('watchlist validates and deduplicates selections',()=>{
 const item={sport:'NBA',team:'CHI',entity:'Athlete',stat:'points',target:20.5,direction:'over',addedAt:'now'};
 assert.equal(addWatchItem([item],item).length,1);
 assert.deepEqual(parseWatchlist('bad json'),[]);
 assert.equal(parseWatchlist(JSON.stringify([{...item,sport:'bad'}])).length,0);
});
test('ESPN gamelog parser joins game metadata by ID, maps labels and excludes missing',()=>{
 const payload={labels:['MIN','3PT','PTS','REB','AST','BLK','STL','TO'],events:{abc:{gameDate:'2026-10-25T00:00:00Z',opponent:{abbreviation:'NYK'},atVs:'vs'},def:{gameDate:'2026-10-24',opponent:{abbreviation:'BOS'},atVs:'@'}},seasonTypes:[{id:2,categories:[{events:[{eventId:'abc',stats:['30','3-9','26','7','5','2','1','3']},{eventId:'def',stats:['DNP','--','--','--','--','--','--','--']}]}]}]};
 const rows=parseNbaGamelog(payload,{playerId:'123456',name:'A Player',team:'CHI',season:2027});
 assert.equal(rows.length,7);assert.equal(rows.find(r=>r.stat==='threes').value,3);
 assert.equal(rows.find(r=>r.stat==='points').value,26);assert.equal(rows[0].home,true);
 assert.equal(rows.some(r=>r.date==='2026-10-24'),false);
});
test('automatic two-season game-log aggregation uses one keyless provider, caches, reports partial failures',async()=>{
 clearGameLogsCache();let calls=0;
 const mock=async (url)=>{calls++;const season=new URL(url).searchParams.get('season');if(season==='2026')return new Response('{}',{status:500});return Response.json({labels:['PTS','REB','AST'],events:{abc:{date:'2026-10-25',opponent:{abbreviation:'BOS'},atVs:'vs'}},seasonTypes:[{id:'2',categories:[{events:[{eventId:'abc',stats:['28','9','3']}]}]}]});};
 const first=await getNbaPlayerGameLogs({id:'123456',name:'A Player',team:'CHI',now:new Date('2026-10-27'),fetchImpl:mock});
 assert.equal(first.partial,true);assert.equal(first.games,1);assert.equal(first.rows.length,3);
 const again=await getNbaPlayerGameLogs({id:'123456',name:'A Player',team:'CHI',now:new Date('2026-10-27'),fetchImpl:mock});
 assert.equal(again.cached,true);assert.equal(calls,2);
});

test('opponent scenario shrinks small head-to-head samples toward overall history',async()=>{
 const {opponentScenario}=await import('../public/research.mjs');
 const games=Array.from({length:30},(_,i)=>({date:`2026-01-${String(i+1).padStart(2,'0')}`,value:i%3?27:18,opponent:i<5?'BOS':'NYK'}));
 const scenario=opponentScenario(games,22.5,'over','BOS');
 assert.equal(scenario.available,true);assert.equal(scenario.againstGames,5);
 assert.ok(scenario.scenario>0&&scenario.scenario<1);
 assert.equal(opponentScenario(games,22.5,'over','MIA').available,false);
});
