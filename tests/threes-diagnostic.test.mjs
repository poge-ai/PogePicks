import test from 'node:test';import assert from 'node:assert/strict';
import {diagnoseThrees,inspectEspnColumns} from '../lib/threes-diagnostic.mjs';

// Layout follows ESPN's documented gamelog shape: top-level names/labels/events, per-category events with stats in the same order.
const day=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
const espnPayload=({threes=true,cells=['3-8','2-6','5-9']}={})=>{
  const labels=['MIN','FG','FG%','3PT','3P%','FT','FT%','REB','AST','BLK','STL','PF','TO','PTS'].filter(l=>threes||!/3P/.test(l));
  const row=(i)=>{const all=['34','8-17','47.1',cells[i],'37.5','4-4','100.0','5','6','0','1','2','2','23'];return threes?all:all.filter((_,k)=>![3,4].includes(k));};
  return {labels,names:labels,events:Object.fromEntries(cells.map((_,i)=>[String(401000+i),{gameDate:day(i+1)+'T00:00Z',opponent:{abbreviation:'CHA'},atVs:'vs',gameResult:'W'}])),
    seasonTypes:[{id:'2',displayName:'Regular Season',categories:[{displayName:'Regular Season',events:cells.map((_,i)=>({eventId:String(401000+i),stats:row(i)}))}]}]};
};
const fetchOf=(payload,status=200)=>async url=>{if(/espn/.test(url))return new Response(JSON.stringify(payload),{status});throw Error('fetch failed: stats.nba.com unreachable');};

test('column inspection finds the 3PT column and shows real cells',()=>{
  const i=inspectEspnColumns(espnPayload());assert.equal(i.threesColumn,'3PT');assert.deepEqual(i.samples,['3-8','2-6','5-9']);
  assert.equal(inspectEspnColumns(espnPayload({threes:false})).threesIndex,-1);
  assert.equal(inspectEspnColumns({names:['threePointFieldGoalsMade-threePointFieldGoalsAttempted']}).threesIndex,0);
  assert.equal(inspectEspnColumns(null).threesIndex,-1);
  const nested=inspectEspnColumns({seasonTypes:[{categories:[{labels:['MIN','3PT'],events:[{eventId:'1',stats:['30','4-9']}]}]}]});assert.equal(nested.threesColumn,'3PT');assert.deepEqual(nested.samples,['4-9'],'columns can sit inside the category');
});

test('reports a healthy ESPN source and a failing NBA Stats source separately',async()=>{
  const r=await diagnoseThrees({id:'3934672',name:'Jalen Brunson',team:'NYK',fetchImpl:fetchOf(espnPayload())});
  assert.equal(r.checks[0].status,'ok');assert.match(r.checks[0].headline,/3-pointers for 3 of 3 games/);assert.equal(r.checks[1].status,'unreachable');
  assert.match(r.verdict,/ESPN athlete game log can supply.*relies on the one that works/);
});

test('says plainly when ESPN sends no 3-pointer column, and when nothing is reachable',async()=>{
  const none=await diagnoseThrees({id:'1',name:'A B',team:'NYK',fetchImpl:fetchOf(espnPayload({threes:false}))});
  assert.equal(none.checks[0].status,'problem');assert.match(none.checks[0].headline,/no 3-pointer column/);assert.match(none.checks[0].details[0],/Columns ESPN sent: MIN, FG/);
  const down=await diagnoseThrees({id:'1',name:'A B',team:'NYK',fetchImpl:async()=>{throw Error('connect ECONNREFUSED');}});
  assert.ok(down.checks.every(c=>c.status==='unreachable'));assert.match(down.verdict,/No source could be reached/);
  const http=await diagnoseThrees({id:'1',name:'A B',team:'NYK',fetchImpl:fetchOf({},503)});assert.match(http.checks[0].headline,/HTTP 503/);
});

test('unreadable cells are reported, not turned into zeros',async()=>{
  const r=await diagnoseThrees({id:'1',name:'A B',team:'NYK',fetchImpl:fetchOf(espnPayload({cells:['--','--','--']}))});
  assert.equal(r.checks[0].status,'problem');assert.match(r.checks[0].headline,/none could be read as 3-pointers/);assert.match(r.verdict,/Nothing was estimated/);
});
