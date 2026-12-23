import test from 'node:test';import assert from 'node:assert/strict';
import {parseBalldontlieStats,getBalldontlieLogs} from '../lib/balldontlie-logs.mjs';

// Fixtures follow balldontlie's documented fields.
const NOW=new Date('2026-12-23T18:00:00Z'),teams={1:'ATL',2:'BOS',20:'NYK',3:'BKN'};
const stat=(o={})=>({min:'34:12',pts:25,reb:4,ast:6,stl:1,blk:0,turnover:2,fg3m:4,fg3a:9,team:{id:20,abbreviation:'NYK'},player:{id:115},game:{id:9001,date:'2026-12-20',status:'Final',home_team_id:20,visitor_team_id:2},...o});

test('rows keep real 3-pointer values, the opponent and home/away; DNPs and unfinished games are skipped',()=>{
  const rows=parseBalldontlieStats({data:[stat(),stat({min:'',game:{id:9002,date:'2026-12-18',status:'Final',home_team_id:3,visitor_team_id:20}}),stat({game:{id:9003,date:'2026-12-22',status:'3rd Qtr',home_team_id:20,visitor_team_id:2}}),stat({game:{id:9004,date:'2027-01-05',status:'Final',home_team_id:20,visitor_team_id:2}}),stat({min:'0',game:{id:9005,date:'2026-12-10',status:'Final',home_team_id:20,visitor_team_id:2}})]},{name:'Jalen Brunson',id:'3934672',team:'NYK',season:2026,teams,playerId:115,now:NOW});
  const three=rows.filter(r=>r.stat==='threes');assert.equal(three.length,1);assert.equal(three[0].value,4);assert.equal(three[0].opponent,'BOS');assert.equal(three[0].home,true);assert.equal(three[0].date,'2026-12-20');
  assert.equal(rows.filter(r=>r.stat==='points')[0].value,25);assert.ok(Math.abs(three[0].minutes-34.2)<0.01);assert.equal(three[0].source,'balldontlie API');
});
test('missing values are skipped, never zero; unknown teams and wrong players are skipped; bad payloads throw',()=>{
  const rows=parseBalldontlieStats({data:[stat({fg3m:null}),stat({game:{id:9010,date:'2026-12-01',status:'Final',home_team_id:20,visitor_team_id:99}}),stat({player:{id:7},game:{id:9011,date:'2026-12-02',status:'Final',home_team_id:20,visitor_team_id:2}})]},{name:'A B',id:'1',team:'NYK',season:2026,teams,playerId:115,now:NOW});
  assert.equal(rows.filter(r=>r.stat==='threes').length,0);assert.equal(rows.filter(r=>r.stat==='points').length,1);
  assert.throws(()=>parseBalldontlieStats({},{}),/unexpected/);
});
test('lookup resolves exactly one player, sends the key, pages, and explains refusals',async()=>{
  const calls=[],fetchImpl=async (url,opts)=>{calls.push([url,opts.headers.Authorization]);
    if(url.endsWith('/teams'))return Response.json({data:[{id:20,abbreviation:'NYK'},{id:2,abbreviation:'BOS'}]});
    if(url.includes('/players?'))return Response.json({data:[{id:115,first_name:'Jalen',last_name:'Brunson',team:{abbreviation:'NYK'}},{id:116,first_name:'Other',last_name:'Brunson',team:{abbreviation:'DAL'}}]});
    if(url.includes('/stats?')&&url.includes('seasons[]=2026'))return Response.json({data:[stat()],meta:{next_cursor:null}});
    return Response.json({data:[],meta:{}});};
  const r=await getBalldontlieLogs({name:'Jalen Brunson',id:'3934672',team:'NYK',key:'k123',fetchImpl,now:NOW});
  assert.deepEqual(r.seasons,[2026]);assert.ok(r.rows.some(x=>x.stat==='threes'&&x.value===4));assert.ok(calls.every(c=>c[1]==='k123'));assert.equal(r.providerIds.balldontlie,'115');
  await assert.rejects(()=>getBalldontlieLogs({name:'Jalen Brunson',key:'',fetchImpl}),/No BALLDONTLIE_API_KEY/);
  await assert.rejects(()=>getBalldontlieLogs({name:'Jalen Brunson',id:'1',team:'NYK',key:'k',fetchImpl:async()=>new Response('{}',{status:401}),now:NOW}),/refused the key.*paid tier/);
  await assert.rejects(()=>getBalldontlieLogs({name:'Nobody Here',id:'1',team:'NYK',key:'k',fetchImpl,now:NOW}),/exactly one player/);
});
