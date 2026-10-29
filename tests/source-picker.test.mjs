import test from 'node:test';
import assert from 'node:assert/strict';
import {sourcePreference,sourceRaw,sourceExplanation,sourceForProfile,resolveBookSelection} from '../public/bookmakers.mjs';
test('individual exchange requests keep Polymarket and Polymarket US distinct',()=>{
 assert.equal(resolveBookSelection('polymarket').value,'polymarket');assert.equal(resolveBookSelection('custom:polymarket_us').value,'polymarket_us');
 assert.deepEqual(resolveBookSelection('custom:polymarket_us,polymarket').keys,['polymarket','polymarket_us']);assert.match(sourceExplanation('polymarket'),/through The Odds API/);
});
test('legacy source preferences migrate without replacing an empty explicit selection',()=>{
 const old=sourcePreference({preset:'custom',keys:['polymarket','fake','polymarket']});assert.equal(sourceRaw(old),'custom:polymarket');
 const empty=sourcePreference({preset:'custom',keys:[]});assert.equal(sourceRaw(empty),'custom:');assert.throws(()=>resolveBookSelection(sourceRaw(empty)));assert.match(sourceExplanation(sourceRaw(empty)),/not been replaced/);
 assert.equal(sourceRaw(sourcePreference({preset:'custom:polymarket'})),'custom:polymarket');assert.equal(sourceRaw(sourcePreference({preset:'us_ex'})),'us_ex');
});
test('profiles reject incompatible named requests before spending a price lookup',()=>{
 assert.throws(()=>sourceForProfile('polymarket',{books:['fanduel']}),error=>error.code==='SOURCE_PROFILE_CONFLICT');
 const match=sourceForProfile('custom:polymarket,fanduel',{books:['polymarket']});assert.equal(match.effective.id,'custom:polymarket');assert.match(match.notice,/limits/);assert.equal(match.requested.keys.length,2);
 assert.equal(sourceForProfile('us',{books:['fanduel']}).effective.id,'us');
});
