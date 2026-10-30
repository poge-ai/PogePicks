import test from 'node:test';import assert from 'node:assert/strict';
import {parseOpenFootball,parseFootballData,reconcileSoccerHistory,createSoccerArchives,soccerName} from '../lib/soccer-archives.mjs';
import {soccerResearch} from '../public/soccer-model.mjs';
const now=Date.parse('2026-10-30T12:00:00Z'),teams=[{id:'espn:team:1',name:'Manchester United'},{id:'espn:team:2',name:'Tottenham Hotspur'}],home=teams[0],away=teams[1];
const raw={matches:[{date:'2026-10-24',team1:'Man United',team2:'Tottenham',score:{ft:[2,1],ht:[0,0]}}]},row=parseOpenFootball(raw,{league:'eng.1',season:2026,now})[0],native={id:'espn:game:10',league:'eng.1',season:2026,startsAt:'2026-10-24T15:00:00.000Z',home,away,status:'final',fullTime:{home:2,away:1},halfTime:null},source={source:'Archive fixture',url:'https://example.test/results',rows:[row],fetchedAt:'2026-10-30T11:00:00Z',season:2026};
const context={league:'eng.1',teamId:home.id,teams};
test('archive parsers preserve recorded zero half-times, exclude future/unplayed scores and validate calendar dates',()=>{
 const parsed=parseOpenFootball({matches:[...raw.matches,{...raw.matches[0],date:'2026-10-31'},{...raw.matches[0],date:'2026-02-30'},{...raw.matches[0],score:{}},{...raw.matches[0],score:{ft:[1,1],ht:[2,0]}}]},{league:'eng.1',season:2026,now});assert.equal(parsed.length,1);assert.deepEqual(parsed[0].halfTime,{home:0,away:0});
 const csv='Div,Date,HomeTeam,AwayTeam,FTHG,FTAG,HTHG,HTAG\nE0,24/10/2026,Man United,Tottenham,2,1,0,0\nE0,25/10/2026,Man United,Tottenham,1,1,,\nSP1,24/10/2026,Man United,Tottenham,2,1,1,0\n';const rows=parseFootballData(csv,{league:'eng.1',season:2026,division:'E0',now});assert.equal(rows.length,2);assert.equal(rows[1].halfTime,null);assert.throws(()=>parseFootballData('random,data\na,b',{}));
});
test('cross-source backfill requires exact canonical clubs/date and matching FT; shared meetings count once',()=>{
 const result=reconcileSoccerHistory([native],[source],context);assert.equal(result.games.length,1);assert.equal(result.games[0].id,native.id);assert.deepEqual(result.games[0].halfTime,{home:0,away:0});assert.equal(result.integrity.halfTimesAdded,1);assert.equal(result.games[0].halfTimeSource.source,'Archive fixture');assert.equal(native.halfTime,null);assert.equal(soccerName('Manchester United FC'),soccerName('Man United'));assert.equal(soccerName('Tottenham Hotspur'),soccerName('Tottenham'));
 const ambiguous=reconcileSoccerHistory([native],[source],{...context,teams:[...teams,{id:'espn:team:3',name:'Man United'}]});assert.equal(ambiguous.games[0].halfTime,null);
});
test('disagreeing FT or HT excludes the match instead of selecting a convenient score',()=>{
 for(const changes of [{fullTime:{home:3,away:1}},{halfTime:{home:1,away:0}}]){const n={...native,halfTime:{home:0,away:0}},result=reconcileSoccerHistory([n],[{...source,rows:[{...row,...changes}]}],context);assert.equal(result.games.length,0);assert.equal(result.integrity.conflictingMatches,1);}
});
test('archive-only missing-season history retains day precision and never becomes an upcoming fixture',()=>{
 const r=reconcileSoccerHistory([],[source],{...context,missingSeasons:[2026]});assert.equal(r.games.length,1);assert.equal(r.games[0].datePrecision,'day');assert.equal(r.games[0].date,'2026-10-24');assert.equal(r.games[0].status,'final');assert.equal(reconcileSoccerHistory([],[source],context).games.length,0);
});
test('supplementary source failures preserve verified native scores and expose their own coverage',()=>{
 const r=reconcileSoccerHistory([native],[{...source,rows:[],error:'offline',dataThrough:null}],context);assert.equal(r.games.length,1);assert.equal(r.games[0].halfTime,null);assert.equal(r.sourceDetails[0].available,false);assert.equal(r.sourceDetails[0].dataThrough,null);
});
test('archive loads coalesce by source/competition/season and never accept client URLs',async()=>{
 let calls=0;const reader=createSoccerArchives({now:()=>now,fetchImpl:async url=>{calls++;assert.ok(String(url).startsWith('https://raw.githubusercontent.com/openfootball/')||String(url).startsWith('https://www.football-data.co.uk/mmz4281/'));return String(url).endsWith('.json')?Response.json(raw):new Response('unavailable',{status:503});}});const [a,b]=await Promise.all([reader.load('eng.1',[2026]),reader.load('eng.1',[2026])]);assert.equal(calls,2);assert.equal(a[0].rows.length,1);assert.deepEqual(a,b);await reader.load('eng.1',[2026]);assert.equal(calls,2);assert.deepEqual(await reader.load('https://example.test',[2026]),[]);
});
test('old but freshly downloaded soccer archives cannot pass the recent-appearance requirement',()=>{
 const games=Array.from({length:30},(_,i)=>({...native,id:'espn:game:'+i,startsAt:new Date(now-(25+i)*86400000).toISOString(),home:i%2?away:home,away:i%2?home:away,halfTime:{home:0,away:0}})),event={...native,id:'espn:game:next',startsAt:new Date(now+86400000).toISOString()};const r=soccerResearch({event,homeGames:games,awayGames:games,asOf:new Date(now).toISOString(),side:'over',line:.5});assert.equal(r.evidenceReady,false);assert.match(r.reasons.join(' '),/21 days/);
});
