import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {quoteAge,hideStaleQuotes,quoteSummary} from '../public/freshness.mjs';
const NOW=Date.parse('2026-10-27T12:00:00Z');
test('quote freshness never labels unknown and future as fresh',()=>{assert.equal(quoteAge(null,NOW).status,'unknown');assert.equal(quoteAge('2099-01-01',NOW).status,'unknown');assert.equal(quoteAge('not-a-date',NOW).status,'unknown');});
test('price age boundaries: recent, aging and stale',()=>{assert.equal(quoteAge(NOW-3*60000,NOW).status,'recent');assert.equal(quoteAge(NOW-9*60000,NOW).status,'aging');assert.equal(quoteAge(NOW-21*60000,NOW).status,'stale');assert.equal(quoteAge(NOW-20*60000,NOW).status,'aging');});
test('hide stale does not throw away unknown-priced offers',()=>{const rows=[{best:{updatedAt:new Date(NOW-90*60000).toISOString()}},{best:{updatedAt:new Date(NOW-10*60000).toISOString()}},{best:{updatedAt:null}}];assert.equal(hideStaleQuotes(rows,true,NOW).length,2);assert.deepEqual(quoteSummary(rows,NOW),{recent:0,aging:1,stale:1,unknown:1});});
