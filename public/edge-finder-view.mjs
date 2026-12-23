/** +EV / Arbitrage / Cheat sheet page. Built with textContent only; reads the prices already loaded in the page. */
import {plusEv,arbitrage,cheatSheet,priceText,arbWarning} from './edge-finder.mjs';

export function initEdgeFinder({getPool=()=>[],now=()=>Date.now()}={}){
  const $=id=>document.getElementById(id),root=$('edge-finder');
  if(!root)return {render(){}};
  const el=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
  let tab='ev';
  const pct=(v,d=1)=>`${(v*100).toFixed(d)}%`;
  const money=v=>`$${v.toFixed(2)}`;

  function table(headers,rows){
    const t=el('table',undefined,'edge-table'),head=el('tr');for(const h of headers)head.append(el('th',h));
    const thead=el('thead');thead.append(head);t.append(thead);const body=el('tbody');
    for(const cells of rows){const tr=el('tr');for(const c of cells){const td=el('td');if(c&&typeof c==='object'&&'text' in c){td.textContent=c.text;if(c.className)td.className=c.className;}else td.textContent=c;tr.append(td);}body.append(tr);}
    t.append(body);const wrap=el('div',undefined,'table-scroller');wrap.append(t);return wrap;
  }
  const evRow=c=>[`${c.participant}`,`${c.marketLabel} ${c.side} ${c.point}`,c.eventLabel||'\u2014',`${priceText(c.price)} ${c.bookmaker}`,pct(c.fair,0),{text:`+${pct(c.edge)}`,className:'edge-up'},{text:`${c.ev>=0?'+':''}${pct(c.ev)}`,className:'edge-up'},String(c.fairBooks)];
  const EV_HEAD=['Player','Line','Game','Best price','Fair chance','Edge','EV','Books'];

  function render(){
    const pool=getPool(),t=now(),summary=$('edge-summary'),out=$('edge-output');
    $('edge-stake-wrap').hidden=tab!=='arb';
    out.replaceChildren();
    const games=new Set(pool.map(o=>o.eventId)).size;
    summary.textContent=pool.length?`Using ${pool.length} loaded contracts from ${games} game${games===1?'':'s'}. Prices older than 20 minutes are ignored.`:'No odds loaded yet. Open Line shopping, choose a game and market, press Get current odds, then come back.';
    if(!pool.length)return;
    if(tab==='ev'){
      const market=$('edge-market').value||null,rows=plusEv(pool,{now:t,market});
      out.append(rows.length?table(EV_HEAD,rows.map(evRow)):el('p','No line beats the books\u2019 fair price right now. That is normal; most lines are priced efficiently.','helper-text'),
        el('p','Edge is how much better the best price is than the average no-vig price across books quoting that exact line. EV assumes that average is right. It is a price comparison, not a forecast of the result.','helper-text'));
    }else if(tab==='arb'){
      const stake=Math.min(100000,Math.max(1,Number($('edge-stake').value)||100)),rows=arbitrage(pool,{now:t,stake});
      out.append(rows.length?table(['Game','Market','Leg 1','Leg 2','Guaranteed margin','Profit on '+money(stake)],rows.map(r=>[r.eventLabel||'\u2014',`${r.marketLabel}: ${r.participant}${r.point!==null?` ${r.point}`:''}`,...r.legs.map(l=>`${l.side==='win'?l.selection:l.side} ${priceText(l.price)} at ${l.bookmaker}: stake ${money(l.stake)}`),{text:pct(r.margin,2),className:'edge-up'},{text:money(r.profit),className:'edge-up'}])):el('p','No arbitrage found in the loaded prices. Genuine two-way arbitrage is rare.','helper-text'),
        el('p',arbWarning,'helper-text edge-warn'));
    }else{
      const sheet=cheatSheet(pool,{now:t});
      if(!sheet.length)out.append(el('p','No lines beat the books\u2019 fair price right now.','helper-text'));
      for(const group of sheet){out.append(el('h4',group.label),table(EV_HEAD,group.rows.map(evRow)));}
    }
  }
  for(const button of root.querySelectorAll('[data-edge-tab]'))button.addEventListener('click',()=>{tab=button.dataset.edgeTab;for(const b of root.querySelectorAll('[data-edge-tab]'))b.setAttribute('aria-pressed',String(b===button));render();});
  $('edge-market').addEventListener('change',render);$('edge-stake').addEventListener('input',render);$('edge-refresh').addEventListener('click',render);
  render();
  return {render};
}
