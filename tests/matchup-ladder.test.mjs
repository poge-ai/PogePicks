import test from 'node:test';import assert from 'node:assert/strict';
import {matchupLadder,cleanThresholds,parsePrice,reliability,uniqueGames,parseSavedLadder,bucketForPlayer,weakTeams,DEFAULT_THRESHOLDS,MAX_RUNGS,MIN_GAMES_TO_TRUST} from '../public/matchup-ladder.mjs';

let counter=0;
const rows=(opponent,values)=>values.map(value=>({gameId:'g'+(++counter),date:`2026-01-${String(counter%28+1).padStart(2,'0')}`,opponent,value}));
const close=(actual,expected,tolerance=1e-9,message)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${message||''} expected ${expected}, got ${actual}`);

// The whiteboard example: against bottom-10 defenses he reached 15+ in 90%, 20+ in 85% and 25+ in 75% of games.
const weakDefenseGames=[...rows('WAS',[30,30,30,30,30,30,30,30,30,30]),...rows('CHA',[30,30,30,30,30,21,21,16,10,10])];
const otherGames=[...rows('BOS',[8,9,10,11]),...rows('DEN',[40,41])];
const all=[...weakDefenseGames,...otherGames];

test('reproduces the video example: 90% / 85% / 75% against the picked weak defenses',()=>{
  const result=matchupLadder(all,{opponents:['WAS','CHA']});
  assert.equal(result.games,26);assert.equal(result.againstGames,20);assert.deepEqual(result.opponents,['CHA','WAS']);
  assert.deepEqual(result.rungs.map(r=>r.threshold),DEFAULT_THRESHOLDS);
  assert.deepEqual(result.rungs.map(r=>[r.vs.hits,r.vs.games]),[[18,20],[17,20],[15,20]]);
  close(result.rungs[0].trueProbability,0.90);close(result.rungs[1].trueProbability,0.85);close(result.rungs[2].trueProbability,0.75);
  assert.deepEqual(result.rungs.map(r=>r.line),[14.5,19.5,24.5],'15+ is the same as Over 14.5');
});

test('a 90% true probability is worth -900, and a -600 price shows the roughly 4 point edge from the video',()=>{
  const [fifteen]=matchupLadder(all,{opponents:['WAS','CHA'],prices:{15:'-600'}}).rungs;
  assert.equal(fifteen.fairOdds,-900);
  assert.equal(fifteen.price,-600);
  close(fifteen.implied,600/700,1e-12,'-600 implies 85.7%');
  close(fifteen.edge,0.9-600/700,1e-12,'edge = true probability minus implied');
  assert.ok(fifteen.edge>0.04&&fifteen.edge<0.05);
});

test('the conservative edge uses the low end of the 95% range, so a thin sample does not look like a sure thing',()=>{
  const [fifteen]=matchupLadder(all,{opponents:['WAS','CHA'],prices:{15:-600}}).rungs;
  assert.ok(fifteen.interval.low<0.9&&fifteen.interval.low>0.65,'18 of 20 is plausibly well below 90%');
  assert.ok(fifteen.edgeConservative<0,'the low end of the range is below the book price');
  assert.equal(fifteen.status,'edge-on-paper');
  // With a long record the same rate does hold up.
  const long=rows('WAS',[...Array(450).fill(30),...Array(50).fill(5)]);
  const [rung]=matchupLadder(long,{thresholds:[15],opponents:['WAS'],prices:{15:-600}}).rungs;
  assert.equal(rung.status,'edge-holds');
});

test('only games against the picked opponents feed the true probability; the all-games column uses everything',()=>{
  const [fifteen]=matchupLadder(all,{thresholds:[15],opponents:['BOS']}).rungs;
  assert.deepEqual([fifteen.vs.hits,fifteen.vs.games],[0,4]);
  assert.deepEqual([fifteen.all.hits,fifteen.all.games],[20,26]);
  close(fifteen.all.rate,20/26);
  const lower=matchupLadder(all,{thresholds:[15],opponents:['wAs']}).rungs[0];
  assert.equal(lower.vs.games,10,'team codes are matched without regard to case');
});

test('N+ means N or more: exactly 15 points counts for 15+ and not for 16+',()=>{
  const games=rows('WAS',[15,15,16,14]);
  const [fifteen,sixteen]=matchupLadder(games,{thresholds:[15,16],opponents:['WAS']}).rungs;
  assert.equal(fifteen.vs.hits,3);assert.equal(sixteen.vs.hits,1);
});

test('positive prices and even-money fair odds',()=>{
  const games=rows('WAS',[30,30,2,2]);
  const [rung]=matchupLadder(games,{thresholds:[20],opponents:['WAS'],prices:{20:'+150'}}).rungs;
  assert.equal(rung.fairOdds,100);close(rung.implied,0.4,1e-12);close(rung.edge,0.1,1e-12);
  assert.equal(parsePrice('+150'),150);
});

test('all hits or no hits cannot be priced, and missing prices or samples are labelled rather than guessed',()=>{
  const sure=matchupLadder(rows('WAS',[30,31,32]),{thresholds:[20],opponents:['WAS'],prices:{20:-500}}).rungs[0];
  assert.equal(sure.trueProbability,1);assert.equal(sure.fairOdds,null);
  const never=matchupLadder(rows('WAS',[1,2,3]),{thresholds:[20],opponents:['WAS']}).rungs[0];
  assert.equal(never.trueProbability,0);assert.equal(never.fairOdds,null);assert.equal(never.status,'no-price');
  const noPrice=matchupLadder(all,{opponents:['WAS']}).rungs[0];
  assert.equal(noPrice.status,'no-price');assert.equal(noPrice.edge,null);assert.equal(noPrice.edgeConservative,null);
  const noSample=matchupLadder(all,{opponents:['ATL'],prices:{15:-600}}).rungs[0];
  assert.equal(noSample.status,'no-sample');assert.equal(noSample.trueProbability,null);assert.equal(noSample.edge,null);
  const worse=matchupLadder(all,{opponents:['WAS','CHA'],prices:{15:-1200}}).rungs[0];
  assert.equal(worse.status,'no-edge');assert.ok(worse.edge<0);
});

test('warnings explain what is missing or thin',()=>{
  assert.match(matchupLadder([],{opponents:['WAS']}).warnings[0],/No completed games/);
  assert.match(matchupLadder(all,{}).warnings[0],/Pick the opponents/);
  assert.match(matchupLadder(all,{opponents:['ATL']}).warnings[0],/no recorded games against/);
  assert.match(matchupLadder(rows('WAS',[20,20,20]),{opponents:['WAS']}).warnings[0],/Only 3 games/);
  assert.match(matchupLadder(rows('WAS',[20]),{opponents:['WAS']}).warnings[0],/Only 1 game against/);
  assert.deepEqual(matchupLadder(rows('WAS',Array(12).fill(20)),{opponents:['WAS']}).warnings,[]);
});

test('bad input is ignored: duplicate games, blank or non-numeric points, odd thresholds and prices',()=>{
  const messy=[{gameId:'a',opponent:'WAS',value:20},{gameId:'a',opponent:'WAS',value:20},{gameId:'b',opponent:'WAS',value:''},
    {gameId:'c',opponent:'WAS',value:null},{gameId:'d',opponent:'WAS',value:'abc'},{gameId:'e',opponent:'WAS',value:'18'},{gameId:'f',opponent:'WAS',value:Infinity},
    {date:'2026-02-01',opponent:'WAS',value:12},{date:'2026-02-01',opponent:'WAS',value:12}];
  assert.deepEqual(uniqueGames(messy).map(g=>g.value),[20,18,12],'duplicates counted once; blank, null, text and Infinity dropped');
  assert.deepEqual(matchupLadder(null,{opponents:['WAS']}).rungs.map(r=>r.threshold),DEFAULT_THRESHOLDS);
  assert.doesNotThrow(()=>matchupLadder(undefined));
  assert.deepEqual(cleanThresholds([25,15,15,'20',0,-5,12.5,'x',101,null]),[15,20,25]);
  assert.equal(cleanThresholds([1,2,3,4,5,6,7,8]).length,MAX_RUNGS);
  assert.deepEqual(cleanThresholds('15'),[]);
  for(const bad of ['',' ','50','-50','abc','+','1e3',NaN,Infinity,null,undefined,0,99])assert.equal(parsePrice(bad),null,String(bad));
  for(const [text,number] of [['-110',-110],['−600',-600],['+250',250],[100,100],[' -150 ',-150]])assert.equal(parsePrice(text),number,String(text));
});

test('reliability tiers follow the sample size',()=>{
  assert.deepEqual([0,1,4,5,9,10,19,20,60].map(reliability),['none','very-small','very-small','small','small','moderate','moderate','larger','larger']);
});

test('saved picks restore only real team codes and valid rungs, and fall back safely',()=>{
  const codes=['BOS','CHA','WAS'];
  assert.deepEqual(parseSavedLadder(JSON.stringify({opponents:['WAS','XXX','WAS',7,'CHA'],thresholds:[30,10]}),codes),{opponents:['WAS','CHA'],thresholds:[10,30],threesThresholds:[2,3,4]});
  assert.deepEqual(parseSavedLadder(JSON.stringify({opponents:['WAS'],thresholds:[]}),codes),{opponents:['WAS'],thresholds:DEFAULT_THRESHOLDS,threesThresholds:[2,3,4]});
  for(const bad of [null,undefined,'','not json','[]','null','"x"',JSON.stringify({opponents:'WAS',thresholds:'20'}),'x'.repeat(6000)])assert.deepEqual(parseSavedLadder(bad,codes),{opponents:[],thresholds:DEFAULT_THRESHOLDS,threesThresholds:[2,3,4]},String(bad).slice(0,12));
  const result=parseSavedLadder(null,codes);result.thresholds.push(99);assert.deepEqual(DEFAULT_THRESHOLDS,[15,20,25],'defaults are never shared or mutated');
  assert.deepEqual(parseSavedLadder(JSON.stringify({opponents:[],threesThresholds:[5,1]}),codes).threesThresholds,[1,5]);
});

test('a perfect record over a handful of games never earns the green "edge holds" verdict',()=>{
  const verdict=(games,price)=>matchupLadder(rows('WAS',Array(games).fill(30)),{thresholds:[20],opponents:['WAS'],prices:{20:price}}).rungs[0];
  const four=verdict(4,'+150');
  assert.ok(four.edgeConservative>0,'the range alone would clear a +150 price');
  assert.equal(four.status,'edge-on-paper','but four games are too few to trust');
  assert.equal(verdict(MIN_GAMES_TO_TRUST-1,'+150').status,'edge-on-paper');
  assert.equal(verdict(MIN_GAMES_TO_TRUST,'+150').status,'edge-holds');
});

test('a player\u2019s roster position picks the ranking bucket, and weak teams exclude the player\u2019s own team',()=>{
  assert.deepEqual(['PG','sg','G','F-C','C','',null,'Guard'].map(bucketForPlayer),['PG','SG','G','F','C',null,null,null]);
  const rankings={buckets:{PG:[{team:'WAS',weak:true},{team:'CHI',weak:true},{team:'BOS',weak:false}],SG:[]}};
  assert.deepEqual(weakTeams(rankings,'PG'),['WAS','CHI']);
  assert.deepEqual(weakTeams(rankings,'PG',{exclude:['CHI']}),['WAS'],'the player\u2019s own team is never his opponent');
  for(const bad of [null,undefined,{},{buckets:{}},{buckets:{PG:'x'}},{buckets:{PG:[null,{weak:true},{team:5,weak:true}]}}])assert.deepEqual(weakTeams(bad,'PG'),[]);
  assert.deepEqual(weakTeams(rankings,'SG'),[]);assert.deepEqual(weakTeams(rankings,'C'),[]);
});

test('weak teams come from the chosen stat\'s rankings',()=>{
  const rankings={buckets:{PG:[{team:'AAA',weak:true}]},threesBuckets:{PG:[{team:'BBB',weak:true},{team:'CCC',weak:false}]}};
  assert.deepEqual(weakTeams(rankings,'PG'),['AAA']);
  assert.deepEqual(weakTeams(rankings,'PG',{stat:'threes'}),['BBB']);
  assert.deepEqual(weakTeams(rankings,'PG',{stat:'threes',exclude:['BBB']}),[]);
  assert.deepEqual(weakTeams({buckets:{}},'PG',{stat:'threes'}),[]);
});
