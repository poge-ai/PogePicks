/** NBA games, box scores and injury reports. All text goes in through textContent. */
export function initNbaGames({fetchImpl=globalThis.fetch?.bind(globalThis)}={}){
  const $=id=>document.getElementById(id),root=$('nba-games');
  if(!root||!fetchImpl)return {open(){}};
  const el=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
  let injuries=null,injuriesError='',loadedDay='',selected='',token=0;
  const todayEt=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'});
  const get=async url=>{const r=await fetchImpl(url,{headers:{Accept:'application/json'}});const body=await r.json().catch(()=>null);if(!r.ok||!body)throw Error(body?.error||'unavailable');return body;};

  function gameCard(game){
    const b=el('button',undefined,'ng-game');b.type='button';b.dataset.id=game.id;b.setAttribute('aria-pressed',String(game.id===selected));
    const score=game.status.state==='pre'?'':`${game.away.score??'\u2013'}\u2013${game.home.score??'\u2013'}`;
    b.append(el('strong',`${game.away.code} @ ${game.home.code}`),el('span',score,'ng-score'),el('small',game.status.detail||(game.status.state==='pre'?new Date(game.date).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'')));
    b.addEventListener('click',()=>selectGame(game.id));return b;
  }
  async function loadGames(){
    const day=($('ng-date').value||todayEt()).replaceAll('-','');loadedDay=day;
    $('ng-games').replaceChildren(el('p','Loading games\u2026','helper-text'));
    try{
      const data=await get(`/api/nba/games?date=${day}`);
      $('ng-games').replaceChildren(...(data.games.length?data.games.map(gameCard):[el('p','No NBA games on this date.','helper-text')]));
      $('ng-stale').textContent=data.stale?'Showing the last saved copy: the source did not answer.':'';
    }catch(error){$('ng-games').replaceChildren(el('p',`Games are unavailable (${error.message}). Try again shortly.`,'helper-text'));}
  }
  const cell=(tag,value,className)=>el(tag,value===''||value===undefined?'\u2014':value,className);
  function boxTable(team,labels){
    const wrap=el('div',undefined,'table-scroller'),t=el('table',undefined,'ng-table'),head=el('tr');
    for(const h of ['Player',...labels])head.append(el('th',h));
    const thead=el('thead');thead.append(head);t.append(thead);const body=el('tbody');
    for(const p of team.players){
      const tr=el('tr',undefined,p.played?'':'ng-dnp');
      const name=el('td',undefined,'ng-name');name.append(el('strong',p.name),el('small',`${p.position}${p.starter?' \u00b7 starter':''}`));tr.append(name);
      if(p.played)for(const l of labels)tr.append(cell('td',p.stats[l],l==='PTS'?'ng-pts':''));
      else{const td=el('td',p.reason?`Did not play: ${p.reason}`:'Did not play');td.colSpan=labels.length;tr.append(td);}
      body.append(tr);
    }
    t.append(body);wrap.append(t);return wrap;
  }
  function injuryBlock(codes){
    const box=el('div',undefined,'ng-injuries');box.append(el('h4','Injury report'));
    if(injuriesError){box.append(el('p',`Injury report unavailable (${injuriesError}).`,'helper-text'));return box;}
    if(!injuries){box.append(el('p','Loading\u2026','helper-text'));return box;}
    const rows=injuries.teams.filter(t=>codes.includes(t.code));
    if(!rows.length)box.append(el('p','No injuries listed for these teams.','helper-text'));
    for(const team of rows){
      box.append(el('h5',team.name||team.code));const list=el('ul',undefined,'ng-inj-list');
      for(const p of team.players){const li=el('li');li.append(el('strong',p.name),el('span',p.status,`ng-status ${/^out/i.test(p.status)?'out':/day|quest|doubt|prob/i.test(p.status)?'dtd':''}`),el('small',[p.detail,p.comment].filter(Boolean).join(' \u00b7 ')));list.append(li);}
      box.append(list);
    }
    box.append(el('p',injuries.source,'helper-text'));return box;
  }
  async function selectGame(id){
    selected=id;const mine=++token;
    for(const b of $('ng-games').querySelectorAll('.ng-game'))b.setAttribute('aria-pressed',String(b.dataset.id===id));
    const out=$('ng-detail');out.replaceChildren(el('p','Loading box score\u2026','helper-text'));
    if(!injuries&&!injuriesError)get('/api/nba/injuries').then(d=>{injuries=d;},e=>{injuriesError=e.message;}).finally(()=>{if(token===mine&&box)render();});
    let box=null;
    const render=()=>{if(!box)return;out.replaceChildren(el('h3',`${box.teams[0].code} ${box.teams[0].score??''} \u2013 ${box.teams[1].score??''} ${box.teams[1].code}`),el('p',box.status.detail||'','helper-text'),
      ...box.teams.flatMap(t=>[el('h4',`${t.name||t.code}${t.home?' (home)':''}`),boxTable(t,box.labels)]),injuryBlock(box.teams.map(t=>t.code)),el('p',`${box.source}. Final box scores are accepted only when each team's player points add up to its final score.`,'helper-text'));};
    try{box=await get(`/api/nba/box-score?event=${encodeURIComponent(id)}`);if(token!==mine)return;render();}
    catch(error){if(token===mine)out.replaceChildren(el('p',`This box score is unavailable (${error.message}).`,'helper-text'));}
  }
  $('ng-date').value=todayEt();
  $('ng-date').addEventListener('change',loadGames);$('ng-refresh').addEventListener('click',loadGames);
  return {open(){if(loadedDay!==($('ng-date').value||'').replaceAll('-','')||!$('ng-games').children.length)loadGames();}};
}
