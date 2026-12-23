/** Responsive charts with legible labels, real zeroes, keyboard detail and explicit gaps. */
const NS='http://www.w3.org/2000/svg',plots=new Map();
const num=(value,digits=2)=>Number(value.toFixed(digits)).toLocaleString('en-US');
export function axisTicks(low,high,count=4){
 if(!Number.isFinite(low)||!Number.isFinite(high))return {min:0,max:1,ticks:[0,.25,.5,.75,1]};
 if(low===high){const pad=Math.max(Math.abs(low)*.1,1);low-=pad;high+=pad;}
 const rough=(high-low)/count,power=10**Math.floor(Math.log10(rough)),step=[1,2,2.5,5,10].find(n=>n*power>=rough)*power;
 const min=Math.floor(low/step)*step,max=Math.ceil(high/step)*step,ticks=[];
 for(let i=0;i<=Math.round((max-min)/step);i++)ticks.push(Number((min+i*step).toPrecision(12)));
 return {min,max,ticks};
}
export function seriesSegments(points,gapMs=30*60000){
 const groups=[];for(const point of points){if(!groups.length||point.time-groups.at(-1).at(-1).time>gapMs)groups.push([]);groups.at(-1).push(point);}return groups;
}
function shape(svg,tag,attrs,text){const n=document.createElementNS(NS,tag);for(const [key,value] of Object.entries(attrs))n.setAttribute(key,String(value));if(text!==undefined)n.textContent=text;svg.append(n);return n;}
function detail(svg){let n=svg.nextElementSibling;if(!n?.classList.contains('chart-detail')){n=document.createElement('p');n.className='chart-detail';n.setAttribute('role','status');n.setAttribute('aria-live','polite');svg.after(n);}return n;}
function mount(svg,config){
 let plot=plots.get(svg);if(!plot){plot={svg,config,index:null};plot.observer=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width;if(width!==plot.lastWidth){plot.lastWidth=width;draw(plot);}});plot.observer.observe(svg.parentElement);plots.set(svg,plot);}else{plot.config=config;plot.index=null;}
 draw(plot);
}
function draw(plot){
 const {svg,config}=plot;if(!svg.isConnected)return;
 const font=document.documentElement.dataset.reading==='large'?16:14,viewport=Math.max(200,Math.floor((svg.parentElement.clientWidth||600)-(parseFloat(getComputedStyle(svg.parentElement).paddingLeft)||0)-(parseFloat(getComputedStyle(svg.parentElement).paddingRight)||0))),bars=config.kind==='bars';
 const data=(config.points||[]).filter(p=>Number.isFinite(p.value)&&(!bars?Number.isFinite(p.time):true)),w=bars?Math.max(viewport,80+data.length*(font===16?44:40)):viewport,h=bars?310:250;
 svg.replaceChildren();svg.style.width=w+'px';svg.style.height=h+'px';svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('preserveAspectRatio','xMinYMin meet');svg.dataset.chartKind=config.kind;
 svg.setAttribute('role','group');svg.setAttribute('aria-label',config.label||'Recorded observations');shape(svg,'title',{},config.label||'Recorded observations');
 const readout=detail(svg);if(!data.length){shape(svg,'text',{x:w/2,y:h/2,'text-anchor':'middle',fill:'var(--muted)','font-size':font},'No recorded observations');readout.textContent='No data available for this selection.';return;}
 const left=font*3.8,right=20,top=34,bottom=bars?64:48,plotW=w-left-right,plotH=h-top-bottom;
 let low=bars?0:Math.min(...data.map(p=>p.value)),high=Math.max(...data.map(p=>p.value),bars&&Number.isFinite(config.line)?config.line:0);
 if(!bars){const pad=Math.max(.25,(high-low)*.12);low-=pad;high+=pad;}else high=Math.max(1,high*1.15);
 const axis=axisTicks(low,high),y=value=>top+plotH-(value-axis.min)/(axis.max-axis.min)*plotH;
 const digits=Math.min(6,Math.max(2,Math.ceil(-Math.log10(Math.abs(axis.ticks[1]-axis.ticks[0])||1))+1));
 for(const tick of axis.ticks){const yy=y(tick);shape(svg,'line',{x1:left,x2:w-right,y1:yy,y2:yy,stroke:'var(--border)','stroke-width':1});shape(svg,'text',{x:left-10,y:yy+font/3,'text-anchor':'end',fill:'var(--muted)','font-size':font},num(tick,digits)+(config.suffix||''));}
 const mark=(node,p,i)=>{const describe=p.detail||`${p.label||''} · ${num(p.value)}`;node.setAttribute('tabindex','-1');node.setAttribute('role','graphics-symbol');node.setAttribute('aria-label',describe);node.dataset.chartIndex=i;
  const show=()=>{plot.index=i;readout.textContent=describe;svg.querySelectorAll('[data-chart-index]').forEach(n=>{n.classList.toggle('chart-selected',n===node);n.setAttribute('tabindex',n===node?'0':'-1');});};
  node.addEventListener('focus',show);node.addEventListener('pointerenter',show);node.addEventListener('click',show);node.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();const next=Math.max(0,Math.min(data.length-1,i+(event.key==='ArrowRight'?1:-1)));svg.querySelector(`[data-chart-index="${next}"]`)?.focus();}});const title=document.createElementNS(NS,'title');title.textContent=describe;node.append(title);
 };
 if(bars){
  const step=plotW/data.length,bw=Math.min(step*.8,46);
  // Soft green zone above the line and red zone below it, and a dotted texture on the bars (cosmetic only).
  if(Number.isFinite(config.line)){const ly=y(config.line);
   shape(svg,'rect',{x:left,y:top,width:plotW,height:Math.max(0,ly-top),fill:'var(--chart-hit)',opacity:.1,'pointer-events':'none'});
   shape(svg,'rect',{x:left,y:ly,width:plotW,height:Math.max(0,top+plotH-ly),fill:'var(--chart-miss)',opacity:.1,'pointer-events':'none'});}
  const defs=shape(svg,'defs',{}),dots=document.createElementNS(NS,'pattern');dots.setAttribute('id','bar-dots');dots.setAttribute('width','7');dots.setAttribute('height','7');dots.setAttribute('patternUnits','userSpaceOnUse');
  const dot=document.createElementNS(NS,'circle');dot.setAttribute('cx','3.5');dot.setAttribute('cy','3.5');dot.setAttribute('r','1');dot.setAttribute('fill','#fff');dot.setAttribute('opacity','.28');dots.append(dot);defs.append(dots);
  data.forEach((p,i)=>{const x=left+(i+.5)*step,color=p.result==='hit'?'var(--chart-hit)':p.result==='push'?'var(--chart-push)':'var(--chart-miss)',bar=shape(svg,'rect',{x:x-bw/2,y:y(p.value),width:bw,height:Math.max(2,y(0)-y(p.value)),rx:Math.min(10,bw/2.4),fill:color});shape(svg,'rect',{x:x-bw/2,y:y(p.value),width:bw,height:Math.max(2,y(0)-y(p.value)),rx:Math.min(10,bw/2.4),fill:'url(#bar-dots)','pointer-events':'none'});mark(bar,p,i);
   {const t=num(p.value),pw=Math.max(26,t.length*font*.62+12);shape(svg,'rect',{x:x-pw/2,y:y(p.value)-font-12,width:pw,height:font+6,rx:(font+6)/2,fill:'var(--panel-hi)','pointer-events':'none'});shape(svg,'text',{x,y:y(p.value)-8,'text-anchor':'middle',fill:'var(--text)','font-size':font-1,'font-weight':700,'pointer-events':'none'},t);}
   shape(svg,'text',{x,y:h-32,'text-anchor':'middle',fill:'var(--muted)','font-size':font-1},p.label||'');shape(svg,'text',{x,y:h-12,'text-anchor':'middle',fill:'var(--muted)','font-size':font-1},p.subLabel||'');
  });
  if(Number.isFinite(config.line)){const yy=y(config.line);shape(svg,'line',{x1:left,x2:w-right,y1:yy,y2:yy,stroke:'var(--text)','stroke-width':2,'stroke-dasharray':'7 5','pointer-events':'none'});const label=`Line ${num(config.line)}`,width=label.length*font*.6+16;shape(svg,'rect',{x:w-right-width,y:Math.max(0,yy-28),width,height:24,rx:5,fill:'var(--panel-hi)'});shape(svg,'text',{x:w-right-8,y:Math.max(17,yy-11),'text-anchor':'end',fill:'var(--mint)','font-size':font,'font-weight':700},label);}
 }else{
  const first=data[0].time,last=data.at(-1).time,x=p=>first===last?left+plotW/2:left+(p.time-first)/(last-first)*plotW;
  for(const segment of seriesSegments(data,config.gapMs))if(segment.length>1)shape(svg,'polyline',{points:segment.map(p=>`${x(p)},${y(p.value)}`).join(' '),fill:'none',stroke:'var(--mint)','stroke-width':2.5,'stroke-linejoin':'round'});
  data.forEach((p,i)=>{const dot=shape(svg,'circle',{cx:x(p),cy:y(p.value),r:5,fill:'var(--mint)',stroke:'var(--panel)','stroke-width':2});mark(dot,p,i);});
  const endpoint=(value,x,anchor)=>{shape(svg,'text',{x,y:h-27,'text-anchor':anchor,fill:'var(--muted)','font-size':font-2},new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'}));shape(svg,'text',{x,y:h-8,'text-anchor':anchor,fill:'var(--muted)','font-size':font-2},new Date(value).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}));};
  endpoint(first,left,'start');if(last!==first)endpoint(last,w-right,'end');
 }
 plot.index=Math.max(0,Math.min(data.length-1,plot.index??data.length-1));readout.textContent=data[plot.index].detail||`${data[plot.index].label||''} · ${num(data[plot.index].value)}`;
 const selected=svg.querySelector(`[data-chart-index="${plot.index}"]`);selected?.classList.add('chart-selected');selected?.setAttribute('tabindex','0');
}
export function barChart(svg,{rows,line,direction='over',label}={}){mount(svg,{kind:'bars',line,label,points:rows.map(r=>({...r,result:r.value===line?'push':(direction==='over'?r.value>line:r.value<line)?'hit':'miss',label:r.date?.slice(5)||'',subLabel:r.opponent||'',detail:[`${r.date} · ${r.opponent||'Opponent unknown'} · ${r.value} · ${r.value===line?'Push':(direction==='over'?r.value>line:r.value<line)?'Hit':'Miss'} at ${direction} ${line}`,typeof r.home==='boolean'?(r.home?'Home':'Away'):null,Number.isFinite(r.minutes)?`${num(r.minutes)} minutes`:null,...Object.entries(r.opportunity||{}).filter(([,value])=>Number.isFinite(value)).map(([field,value])=>`${field.replaceAll('_',' ')}: ${num(value)}`)].filter(Boolean).join(' · ')}))});}
export function lineChart(svg,{points,label,suffix='',gapMs=30*60000}={}){mount(svg,{kind:'line',points:points.slice().sort((a,b)=>a.time-b.time),label,suffix,gapMs});}
export function destroyChart(svg){const plot=plots.get(svg);plot?.observer.disconnect();plots.delete(svg);}
if(typeof window!=='undefined')window.addEventListener('pogepicks:readingchange',()=>{for(const [svg,plot] of plots)if(svg.isConnected)draw(plot);else destroyChart(svg);});
