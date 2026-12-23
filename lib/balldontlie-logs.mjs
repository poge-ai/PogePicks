/**
 * Optional NBA game-log source: the balldontlie API (https://docs.balldontlie.io). It needs your own API key and the
 * game-player-stats endpoint is on balldontlie's paid tiers, so it is used only when BALLDONTLIE_API_KEY is set.
 * Field names follow balldontlie's documentation: /v1/players (search), /v1/teams, /v1/stats with fg3m, min, pts, reb,
 * ast, stl, blk, turnover and a nested game {date, status, home_team_id, visitor_team_id}.
 * Only finished games are used; nothing is estimated.
 */
const BASE='https://api.balldontlie.io/v1';
const clean=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const COLUMNS={points:'pts',rebounds:'reb',assists:'ast',threes:'fg3m',steals:'stl',blocks:'blk',turnovers:'turnover'};
const ALIAS={BKN:'BRK',BRK:'BKN',CHA:'CHO',CHO:'CHA',PHX:'PHO',PHO:'PHX'};
const sameTeam=(a,b)=>a===b||ALIAS[a]===b||ALIAS[b]===a;
const minutesOf=v=>{const t=String(v??'').trim();const m=/^(\d{1,3}):(\d{2})$/.exec(t);if(m&&Number(m[2])<60)return Number(m[1])+Number(m[2])/60;const n=Number(t);return t!==''&&Number.isFinite(n)&&n>=0&&n<=70?n:null;};
const whole=v=>typeof v==='number'&&Number.isInteger(v)&&v>=0?v:null;

export function parseBalldontlieStats(payload,{name,id,team='',season,teams={},playerId,now=new Date()}={}){
  const list=Array.isArray(payload?.data)?payload.data:null;
  if(!list)throw Error('balldontlie returned an unexpected stats response.');
  const today=now.toISOString().slice(0,10),rows=[];
  for(const entry of list){
    const game=entry?.game,date=String(game?.date||'').slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today||game?.status!=='Final')continue;
    if(playerId!==undefined&&entry.player?.id!==undefined&&String(entry.player.id)!==String(playerId))continue;
    const minutes=minutesOf(entry.min);
    if(minutes===null||minutes===0)continue; // did not play
    const mine=entry.team?.id,home=game.home_team_id,away=game.visitor_team_id;
    if(![home,away].includes(mine))continue;
    const opponentId=mine===home?away:home,opponent=teams[opponentId]||'';
    if(!opponent)continue;
    const gameId=String(game.id??`${date}:${opponent}`);
    for(const [stat,column] of Object.entries(COLUMNS)){
      const value=whole(entry[column]);if(value===null)continue;
      rows.push({sport:'NBA',type:'player',name,playerId:String(id),team:entry.team?.abbreviation||team,opponent,date,gameId,stat,value,minutes,home:mine===home,season,source:'balldontlie API'});
    }
  }
  return rows;
}

export async function getBalldontlieLogs({name,id,team='',key=process.env.BALLDONTLIE_API_KEY,fetchImpl=fetch,now=new Date()}={}){
  if(!key)throw Error('No BALLDONTLIE_API_KEY is set.');
  const get=async path=>{
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
    try{const response=await fetchImpl(`${BASE}${path}`,{signal:ctrl.signal,headers:{Accept:'application/json',Authorization:key}});
      if(response.status===401||response.status===403)throw Error(`balldontlie refused the key (HTTP ${response.status}); the stats endpoint needs a paid tier.`);
      if(!response.ok)throw Error(`balldontlie HTTP ${response.status}`);return await response.json();}
    finally{clearTimeout(timer);}
  };
  const teamsPayload=await get('/teams');
  const teams=Object.fromEntries((teamsPayload.data||[]).filter(t=>Number.isInteger(t.id)&&t.abbreviation).map(t=>[t.id,t.abbreviation]));
  const parts=String(name).trim().split(/\s+/),search=encodeURIComponent(parts.at(-1)||name);
  const found=await get(`/players?search=${search}&per_page=100`);
  const wanted=clean(name),matches=(found.data||[]).filter(p=>clean(`${p.first_name} ${p.last_name}`)===wanted&&(!team||!p.team?.abbreviation||sameTeam(p.team.abbreviation,team)));
  if(matches.length!==1)throw Error(`balldontlie could not match ${name} to exactly one player.`);
  const playerId=matches[0].id,year=now.getUTCFullYear(),start=now.getUTCMonth()>=8?year:year-1,rows=[],used=[];
  for(const season of [start,start-1]){
    let cursor=null;
    for(let page=0;page<4;page++){
      const payload=await get(`/stats?player_ids[]=${playerId}&seasons[]=${season}&season_type=regular&per_page=100${cursor?`&cursor=${cursor}`:''}`);
      const parsed=parseBalldontlieStats(payload,{name,id,team,season,teams,playerId,now});
      if(parsed.length&&!used.includes(season))used.push(season);
      rows.push(...parsed);
      cursor=payload.meta?.next_cursor;if(!cursor)break;
    }
  }
  if(!rows.length)throw Error('balldontlie has no finished games for this player.');
  return {rows,seasons:used,source:'balldontlie API (your key)',providerIds:{espn:String(id),balldontlie:String(playerId)}};
}
