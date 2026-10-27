import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSchedulePayload,reconcileOddsEvents} from '../lib/schedule.mjs';
const NOW=Date.parse('2026-10-27T12:00:00Z');
const start='2026-10-29T00:15:00.000Z';
const event=(home,away,time=start,state='pre')=>({date:time,status:{type:{state,completed:state==='post'}},competitions:[{date:time,competitors:[{homeAway:'home',team:{displayName:home}},{homeAway:'away',team:{displayName:away}}]}]});
test('official schedule rejects past, completed, league-mismatched and duplicate events',()=>{
 const games=parseSchedulePayload({events:[
  event('Chicago Bulls','Boston Celtics'),event('Chicago Bulls','Boston Celtics'),
  event('Chicago Bears','Green Bay Packers'),event('Chicago Bulls','Boston Celtics','2026-10-20T00:15:00Z'),
  event('Chicago Bulls','Boston Celtics',start,'post'),
  event('Chicago Bulls','Boston Celtics','2026-12-01T00:15:00Z')
 ]},'NBA',NOW);
 assert.equal(games.length,1);
 assert.equal(games[0].startsAt,start);
 assert.throws(()=>parseSchedulePayload({bad:[]},'NBA',NOW),/invalid event/);
});
test('odds match must use correct opponents and time; suspicious rows excluded',()=>{
 const verified=parseSchedulePayload({events:[event('Chicago Bulls','Boston Celtics')]},'NBA',NOW);
 const entrants=[
 {id:'correct',home_team:'Chicago Bulls',away_team:'Boston Celtics',commence_time:start},
 {id:'wrongdate',home_team:'Chicago Bulls',away_team:'Boston Celtics',commence_time:'2026-10-31T00:15:00Z'},
 {id:'wrongteams',home_team:'Chicago Bulls',away_team:'Miami Heat',commence_time:start},
 {id:'past',home_team:'Chicago Bulls',away_team:'Boston Celtics',commence_time:'2026-10-20T00:15:00Z'}];
 const actual=reconcileOddsEvents(entrants,verified,'NBA',NOW);
 assert.deepEqual(actual.map(g=>g.id),['correct']);
});
test('ESPN alternative naming and unscheduled future fixtures',()=>{
 const games=parseSchedulePayload({events:[event('LA Clippers','Chicago Bulls')]},'NBA',NOW);
 assert.equal(games.length,1);
 assert.equal(reconcileOddsEvents([{id:'aliasok',home_team:'Los Angeles Clippers',away_team:'Chicago Bulls',commence_time:start}],games,'NBA',NOW).length,1);
});
