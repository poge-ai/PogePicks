import test from 'node:test';
import assert from 'node:assert/strict';
import {axisTicks,seriesSegments} from '../public/charts.mjs';
import {readingSize} from '../public/reading-view.mjs';
test('chart axes preserve small decimal values, negative handicaps and flat series',()=>{
 for(const [low,high] of [[0,1.5],[-3.5,2.5],[.12,.14],[12,12]]){const axis=axisTicks(low,high);assert.ok(axis.min<=low);assert.ok(axis.max>=high);assert.ok(axis.max>axis.min);assert.equal(new Set(axis.ticks).size,axis.ticks.length);}
});
test('line charts never connect observations across unobserved long gaps',()=>{
 const groups=seriesSegments([{time:0,value:0},{time:60000,value:1},{time:3600000,value:2}]);assert.equal(groups.length,2);assert.equal(groups[0].length,2);assert.equal(groups[1][0].value,2);
 assert.deepEqual(seriesSegments([]),[]);
});
test('only supported reading settings survive persistence',()=>{assert.equal(readingSize('large'),'large');assert.equal(readingSize('anything'),'comfortable');});
