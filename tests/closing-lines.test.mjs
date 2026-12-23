import test from 'node:test';import assert from 'node:assert/strict';
import {recordSnapshots,closingFor,clvOf,clvSummary,readLines,writeLines,lineKey,MAX_LINES,LINES_KEY} from '../public/closing-lines.mjs';
import {newEntry} from '../public/tracker.mjs';
import {impliedProbability} from '../public/research.mjs';

const START=Date.parse('2026-12-24T01:00:00Z'),day=(()=>{const d=new Date(START);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;})();
const offer=(o={})=>({market:'player_threes',participant:'Stephen Curry',point:3.5,side:'over',noVigConsensus:0.5,best:{price:110,implied:impliedProbability(110),updatedAt:new Date(START-600000).toISOString()},...o});
const pick=(o={})=>newEntry({player:'Stephen Curry',stat:'threes',side:'over',line:3.5,price:'+150',gameDate:day,...o},{now:START-86400000});

test('the last quote before tip-off is kept; after tip-off nothing changes',()=>{
  let lines=recordSnapshots({},[offer()],{startsAt:new Date(START).toISOString(),now:START-500000});
  assert.equal(Object.keys(lines).length,1);
  const later=offer({best:{price:-120,implied:impliedProbability(-120),updatedAt:new Date(START-60000).toISOString()},noVigConsensus:0.55});
  lines=recordSnapshots(lines,[later],{startsAt:new Date(START).toISOString(),now:START-30000});
  assert.equal(Object.values(lines)[0].price,-120);
  const after=recordSnapshots(lines,[offer({best:{price:300,implied:0.25,updatedAt:new Date(START+1000).toISOString()}})],{startsAt:new Date(START).toISOString(),now:START+5000});
  assert.equal(Object.values(after)[0].price,-120,'in-game prices are never the close');
  const older=recordSnapshots(lines,[offer({best:{price:200,implied:0.33,updatedAt:new Date(START-3000000).toISOString()}})],{startsAt:new Date(START).toISOString(),now:START-20000});
  assert.equal(Object.values(older)[0].price,-120,'an older quote does not overwrite a fresher one');
});

test('bad offers and missing start times are ignored; alternate markets map to the stat',()=>{
  const s=new Date(START).toISOString();
  assert.deepEqual(recordSnapshots({},[offer()],{now:START-1}),{});
  assert.deepEqual(recordSnapshots({},[offer({market:'player_steals'}),offer({side:'push'}),offer({point:NaN}),offer({participant:''}),null],{startsAt:s,now:START-1000}),{});
  const alt=recordSnapshots({},[offer({market:'player_threes_alternate',point:2.5})],{startsAt:s,now:START-1000});
  assert.ok(alt[lineKey('threes','Stephen Curry','over',2.5,day)]);
});

test('closing lookup and closing-line value',()=>{
  const s=new Date(START).toISOString(),lines=recordSnapshots({},[offer()],{startsAt:s,now:START-500000});
  const c=closingFor(lines,pick());assert.equal(c.near,true);
  const r=clvOf(pick(),c);assert.equal(r.basis,'no-vig');assert.ok(Math.abs(r.points-(0.5-0.4))<1e-9,'saved +150 needs 40%, close fair 50%: +10 points');
  assert.ok(clvOf(pick({price:'-200'}),c).points<0);
  assert.equal(clvOf(pick({price:''}),c),null);assert.equal(clvOf(pick(),null),null);
  assert.equal(closingFor(lines,pick({line:4.5})),null);
  const nextDay=pick({gameDate:new Date(START-86400000).toISOString().slice(0,10)});
  assert.ok(closingFor(lines,{...nextDay,gameDate:(()=>{const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()-1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;})()}),'a pick saved the day before still finds the close');
  const early=recordSnapshots({},[offer({best:{price:110,implied:impliedProbability(110),updatedAt:new Date(START-6*3600000).toISOString()},noVigConsensus:null})],{startsAt:s,now:START-5*3600000});
  const e=closingFor(early,pick());assert.equal(e.near,false);assert.equal(clvOf(pick(),e).basis,'price');
});

test('summary only counts near-close prices and refuses small-sample verdicts',()=>{
  const s=new Date(START).toISOString(),lines=recordSnapshots({},[offer()],{startsAt:s,now:START-500000});
  const few=clvSummary([pick(),pick({price:'-200'})],lines);assert.equal(few.n,2);assert.match(few.verdict,/Too few/);
  assert.equal(few.beatShare,0.5);
  const many=clvSummary(Array.from({length:30},()=>pick()),lines);assert.match(many.verdict,/beat the close by 10\.0 points/);
  assert.equal(clvSummary([pick()],{}).n,0);assert.match(clvSummary([pick()],{}).verdict,/No picks have a closing price/);
  assert.match(clvSummary([],{}).verdict,/Save picks/);
});

test('storage round trip, size cap and pruning',()=>{
  const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  assert.deepEqual(readLines(storage),{});store.set(LINES_KEY,'[1]');assert.deepEqual(readLines(storage),{});store.set(LINES_KEY,'{bad');assert.deepEqual(readLines(storage),{});
  assert.equal(writeLines(storage,{a:1}),true);assert.deepEqual(readLines(storage),{a:1});assert.equal(writeLines({setItem(){throw Error('x');}},{}),false);
  const s=new Date(START).toISOString(),offers=Array.from({length:MAX_LINES+50},(_,i)=>offer({participant:'Player '+i}));
  assert.ok(Object.keys(recordSnapshots({},offers,{startsAt:s,now:START-1000})).length<=MAX_LINES);
  const old={k:{price:1,implied:.5,fair:null,at:1,start:START-30*86400000}};assert.deepEqual(recordSnapshots(old,[],{startsAt:s,now:START-1000}),{});
});
