import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMarketPayload,quoteContract} from '../public/markets.mjs';
import {marketOffers,movementSeries,marketCsv} from '../public/market-intelligence.mjs';
const NOW=Date.parse('2026-10-27T12:00:00Z'),time=new Date(NOW).toISOString();
const context=market=>({sport:'NBA',eventId:'event123456',market});
const book=(key,market,outcomes,updated=time)=>({key,title:key,markets:[{key:market,last_update:updated,outcomes}]});
const payload=books=>({id:'event123456',sport_key:'basketball_nba',home_team:'Chicago Bulls',away_team:'Boston Celtics',bookmakers:books});
const quotes=(market,books)=>normalizeMarketPayload(payload(books),context(market)).outcomes;
const offers=(market,books,options={})=>marketOffers(quotes(market,books),{now:NOW,...options});
const ml=(home=-120,away=110)=>[{name:'Chicago Bulls',price:home},{name:'Boston Celtics',price:away}];
const total=(line,over=-110,under=-110)=>[{name:'Over',point:line,price:over},{name:'Under',point:line,price:under}];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('moneyline normalization retains team selections, null lines and two/three-way settlement sets',()=>{
 const q=quotes('h2h',[book('a','h2h',ml()),book('b','h2h',[...ml(),{name:'Draw',price:1000}])]);
 assert.equal(q.length,5);assert.equal(q[0].participant,'Chicago Bulls');assert.equal(q[0].side,'win');assert.equal(q[0].point,null);
 assert.equal(q[0].settlement,'h2h:2-way');assert.equal(q[2].settlement,'h2h:3-way');
 assert.notEqual(quoteContract(q[0]),quoteContract(q[2]));
});
test('event/sport mismatch, unsupported markets, non-team selections and malformed scores are rejected',()=>{
 assert.throws(()=>normalizeMarketPayload({...payload([]),id:'wrong'},context('h2h')),/identity/);
 assert.throws(()=>normalizeMarketPayload({...payload([]),sport_key:'icehockey_nhl'},context('h2h')),/identity/);
 assert.throws(()=>normalizeMarketPayload(payload([]),context('h2h_q1')),/Unsupported/);
 assert.equal(quotes('h2h',[book('a','h2h',[{name:'Unrelated Team',price:100}])]).length,0);
 assert.equal(quotes('totals',[book('a','totals',[{name:'Over',point:null,price:-110},{name:'Under',point:-1,price:-110},{name:'Over',point:225,price:99}])]).length,0);
 assert.equal(quotes('player_points',[book('a','player_points',[{name:'Over',point:25.5,price:-110}])]).length,0);
});
test('stale and unknown individual quotes are removed before choosing the best price',()=>{
 const result=offers('h2h',[book('stale','h2h',ml(500,-700),new Date(NOW-31*60000).toISOString()),book('fresh','h2h',ml()),book('unknown','h2h',ml(700,-900),null)]);
 assert.equal(result.excluded,4);assert.equal(result.offers.find(o=>o.participant==='Chicago Bulls').best.bookmakerKey,'fresh');
 const all=offers('h2h',[book('stale','h2h',ml(500,-700),'2020-01-01'),book('fresh','h2h',ml())],{freshOnly:false});
 assert.equal(all.offers.find(o=>o.participant==='Chicago Bulls').best.price,500);
 assert.equal(all.offers.find(o=>o.participant==='Chicago Bulls').ranking.find(q=>q.bookmakerKey==='stale').noVigProbability,undefined);
});
test('same-book no-vig probabilities sum to one and produce fair American prices',()=>{
 const result=offers('h2h',[book('a','h2h',ml(-120,110))]).offers;
 const home=result.find(o=>o.participant==='Chicago Bulls'),away=result.find(o=>o.participant==='Boston Celtics');
 const rawHome=120/220,rawAway=100/210;
 close(home.noVigConsensus,rawHome/(rawHome+rawAway));close(home.noVigConsensus+away.noVigConsensus,1);
 assert.ok(home.noVigPrice< -100);assert.ok(home.noVigPrice> -120);
 close(home.best.bookOverround,rawHome+rawAway-1);
});
test('three-way results include Draw, stay separate from two-way quotes and never normalize incomplete outcomes',()=>{
 const result=offers('h2h',[book('two','h2h',ml()),book('three','h2h',[...ml(),{name:'Draw',price:1000}])]).offers;
 assert.equal(result.length,5);const three=result.filter(o=>o.settlement==='h2h:3-way');close(three.reduce((s,o)=>s+o.noVigConsensus,0),1);
 const incomplete=offers('h2h',[book('bad','h2h',[...ml(),{name:'Draw',price:0}])]).offers;
 assert.ok(incomplete.every(o=>o.noVigConsensus===null));
});
test('totals pair only at the exact same line; spreads require opposite handicaps and distinct teams',()=>{
 const totals=offers('totals',[book('a','totals',total(224.5)),book('b','totals',total(225.5))]).offers;
 assert.equal(totals.length,4);assert.ok(totals.every(o=>o.noVigBooks===1));
 const missing=offers('totals',[book('a','totals',[{name:'Over',point:224.5,price:-110},{name:'Under',point:225.5,price:-110}])]).offers;
 assert.ok(missing.every(o=>o.noVigConsensus===null));
 const spread=offers('spreads',[book('a','spreads',[{name:'Chicago Bulls',point:-3.5,price:-110},{name:'Boston Celtics',point:3.5,price:-110}])]).offers;
 assert.equal(spread.length,2);assert.ok(spread.every(o=>Math.abs(o.noVigConsensus-.5)<1e-10));
 const bad=offers('spreads',[book('a','spreads',[{name:'Chicago Bulls',point:3.5,price:-110},{name:'Boston Celtics',point:3.5,price:-110}])]).offers;
 assert.ok(bad.every(o=>o.noVigConsensus===null));
});
test('missing or unsynchronized prices do not produce a fabricated no-vig estimate',()=>{
 const q=quotes('h2h',[book('a','h2h',ml())]);q[1].updatedAt=new Date(NOW-180000).toISOString();
 assert.ok(marketOffers(q,{now:NOW}).offers.every(o=>o.noVigConsensus===null));
 assert.ok(offers('h2h',[book('a','h2h',[ml()[0]])]).offers.every(o=>o.noVigConsensus===null));
});
test('ambiguous same-timestamp duplicate prices fail closed; a genuinely newer quote replaces the old one',()=>{
 const q=quotes('h2h',[book('a','h2h',ml())]);
 const conflict={...q[0],price:200};const ambiguous=marketOffers([...q,conflict],{now:NOW});
 assert.equal(ambiguous.rejected,1);assert.ok(!ambiguous.offers.some(o=>o.participant==='Chicago Bulls'));
 const newer={...conflict,updatedAt:new Date(NOW+500).toISOString()};
 assert.equal(marketOffers([...q,newer],{now:NOW}).offers.find(o=>o.participant==='Chicago Bulls').best.price,200);
});
test('best-line badges compare thresholds only at the same price, side and settlement',()=>{
 const rows=offers('totals',[book('a','totals',total(224.5)),book('b','totals',total(225.5)),book('c','totals',total(226.5,120,120))]).offers;
 assert.equal(rows.find(o=>o.point===224.5&&o.side==='over').bestLineAtPrice,true);
 assert.equal(rows.find(o=>o.point===225.5&&o.side==='under').bestLineAtPrice,true);
 assert.equal(rows.find(o=>o.point===226.5&&o.side==='over').bestLineAtPrice,undefined);
  const mixed=quotes('totals',[book('a','totals',total(224.5))]);
  const different=quotes('totals',[book('b','totals',total(220.5))]).map(q=>({...q,eventId:'anothergame1234'}));
  assert.ok(marketOffers([...mixed,...different],{now:NOW}).offers.every(o=>o.bestLineAtPrice===undefined));
  const betterPrice=offers('totals',[book('a','totals',total(224.5,-110)),book('b','totals',total(224.5,100)),book('c','totals',total(225.5,-110)),book('d','totals',total(226.5,-110))]).offers;
  assert.equal(betterPrice.find(o=>o.point===225.5&&o.side==='over').bestLineAtPrice,false);
  const even=offers('totals',[book('a','totals',total(224.5,100,100)),book('b','totals',total(225.5,-100,-100))]).offers;
  assert.equal(even.find(o=>o.point===224.5&&o.side==='over').bestLineAtPrice,true);
  assert.equal(even.find(o=>o.point===225.5&&o.side==='under').bestLineAtPrice,true);
});
test('local movement series never join books, events, markets, or settlement types; CSV preserves source and avoids formulas',()=>{
 const q=quotes('h2h',[book('a','h2h',ml()),book('b','h2h',ml())]);
 const history=[{...q[0],observedAt:'2026-10-27T10:00:00Z'},{...q[0],price:-130,observedAt:'2026-10-27T11:00:00Z'},{...q[2],observedAt:time}];
 const series=movementSeries(history);assert.equal(series.length,2);assert.equal(series[0].points.length,2);
 const csv=marketCsv(offers('h2h',[book('a','h2h',ml())]).offers);assert.match(csv,/same_book_fair_american/);assert.match(csv,/h2h:2-way/);
 const malicious=offers('player_points',[book('a','player_points',[{name:'Over',description:'=CMD()',point:20.5,price:-110},{name:'Under',description:'=CMD()',point:20.5,price:-110}])]).offers;
 assert.match(marketCsv(malicious),/'=CMD/);
});
