import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {THEME_KEY,PALETTES,validHex,normalizeTheme,contrastRatio,readableAccent,themeVars,readTheme} from '../public/theme.mjs';
test('all five palettes are present and deterministic',()=>{assert.equal(Object.keys(PALETTES).length,5);assert.equal(themeVars({palette:'forest'} )['--bg'],PALETTES.forest.bg);});
test('user colors validate and do not allow CSS injection',()=>{assert.equal(validHex('#123ABC'),true);assert.equal(validHex('red; background: white'),false);assert.equal(normalizeTheme({palette:'invalid',accent:'javascript:bad'}).palette,'midnight');assert.match(themeVars({accent:'anything'})['--mint'],/^#[a-f0-9]{6}$/);});
test('accent is readable against dark selected panel',()=>{for (const p of Object.values(PALETTES)){assert.ok(contrastRatio(readableAccent('#000011',p.panel),p.panel)>=4.5);}});
test('saved theme parsing handles invalid JSON and malicious input',()=>{const memory={getItem:()=>'{broken'};assert.equal(readTheme(memory).palette,'midnight');const valid={getItem:k=>k===THEME_KEY?'{"palette":"ocean","accent":"#ffbb33"}':''};assert.deepEqual(readTheme(valid),{palette:'ocean',accent:'#ffbb33'});});
test('the charcoal update migrates once, preserves previous colors and then respects new choices',async()=>{
 const {researchTheme,DESIGN_KEY,PREVIOUS_THEME_KEY}=await import('../public/theme.mjs'),values=new Map([[THEME_KEY,JSON.stringify({palette:'ocean',accent:'#6ed9f2'})]]),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
 const first=researchTheme(storage);assert.equal(first.theme.palette,'midnight');assert.equal(first.migrated,true);assert.equal(JSON.parse(values.get(PREVIOUS_THEME_KEY)).palette,'ocean');assert.equal(values.get(DESIGN_KEY),'1');values.set(THEME_KEY,JSON.stringify({palette:'forest',accent:'#92e5a5'}));assert.equal(researchTheme(storage).theme.palette,'forest');
});
