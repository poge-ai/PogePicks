import test from 'node:test';
import assert from 'node:assert/strict';
import {decimalOdds,americanOdds,normalizeLeg,addComboLeg,comboTotals,parseSavedCombo,legLabel,MAX_LEGS} from '../public/combo.mjs';
const leg=(participant='Player A',more={})=>({sport:'NBA',participant,market:'player_points',side:'over',line:24.5,price:-110,...more});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12*Math.max(1,Math.abs(b)),`${a} != ${b}`);

test('positive, negative and even American prices convert and round-trip correctly',()=>{
  close(decimalOdds(-110),21/11);close(decimalOdds('+150'),2.5);
  close(decimalOdds('−110'),21/11);
  assert.equal(decimalOdds(100),2);assert.equal(decimalOdds(-100),2);
  for(const price of [-100000,-200,-110,100,150,100000])close(americanOdds(decimalOdds(price)),price===-100?100:price);
  assert.equal(americanOdds(1),null);assert.equal(americanOdds(Infinity),null);
});
test('rejects blank, zero, noncanonical and out-of-range price input',()=>{
  for(const price of ['',null,undefined,true,0,99,-99,'abc','Infinity',Infinity,NaN,'0x100','1e3',100001])assert.equal(decimalOdds(price),null,String(price));
});
test('combined prices calculate stake-inclusive return and net profit, not a forecast',()=>{
  const result=comboTotals([leg('A',{price:150,eventId:'a'}),leg('B',{price:-200,eventId:'b'})],20);
  assert.equal(result.available,true);close(result.decimal,3.75);close(result.american,275);
  close(result.totalReturn,75);close(result.profit,55);close(result.priceImplied,1/3.75);
  assert.equal(comboTotals([leg()],10).available,false);
  assert.equal(comboTotals([],10).available,false);
  assert.equal(comboTotals([leg('A'),leg('B')],0).totalReturn,0);
});
test('invalid stake disables returns while invalid leg prices disable the whole calculation',()=>{
  for(const stake of ['',null,NaN,-1,1000001]){
    const result=comboTotals([leg('A'),leg('B')],stake);
    assert.equal(result.available,true);assert.equal(result.stakeValid,false);assert.equal(result.profit,null);
  }
  for(const price of [null,'',-1,'bad'])assert.equal(comboTotals([leg('A'),leg('B',{price})],10).available,false);
});
test('duplicates, opposite sides and repeated same-player markets are rejected across books and sources',()=>{
  const first=normalizeLeg(leg('Player A',{eventId:'game1',bookmaker:'Book A'}));
  for(const extra of [{},{side:'under'},{line:25.5},{bookmaker:'Book B'},{eventId:'',eventLabel:'Same game, manually entered'}]){
    assert.throws(()=>addComboLeg([first],leg('Player A',{eventId:'game1',...extra})),/already in/);
  }
  assert.equal(addComboLeg([first],leg('Player A',{eventId:'game2'})).length,2);
  assert.equal(addComboLeg([first],leg('Player A',{eventId:'game1',market:'player_assists'})).length,2);
  assert.equal(comboTotals([first,first],10).available,false);
});
test('NBA validation, moneyline/spread rules and leg limit protect the pilot scope',()=>{
  assert.throws(()=>normalizeLeg(leg('A',{sport:'NFL'})),/NBA/);
  assert.throws(()=>normalizeLeg(leg('',{})),/player/);
  assert.throws(()=>normalizeLeg(leg('A',{market:'__proto__'})),/market/);
  for(const line of ['',null,-1,NaN])assert.throws(()=>normalizeLeg(leg('A',{line})),/line/);
  const money=normalizeLeg(leg('Chicago Bulls',{market:'h2h',line:'',price:150}));
  assert.equal(money.line,null);assert.equal(money.side,'win');assert.match(legLabel(money),/to win/);
  const spread=normalizeLeg(leg('Chicago Bulls',{market:'spreads',line:-3.5}));
  assert.equal(spread.side,'spread');assert.match(legLabel(spread),/-3.5/);
  const full=Array.from({length:MAX_LEGS},(_,i)=>normalizeLeg(leg('Player '+i)));
  assert.throws(()=>addComboLeg(full,leg('Extra')),/up to 10/);
  assert.equal(comboTotals([...full,leg('Extra')],10).available,false);
});
test('warns about same-game correlation, repeated athletes, mixed books and stale or unknown quotes',()=>{
  const result=comboTotals([leg('Player A',{eventId:'1',bookmaker:'A',source:'odds',quotedAt:'2020-01-01T00:00:00Z'}),leg('Player A',{eventId:'1',market:'player_assists',bookmaker:'B',source:'odds'})],10);
  assert.ok(result.warnings.some(w=>w.includes('Same-game')));
  assert.ok(result.warnings.some(w=>w.includes('same player')));
  assert.ok(result.warnings.some(w=>w.includes('span sportsbooks')));
  assert.ok(result.warnings.some(w=>w.includes('stale')));
  const manual=comboTotals([leg('A'),leg('B')],10);
  assert.ok(manual.warnings.some(w=>w.includes('manually')));
});
test('saved combos restore validated plays only and never retain extra secret-like fields',()=>{
  const raw=JSON.stringify({legs:[leg('A',{privateKey:'not-a-real-secret'}),leg('B')],stake:0});
  const saved=parseSavedCombo(raw);
  assert.equal(saved.legs.length,2);assert.equal(saved.stake,0);
  assert.equal(Object.hasOwn(saved.legs[0],'privateKey'),false);
  assert.equal(normalizeLeg(leg(' A  Name ',{price:'−110'})).participant,'A Name');
  for(const raw of ['bad',JSON.stringify({legs:[leg('A'),leg('A')]}),JSON.stringify({legs:[leg('A',{sport:'NFL'})]}),JSON.stringify({legs:[leg('A',{price:0})]})])assert.deepEqual(parseSavedCombo(raw),{legs:[],stake:10});
});
test('opposing same-game team moneylines and non-overlapping spreads cannot form a winning combo',()=>{
  const home=normalizeLeg(leg('Chicago Bulls',{market:'h2h',eventId:'game1'}));
  assert.throws(()=>addComboLeg([home],leg('Boston Celtics',{market:'h2h',eventId:'game1'})),/cannot both win/);
  assert.equal(comboTotals([home,leg('Boston Celtics',{market:'h2h',eventId:'game1'})],10).available,false);
  assert.equal(addComboLeg([home],leg('Boston Celtics',{market:'h2h',eventId:'game2'})).length,2);
  const spread=normalizeLeg(leg('Chicago Bulls',{market:'spreads',line:-3.5,eventId:'game1'}));
  assert.throws(()=>addComboLeg([spread],leg('Boston Celtics',{market:'spreads',line:3.5,eventId:'game1'})),/cannot both win/);
  assert.equal(addComboLeg([spread],leg('Boston Celtics',{market:'spreads',line:4.5,eventId:'game1'})).length,2);
});
