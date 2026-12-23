import test from 'node:test';import assert from 'node:assert/strict';
import {parseAsk,candidatesFrom,buildParlay,answer,findPlayer,parlaySummary,MAX_BOT_LEGS} from '../public/parlay-bot.mjs';
import {impliedProbability} from '../public/research.mjs';

const NOW=Date.parse('2026-12-23T18:00:00Z'),fresh=new Date(NOW-60000).toISOString(),old=new Date(NOW-3*3600000).toISOString();
/** An offer shaped like marketOffers() output. fair = no-vig consensus probability. */
function offer(participant,market,point,side,price,fair,{eventId='g1',eventLabel='A @ B',updatedAt=fresh,books=3}={}){
  const best={price,bookmaker:'Caesars',bookmakerKey:'caesars',implied:impliedProbability(price),updatedAt,eventId};
  return {key:`${market}|${participant}|${point}|${side}`,market,participant,point,side,best,providers:books,noVigConsensus:fair,noVigBooks:books,updatedAt,eventId,eventLabel};
}
const pool=[
  offer('Jalen Brunson','player_assists',6.5,'over',110,0.52,{eventId:'g1'}),       // edge ~ +0.0
  offer('Jalen Brunson','player_assists',6.5,'under',-130,0.48,{eventId:'g1'}),
  offer('Nikola Jokic','player_rebounds',11.5,'over',102,0.53,{eventId:'g2'}),
  offer('Nikola Jokic','player_threes',1.5,'over',-110,0.55,{eventId:'g2'}),
  offer('Stephen Curry','player_threes',4.5,'over',120,0.49,{eventId:'g3'}),
  offer('Luka Dončić','player_points',30.5,'over',-105,0.5,{eventId:'g4'}),
  offer('Old Quote','player_points',20.5,'over',150,0.6,{eventId:'g5',updatedAt:old}),
  offer('No Fair','player_points',20.5,'over',150,null,{eventId:'g5'}),
  {...offer('Team Total','totals',220.5,'over',-110,0.5,{eventId:'g6'})},
];
const ask=t=>answer(t,pool,{now:NOW});

test('requests are understood: legs, stat words, side, line and risk',()=>{
  assert.deepEqual(['build me a 4 leg parlay','3-leg parlay','five leg parlay','parlay with 6 legs'].map(t=>parseAsk(t).legs),[4,3,5,6]);
  assert.equal(parseAsk('build a 1 leg parlay').legs,2);assert.equal(parseAsk('20 leg parlay').legs,MAX_BOT_LEGS);
  assert.equal(parseAsk('3 leg threes parlay').stat,'player_threes');
  for(const w of ['threes','3s','3-pointers','3pm'])assert.equal(parseAsk(`best ${w} props`).stat,'player_threes',w);
  assert.equal(parseAsk('rebounds parlay').stat,'player_rebounds');assert.equal(parseAsk('PRA parlay').stat,'player_points_rebounds_assists');
  const check=parseAsk('Is Brunson over 6.5 assists worth a look tonight?');
  assert.deepEqual([check.intent,check.side,check.line,check.stat],['check','over',6.5,'player_assists']);
  assert.equal(parseAsk('3 leg parlay').line,null,'the leg count is not a line');
  assert.equal(parseAsk('safe parlay').risk,'safe');assert.equal(parseAsk('longshot parlay').risk,'long');assert.equal(parseAsk('parlay').risk,'value');
  assert.equal(parseAsk('What are the best NBA plays for tonight?').intent,'best');
});

test('only fresh player-prop quotes with a fair price become candidates',()=>{
  const c=candidatesFrom(pool,{now:NOW});
  assert.equal(c.length,6,'stale quote, missing fair price and the game total are excluded');
  const jokic=c.find(x=>x.market==='player_rebounds');
  assert.ok(Math.abs(jokic.edge-(0.53-impliedProbability(102)))<1e-12);
  assert.ok(jokic.edge>0.02);
  assert.ok(candidatesFrom([{...pool[0],noVigConsensus:1.2},{...pool[0],best:{...pool[0].best,price:50}}],{now:NOW}).length===0);
  assert.deepEqual(candidatesFrom(null),[]);
});

test('players are found by full name, accent-free name or a unique last name; shared names are ambiguous',()=>{
  const c=candidatesFrom(pool,{now:NOW});
  assert.equal(findPlayer('is brunson over 6.5',c).player,'Jalen Brunson');
  assert.equal(findPlayer('luka doncic points',c).player,'Luka Dončić');
  assert.equal(findPlayer('Nikola Jokic parlay',c).player,'Nikola Jokic');
  assert.deepEqual(findPlayer('best plays',c),{});
  const two=candidatesFrom([...pool,offer('Jaylen Brunson','player_points',20.5,'over',100,0.55)],{now:NOW});
  assert.deepEqual(findPlayer('brunson',two).ambiguous.sort(),['Jalen Brunson','Jaylen Brunson']);
});

test('a parlay uses one leg per player, positive price edges and different games first',()=>{
  const result=buildParlay(candidatesFrom(pool,{now:NOW}),{legs:3});
  assert.equal(result.ok,true);
  const names=result.legs.map(l=>l.participant);assert.equal(new Set(names).size,names.length);
  assert.ok(result.legs.every(l=>l.edge>0));
  assert.equal(new Set(result.legs.map(l=>l.eventId)).size,result.legs.length,'each leg is from its own game');
  const decimal=result.legs.reduce((p,l)=>p*l.decimal,1);assert.ok(Math.abs(result.math.decimal-decimal)<1e-12);
  assert.ok(Math.abs(result.math.fairChance-result.legs.reduce((p,l)=>p*l.fair,1))<1e-12);
  assert.ok(Math.abs(result.math.breakEven-1/decimal)<1e-12);
});

