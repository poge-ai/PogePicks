/** Verified fixtures grouped by the viewer's calendar day, including unpriced games. */
const DAY=86400000;
export const deviceZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
export function dayKey(when,timeZone=deviceZone()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(when)).map(p=>[p.type,p.value]));
 return `${parts.year}-${parts.month}-${parts.day}`;
}
export function dayLabel(key,{now=Date.now(),timeZone=deviceZone()}={}){
 const delta=Math.round((Date.parse(key+'T12:00:00Z')-Date.parse(dayKey(now,timeZone)+'T12:00:00Z'))/DAY);
 const label=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'}).format(new Date(key+'T12:00:00Z'));
 return (delta===0?'Today · ':delta===1?'Tomorrow · ':'')+label;
}
export const gameTime=(when,timeZone=deviceZone())=>new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(when));
const signature=g=>`${g.homeTeam}|${g.awayTeam}|${Date.parse(g.startsAt)}`;
export function weekGroups(fixtures=[],events=[],{now=Date.now(),days=7,timeZone=deviceZone(),includeStarted=false}={}){
 const upper=now+days*DAY,valid=g=>g&&g.homeTeam&&g.awayTeam&&g.homeTeam!==g.awayTeam&&Date.parse(g.startsAt)>(includeStarted?now-DAY:now)&&Date.parse(g.startsAt)<=upper;
 const priced=new Map(events.filter(g=>valid(g)&&typeof g.id==='string'&&g.id).map(g=>[signature(g),g]));
 const groups=new Map();
 for(let civil=Date.parse(dayKey(includeStarted?now-DAY:now,timeZone)+'T12:00:00Z'),end=Date.parse(dayKey(upper,timeZone)+'T12:00:00Z');civil<=end;civil+=DAY){const key=new Date(civil).toISOString().slice(0,10);groups.set(key,{key,label:dayLabel(key,{now,timeZone}),games:[]});}
 const seen=new Set();
 for(const game of fixtures.filter(valid).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt))){const key=signature(game);if(seen.has(key))continue;seen.add(key);const offer=priced.get(key);groups.get(dayKey(game.startsAt,timeZone))?.games.push({...game,id:offer?.id||null,hasPrices:!!offer});}
 return [...groups.values()];
}
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export function initGamePicker({day,select,note,onChange,now=()=>Date.now(),includeStarted=false}={}){
 let data={events:[],scheduleEvents:[]},disabled=false;
 function groups(){return weekGroups(data.scheduleEvents??data.events,data.events,{now:now(),days:data.windowDays||7,includeStarted});}
 const value=game=>game.id||(includeStarted?'history:'+signature(game):'');
 function render(preferred=select.value){
  const all=groups(),oldDay=day.value||'all';day.replaceChildren(new Option(includeStarted?'Playing now & next 7 days':'Next 7 days · all games','all'));
  for(const group of all)day.append(new Option(`${group.label} · ${group.games.length} game${group.games.length===1?'':'s'}`,group.key));
  day.value=all.some(g=>g.key===oldDay)?oldDay:'all';
  const visible=all.filter(g=>day.value==='all'||g.key===day.value),games=visible.flatMap(g=>g.games),available=games.filter(g=>g.hasPrices);
  select.replaceChildren(new Option(available.length?'Choose a matchup':games.length?'Prices not posted for these games':'No verified games for this day',''));
  for(const group of visible){if(!group.games.length)continue;const options=el('optgroup');options.label=group.label;
   for(const game of group.games){const started=Date.parse(game.startsAt)<=now(),option=new Option(`${group.label} · ${game.awayTeam} @ ${game.homeTeam} · ${gameTime(game.startsAt)}${started?' · '+(game.status||'Started'):''}${game.hasPrices?'':' · prices not posted'}`,value(game));option.disabled=!game.hasPrices&&!includeStarted;options.append(option);}select.append(options);
  }
  select.value=preferred&&games.some(g=>value(g)===preferred)?preferred:available[0]?.id||(includeStarted&&games.length?value(games[0]):'');
  day.disabled=disabled;select.disabled=disabled||!games.length;
  note.textContent=`${games.length} verified game${games.length===1?'':'s'} · ${available.length} with price-feed events · times in ${deviceZone()}. ${includeStarted?'Started games support full-game historical research, without live adjustments. Select an unpriced game to research your own target.':'Unpriced games are shown for planning and cannot be scanned yet.'}${data.scheduleWarning?' Schedule incomplete: '+data.scheduleWarning:''}`;
 }
 day.addEventListener('change',()=>{render();onChange?.();});select.addEventListener('change',()=>onChange?.());render();
 return {get availableGames(){return groups().flatMap(g=>g.games).map(game=>({...game}));},selectEvent(id){day.value='all';render(id);},get selectedEvent(){const found=groups().flatMap(g=>g.games).find(g=>value(g)===select.value);return found?{...found}:null;},setData(value){data=value;render();},clear(message='Load games first'){data={events:[],scheduleEvents:[]};render();select.replaceChildren(new Option(message,''));},setDisabled(value){disabled=value;day.disabled=value;select.disabled=value||!groups().some(g=>(day.value==='all'||g.key===day.value)&&g.games.length);}};
}
export function renderWeekSchedule(root,fixtures,options={}){
 root.replaceChildren();
 for(const group of weekGroups(fixtures,[],options)){const section=el('section');section.className='schedule-day';section.dataset.day=group.key;section.append(el('h3',group.label));
  for(const game of group.games){const row=el('div');row.className='schedule-item';const time=el('time',gameTime(game.startsAt,options.timeZone));time.dateTime=game.startsAt;row.append(el('strong',`${game.awayTeam} @ ${game.homeTeam}`),time);section.append(row);}
  if(!group.games.length){const empty=el('p','No verified upcoming games for this day.');empty.className='helper-text';section.append(empty);}root.append(section);
 }
}
