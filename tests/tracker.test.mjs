import test from 'node:test';import assert from 'node:assert/strict';
import {newEntry,addEntry,readTracker,writeTracker,gradeEntry,voidEntry,profitOf,summarize,scorecard,MAX_ENTRIES,TRACKER_KEY} from '../public/tracker.mjs';

const NOW=Date.parse('2026-12-23T15:00:00Z');
const mk=(o={})=>newEntry({player:'Jalen Brunson',playerId:'3934672',team:'nyk',stat:'assists',side:'over',line:6.5,price:'+110',stake:10,gameDate:'2026-12-23',modelProb:0.6,marketProb:0.476,modelGames:25,...o},{now:NOW,id:'t'});
const rows=[{stat:'assists',value:8,date:'2026-12-23',opponent:'CHA'},{stat:'points',value:30,date:'2026-12-23'},{stat:'assists',value:4,date:'2026-12-10'}];

test('a saved pick is validated and normalised',()=>{
  const e=mk();assert.equal(e.team,'NYK');assert.equal(e.status,'pending');assert.equal(e.price,'+110');assert.equal(e.modelProb,0.6);
  assert.equal(mk({price:'\u2212120'}).price,'-120');assert.equal(mk({price:''}).price,null);assert.equal(mk({gameDate:'nope'}).gameDate,'2026-12-23');
  for(const bad of [{player:''},{stat:'steals'},{side:'push'},{line:'x'},{line:-1},{price:'50'},{stake:-5}])assert.throws(()=>mk(bad),/Enter|Stake/);
  assert.equal(mk({modelProb:1.5}).modelProb,null);
  assert.throws(()=>addEntry(Array(MAX_ENTRIES).fill(mk()),{player:'A',stat:'points',side:'over',line:10}),/holds up to/);
});

test('grading uses the recorded game for that stat and date',()=>{
  const won=gradeEntry(mk(),rows,{now:NOW});assert.equal(won.status,'won');assert.equal(won.actual.value,8);
  assert.equal(gradeEntry(mk({side:'under'}),rows,{now:NOW}).status,'lost');
  assert.equal(gradeEntry(mk({line:8}),rows,{now:NOW}).status,'push');
  assert.equal(gradeEntry(mk({gameDate:'2026-12-30'}),rows,{now:NOW}).status,'pending','game not played yet');
  assert.equal(gradeEntry(mk({stat:'threes'}),rows,{now:NOW}).status,'pending','no rows for that stat: never guessed');
  assert.equal(gradeEntry(mk({gameDate:'2026-12-22'}),rows,{now:NOW}).status,'won','a game up to two days after the pick date counts');
  assert.equal(gradeEntry({...mk(),status:'lost'},rows).status,'lost','graded picks are not re-graded');
  assert.equal(voidEntry(mk(),NOW).status,'void');
});

test('profit is only computed with a price and a stake',()=>{
  assert.ok(Math.abs(profitOf({...mk(),status:'won'})-11)<1e-9);
  assert.equal(profitOf({...mk(),status:'lost'}),-10);assert.equal(profitOf({...mk(),status:'push'}),0);assert.equal(profitOf({...mk(),status:'pending'}),null);
  assert.equal(profitOf({...mk({stake:''}),status:'won'}),null);assert.equal(profitOf({...mk({price:''}),status:'won'}),null);
});

test('storage round trip drops damaged rows',()=>{
  const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  assert.deepEqual(readTracker(storage),[]);
  assert.equal(writeTracker(storage,[mk(),mk({player:'B'})]),true);assert.equal(readTracker(storage).length,2);
  store.set(TRACKER_KEY,JSON.stringify([mk(),{id:1},{id:'x',stat:'nope'},null]));assert.equal(readTracker(storage).length,1);
  store.set(TRACKER_KEY,'{bad');assert.deepEqual(readTracker(storage),[]);
  assert.equal(writeTracker({setItem(){throw Error('blocked');}},[mk()]),false);
});

test('summary counts record, hit rate, profit and ROI',()=>{
  const e=(status,o={})=>({...mk(o),status});
  const s=summarize([e('won'),e('won'),e('lost'),e('push'),e('pending'),e('void'),e('won',{stat:'threes'})]);
  assert.deepEqual([s.pending,s.graded,s.decided,s.wins,s.losses,s.pushes],[1,5,4,3,1,1]);
  assert.equal(s.hitRate,0.75);assert.equal(s.by.assists.rate,2/3);assert.equal(s.by.threes.wins,1);
  assert.ok(Math.abs(s.profit-(11*3-10))<1e-9);assert.ok(Math.abs(s.roi-(23/40))<1e-9);
  assert.equal(summarize([]).hitRate,null);
});

test('scorecard: Brier score, calibration bins, and an honest verdict for small samples',()=>{
  const e=(p,won,m=null)=>({...mk({modelProb:p,marketProb:m}),status:won?'won':'lost'});
  assert.equal(scorecard([]).n,0);
  const few=scorecard([e(0.7,true),e(0.6,false)]);assert.match(few.verdict,/Too few/);
  const perfect=scorecard(Array.from({length:40},(_,i)=>e(i%2?0.9:0.1,i%2===1)));
  assert.ok(perfect.brier<0.02);assert.match(perfect.verdict,/Better than always saying 50%/);assert.ok(perfect.calibration.length>=2);
  const bad=scorecard(Array.from({length:40},(_,i)=>e(0.9,i%2===0)));assert.ok(bad.brier>0.4);assert.match(bad.verdict,/Not better/);
  const vsMarket=scorecard(Array.from({length:40},(_,i)=>e(0.8,i<30,0.5)));
  assert.match(vsMarket.verdict,/simulator scored better than the market/);
  const worse=scorecard(Array.from({length:40},(_,i)=>e(0.9,i<20,0.5)));assert.match(worse.verdict,/did not beat the market/);
  assert.equal(scorecard([{...mk(),status:'pending'},{...mk({modelProb:null}),status:'won'}]).n,0);
});
