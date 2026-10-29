import test from 'node:test';
import assert from 'node:assert/strict';
import {createNbaApi} from '../lib/nba-api.mjs';
import {routeNbaApi} from '../lib/nba-http.mjs';
import {nbaOpenApi} from '../lib/nba-openapi.mjs';
test('invalid NBA research parameters are rejected before any source request',async()=>{
 let calls=0;const api=createNbaApi({roster:async()=>{calls++;throw Error('Should never fetch');},teamLogs:async()=>{calls++;throw Error('Should never fetch');}});
 const route=path=>routeNbaApi(new URL('http://localhost/api/v1/nba'+path),api);
 for(const path of ['/players/espn:123/form?team=CHI&stat=made_up','/players/espn:123/form?team=CHI&window=999','/players/espn:123/form?team=CHI&line=0x100','/players/espn:123/form?team=CHI&opponent=FAKE','/head-to-head?team=CHI&opponent=BOS&line=invalid','/head-to-head?team=CHI&opponent=BOS&seasons=9'])assert.equal((await route(path)).status,400,path);
 assert.equal(calls,0);
});
test('NBA routes reject ambiguous query strings and undocumented parameters',async()=>{
 const api=createNbaApi(),route=path=>routeNbaApi(new URL('http://localhost/api/v1/nba'+path),api);
 for(const path of ['/teams?league=NFL','/teams/CHI/roster?url=https://example.com','/schedule?days=1&days=14','/schedule?refresh=true','/teams/CHI/games?seasons=2&seasons=5'])assert.equal((await route(path)).status,400,path);
});
test('NBA API never forwards provider exception text or credentials into its error envelope',async()=>{
 const api=createNbaApi({roster:async()=>{throw Object.assign(Error('secret-key-in-upstream-url'),{status:401});}});
 const result=await routeNbaApi(new URL('http://localhost/api/v1/nba/teams/CHI/roster'),api);assert.equal(result.status,502);assert.equal(result.body.error.code,'SOURCE_UNAVAILABLE');assert.equal(JSON.stringify(result).includes('secret-key'),false);
});
test('NBA OpenAPI advertises only implemented routes and explicit local source/cache semantics',async()=>{
 const doc=nbaOpenApi();assert.equal(doc.openapi,'3.1.0');assert.equal(doc.servers[0].url,'/api/v1/nba');assert.equal(Object.keys(doc.paths).length,10);assert.ok(doc.paths['/players/{playerId}/form'].get.parameters.some(p=>p.name==='opponent'));
 const result=await routeNbaApi(new URL('http://localhost/api/v1/nba/openapi.json'),createNbaApi());assert.deepEqual(result.body,doc);
});
