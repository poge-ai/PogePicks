import test from 'node:test';
import assert from 'node:assert/strict';
import {weekGroups,dayKey,dayLabel,gameTime} from '../public/game-picker.mjs';
const now=Date.parse('2026-10-29T20:00:00Z'),timeZone='America/Chicago',game=(startsAt,id)=>({homeTeam:'Chicago Bulls',awayTeam:'Boston Celtics',startsAt,...id?{id}:{}});
test('week grouping uses the viewer’s playing day across UTC midnight and labels today/tomorrow',()=>{
 const groups=weekGroups([game('2026-10-30T02:00:00Z'),game('2026-10-30T23:00:00Z')],[],{now,timeZone});
 assert.equal(groups[0].key,'2026-10-29');assert.equal(groups[0].games.length,1);assert.match(groups[0].label,/Today/);assert.equal(groups[1].games.length,1);assert.match(groups[1].label,/Tomorrow/);
 assert.equal(dayKey('2026-10-30T02:00:00Z',timeZone),'2026-10-29');
});
test('the seven-day window excludes started/out-of-window games, deduplicates fixtures and keeps unpriced games',()=>{
 const future=game(new Date(now+6*86400000).toISOString()),priced=game(new Date(now+86400000).toISOString(),'posted123');
 const groups=weekGroups([future,future,priced,game(new Date(now).toISOString()),game(new Date(now+7*86400000+1).toISOString())],[priced],{now,timeZone});
 const games=groups.flatMap(g=>g.games);assert.equal(games.length,2);assert.equal(games[0].id,'posted123');assert.equal(games[1].hasPrices,false);assert.equal(games[1].id,null);
});
test('day groups survive daylight-saving changes without moving a game to another playing day',()=>{
 const groups=weekGroups([game('2026-11-01T06:30:00Z'),game('2026-11-01T07:30:00Z')],[],{now:Date.parse('2026-10-31T18:00:00Z'),timeZone});
 const day=groups.find(g=>g.key==='2026-11-01');assert.equal(day.games.length,2);assert.match(day.label,/Sun, Nov 1/);
 assert.match(gameTime(day.games[0].startsAt,timeZone),/CDT/);assert.match(gameTime(day.games[1].startsAt,timeZone),/CST/);
});
test('all verified games remain visible beyond the old 32-game cutoff and wrong-time quotes never attach',()=>{
 const fixtures=Array.from({length:40},(_,i)=>game(new Date(now+(i+1)*3600000).toISOString()));
 const events=[game(new Date(now+1000).toISOString(),'wrong-time')];
 const games=weekGroups(fixtures,events,{now,timeZone}).flatMap(g=>g.games);assert.equal(games.length,40);assert.ok(games.every(g=>!g.hasPrices));
 assert.match(dayLabel('2026-11-05',{now,timeZone}),/Thu, Nov 5/);
});
test('player research keeps a started game across the local playing-day boundary without affecting other pickers',()=>{
 const fixture=game('2026-10-30T04:30:00Z'),clock=Date.parse('2026-10-30T06:30:00Z'),events=[{...fixture,id:'playing123'}];
 assert.equal(weekGroups([fixture],events,{now:clock,timeZone}).flatMap(g=>g.games).length,0);
 const games=weekGroups([fixture],events,{now:clock,timeZone,includeStarted:true}).flatMap(g=>g.games);assert.equal(games.length,1);assert.equal(games[0].id,'playing123');assert.equal(dayKey(games[0].startsAt,timeZone),'2026-10-29');
});