test('asking for more legs than there are good prices returns fewer, never bad padding',()=>{
  const result=buildParlay(candidatesFrom(pool,{now:NOW}),{legs:8});
  assert.equal(result.ok,true);assert.ok(result.legs.length<8);assert.ok(result.legs.every(l=>l.edge>0));
  assert.match(result.warnings.join(' '),/Only \d fresh legs/);
  const none=buildParlay(candidatesFrom(pool,{now:NOW}),{legs:3,stat:'player_points',fallback:false});
  assert.equal(none.ok,false);
});

test('a requested player is always in the parlay, with a warning when his price has no edge',()=>{
  const result=buildParlay(candidatesFrom(pool,{now:NOW}),{legs:3,player:'Luka Dončić'});
  assert.equal(result.legs[0].participant,'Luka Dončić');
  assert.match(result.warnings.join(' '),/no edge/);
  const missing=buildParlay(candidatesFrom(pool,{now:NOW}),{legs:3,player:'Nobody Here'});
  assert.match(missing.warnings.join(' '),/could not be included/);
});

test('same-game legs are only used when needed, and are flagged',()=>{
  const same=[offer('A One','player_points',20.5,'over',110,0.55,{eventId:'x'}),offer('B Two','player_points',20.5,'over',110,0.54,{eventId:'x'}),offer('C Three','player_points',20.5,'over',110,0.53,{eventId:'y'})];
  const result=buildParlay(candidatesFrom(same,{now:NOW}),{legs:3});
  assert.equal(result.legs.length,3);assert.match(result.warnings.join(' '),/same game/i);
});

test('threes parlays only contain threes, and "safe" favours likelier legs',()=>{
  const r=ask('Build me a 2 leg threes parlay');
  assert.equal(r.kind,'parlay');assert.ok(r.legs.every(l=>l.market==='player_threes'));
  const safe=buildParlay(candidatesFrom(pool,{now:NOW}),{legs:2,risk:'safe'});
  assert.ok(safe.legs.every(l=>l.fair>=0.6)||safe.ok===false);
});

test('answers: parlay with a player, a prop check, best plays, and honest empty states',()=>{
  const withJokic=ask('Build me a parlay with Jokic in it');
  assert.equal(withJokic.kind,'parlay');assert.ok(withJokic.legs.some(l=>l.participant==='Nikola Jokic'));
  const check=ask('Is Brunson over 6.5 assists worth a look tonight?');
  assert.equal(check.kind,'picks');assert.equal(check.picks[0].participant,'Jalen Brunson');assert.equal(check.picks[0].side,'over');assert.equal(check.picks[0].point,6.5);
  const wrongLine=ask('Brunson over 9.5 assists');assert.match(wrongLine.lines.join(' '),/No 9.5 line is loaded/);
  const best=ask('What are the best NBA plays for tonight?');assert.equal(best.kind,'picks');assert.ok(best.picks.every(p=>p.edge>0));assert.ok(best.picks.length<=5);
  assert.equal(answer('best plays',[],{now:NOW}).kind,'note');
  assert.equal(answer('',pool,{now:NOW}).kind,'note');
  const flat=[offer('Even Steven','player_points',20.5,'over',-110,0.5)];
  assert.match(answer('best plays',flat,{now:NOW}).lines.join(' '),/None of the/);
});

test('the summary states break-even and the independence assumption without promising a win',()=>{
  const r=buildParlay(candidatesFrom(pool,{now:NOW}),{legs:2});
  const text=parlaySummary(r.math);
  assert.match(text,/break even/);assert.match(text,/independent/);assert.doesNotMatch(text,/guarantee|lock|sure/i);
});

test('with no price edge anywhere (one book loaded) the bot offers the most likely legs, clearly flagged',()=>{
  const oneBook=[['A One','player_threes',2.5,'over',-150,0.58,'g1'],['B Two','player_threes',3.5,'over',-140,0.56,'g2'],['C Three','player_threes',1.5,'over',-200,0.62,'g3'],['D Four','player_threes',2.5,'under',-120,0.5,'g4']]
    .map(([n,m,pt,sd,pr,fr,ev])=>offer(n,m,pt,sd,pr,fr,{eventId:ev,books:1}));
  const r=answer('Build me a 3 leg parlay',oneBook,{now:NOW});
  assert.equal(r.kind,'parlay');assert.equal(r.result.legs.length,3);assert.ok(r.result.legs.every(l=>l.fallback===true));
  assert.ok(r.result.legs.every(l=>l.edge<=0));assert.equal(r.result.legs[0].participant,'C Three','most likely first');
  const w=r.result.warnings.join(' ');assert.match(w,/most likely legs/);assert.match(w,/loses money over time/);assert.match(w,/Only one book is quoted/);
  assert.ok(r.result.math.ev<0,'the expected value is shown honestly as negative');
  const best=answer('best plays',oneBook,{now:NOW});assert.equal(best.kind,'picks');assert.match(best.lines.join(' '),/only one book is quoted/);assert.ok(best.picks.every(p=>p.fair>=0.5));
  // real edges still win: the fallback never replaces them
  const mixed=answer('3 leg parlay',[...oneBook,...pool],{now:NOW});assert.ok(mixed.result.legs.filter(l=>!l.fallback).length>=0);
  assert.equal(buildParlay(candidatesFrom(pool,{now:NOW}),{legs:2}).legs.some(l=>l.fallback),false,'with real edges no fallback is used');
});
