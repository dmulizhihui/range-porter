import {simulate,universe,endpoints,csv,current,quote,stride,holdout} from './math.mjs';
const $=id=>document.getElementById(id);
const icons={book:'M12 6c-3-2-7-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-3-1-7-1-10 1v14',
code:'m7 7-5 5 5 5M17 7l5 5-5 5m-3-14-4 18',save:'M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6',
left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',refresh:'M20 10a8 8 0 1 0-2 8M20 4v6h-6',arrow:'M3 12h18m-7-7 7 7-7 7',
info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.4',reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',close:'m6 6 12 12M18 6 6 18'};
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[n]+'"/></svg>';
document.querySelectorAll('i[data-ico]').forEach(el=>el.innerHTML=icon(el.dataset.ico));
const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function utc(ts,withTime=false,year=false){
 const dt=new Date(ts*1000);
 return dt.getUTCDate()+' '+months[dt.getUTCMonth()]+(year?' '+dt.getUTCFullYear():'')+(withTime?' '+dt.toISOString().slice(11,16):'');
}
const fmt=(v,d=2)=>v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=(x,d=2)=>(x<=-0.5*10**-d?'−':x>=.5*10**-d?'+':'')+fmt(Math.abs(x),d);
let symbol='SOL',hours=168,offset=0,data={},live=new Set(),selection=168,res=null;
let locked=false,nextRun=0,geom=null;
const price=x=>fmt(x,symbol==='SOL'?3:5);
const params=['capital','flat','slippage','fees','width'];
const read=()=>Object.fromEntries(params.map(k=>[k,$(k).valueAsNumber]));
const trend=x=>x<0?'down':'up';
function pairLogo(){
 const path=symbol==='SOL'?'<path fill="#a6ecce" d="M4 4h22l-4 5H0zM0 12h22l4 5H4zM4 20h22l-4 5H0z"/>':'<circle cx="13" cy="14" r="11" fill="#a8ebcc"/><path stroke="#1b2541" stroke-width="2" d="M1 9q13 0 21 11M3 5q14 0 22 11M1 14q10 0 18 11M9 2q9 0 17 9M3 19l7 6"/>';
 return '<span class="coin"><svg aria-hidden="true" viewBox="0 0 27 29">'+path+'</svg></span><div><strong>'+symbol+' / USDC</strong><small>Orca · Solana</small></div>';
}
function renderSeries(){
 if(!res||!$('chart').clientWidth)return;
 const {path,upper,lower}=res;
 const w=$('chart').clientWidth,h=$('chart').clientHeight;
 const x2=w-(w<500?60:73),y2=h-30;
 let lo=Math.min(lower,...path.map(p=>Math.min(p.l||p.c,p.mark)));
 let hi=Math.max(upper,...path.map(p=>Math.max(p.h||p.c,p.mark)));
 let pad=(hi-lo)*.088;lo-=pad;hi+=pad;
 const X=i=>3+i*(x2-3)/hours,Y=v=>10+(hi-v)/(hi-lo)*(y2-10);
 geom={X,Y,h,x2,y2};
 let g='<svg viewBox="0 0 '+w+' '+h+'" aria-hidden="true"><rect x="3" y="'+Y(upper)+'" width="'+(x2-3)+'" height="'+(Y(lower)-Y(upper))+'" fill="#68b0c3" opacity=".105"/>';
 const line=(a,b,c,d,color,dash='',stroke=1)=>'<path d="M'+a+' '+b+'L'+c+' '+d+'" fill="none" stroke="'+color+'" stroke-width="'+stroke+'" stroke-dasharray="'+dash+'"/>';
 const txt=(x,y,t,anchor='start',style='')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" class="'+style+'">'+t+'</text>';
 const gaps=Math.abs(Y(upper)-Y(lower))>22;
 for(let i=0;i<=4;i++){
  const v=lo+(hi-lo)*i/4,y=Y(v);
  g+=line(3,y,x2,y,'#2a3441','3 5');
  if(![upper,lower].some(u=>Math.abs(Y(u)-y)<18))g+=txt(x2+8,y+4,price(v));
 }
 for(const v of [upper,lower]){
  let y=Y(v);
  g+=line(3,y,x2,y,'#77b9c9','6 4',1.25);
  if(gaps)g+=txt(x2+8,y+4,price(v),'start','bound');
 }
 const markers=w<369?[0,.5,1]:w<530?[0,.333,.667,1]:hours===168?[0,1/7,2/7,3/7,4/7,5/7,6/7,1]:[0,.25,.5,.75,1];
 for(const f of markers){
  const i=Math.round(f*hours),x=X(i),t=path[i].t;
  const date=hours===24?new Date(t*1000).toISOString().slice(11,16):hours===72&&w>=500?utc(t)+' '+new Date(t*1000).toISOString().slice(11,13)+'h':utc(t);
  g+=txt(x,h-7,date,f===0?'start':f===1?'end':'middle');
 }
 const pts=key=>path.map(p=>X(p.i)+','+Y(p[key])).join(' ');
 for(const p of path.slice(1))g+=line(X(p.i),Y(p.h),X(p.i),Y(p.l),p.state==='inside'?'#609d83':'#cf8e66','',hours<30?2:1);
 g+='<polyline points="'+pts('mark')+'" fill="none" stroke="#aba4ff" stroke-dasharray="4 4" stroke-width="1.5" stroke-linejoin="round"/>';
 g+='<polyline points="'+pts('c')+'" fill="none" stroke="#b0f7bb" stroke-width="2" stroke-linejoin="round"/>';
 g+='<g id="trace"></g></svg>';$('chart').innerHTML=g;
 $('chart').setAttribute('aria-valuemax',hours);
 focusPoint(selection);
}
function focusPoint(index){
 if(!geom||!res)return;
 selection=Math.max(0,Math.min(hours,index));
 const p=res.path[selection],{X,Y,y2}=geom,x=X(selection),y=Y(p.c);
 const delta=(p.c/res.entry-1)*100;
 $('last').textContent=price(p.c);
 $('delta').textContent=signed(delta)+'%';
 $('delta').className=trend(delta);
 $('chartKey').textContent='ORCA · USDC PER '+symbol+(selection===hours?'':' · HOUR '+selection);
 $('ratio').textContent=fmt(res.final.hurdle/res.spec.capital*100,3)+'% of starting value over '+hours+' hours';
 $('trace').innerHTML='<path d="M'+x+' 7V'+y2+'" stroke="#a7b9c7" stroke-dasharray="3 3"/><circle cx="'+x+'" cy="'+y+'" r="8" fill="#b0f7bb" opacity=".15"/><circle cx="'+x+'" cy="'+y+'" r="4" fill="#b0f7bb" stroke="#151c1c"/><circle cx="'+x+'" cy="'+Y(p.mark)+'" r="2.6" fill="#b7b1fb"/>';
 $('hover').innerHTML='<span>'+utc(p.t,true)+' UTC</span><span class="point">Mark '+price(p.mark)+'</span><span class="'+(p.state==='inside'?'up':p.state==='entry'?'':'down')+'">'+({entry:'Entry',mixed:'Touched range edge',inside:'Inside',outside:'Outside'})[p.state]+'</span>';
 $('chart').setAttribute('aria-valuenow',selection);
 $('chart').setAttribute('aria-valuetext',$('hover').innerText+' Pool '+price(p.c));
 $('follow').disabled=selection===hours;
}
function row(k,v){return '<dt>'+k+'</dt><dd>'+v+'</dd>'}
function draw(){
 if(!data[symbol])return;
 const sc=data[symbol];
 let model;
 try{model=simulate(sc,{...read(),hours,offset})}
 catch(e){$('invalid').hidden=false;$('invalid').textContent=e.message+' Showing the last valid result.';$('export').disabled=true;return}
 $('invalid').hidden=true;
 res=model;$('desk').hidden=false;
 const {spec,final:z,lower,upper,first,inside,outside,split,maxActive}=res;
 const {capital,width,fees}=spec;
 $('export').disabled=false;
 $('pair').innerHTML=pairLogo();
 $('back').disabled=offset<24;$('next').disabled=offset+hours===holdout;
 $('periodText').textContent=utc(res.path[0].t)+' – '+utc(z.t)+' UTC';
 $('sourceTime').textContent=(live.has(symbol)?'Refreshed':'Recorded')+' · data through '+utc(sc.end,true,true)+' UTC';
 document.querySelectorAll('[data-sym]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sym===symbol));
 document.querySelectorAll('[data-h]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.h===hours));
 $('rangeTxt').textContent='±'+fmt(width,1)+'%';
 $('bounds').innerHTML='<span>'+price(lower)+'</span><span>'+price(upper)+'</span>';
 $('feeTarget').textContent=fmt(z.hurdle);
 $('feeTarget').style.fontSize=z.hurdle>=1e6?'33px':z.hurdle>=1e5?'37px':'';
 $('ratio').title='End of window, '+utc(z.t,true)+' UTC';
 $('decomp').innerHTML=row('Gap at pool price',fmt(z.curvature,3))+row('Market mark adjustment',signed(z.markDelta,3))+row('Cost + slippage','+'+fmt(z.cost,3));
 $('net').className=trend(z.net);$('net').textContent=signed(z.net)+' USDC';
 $('lp').textContent='LP '+fmt(z.lp-z.cost+fees);$('hold').textContent='Hold '+fmt(z.hold);
 $('meter').style.width=(z.hurdle>0?Math.min(100,fees/z.hurdle*100):100)+'%';
 $('caseNote').textContent='Assumed fees '+fmt(fees)+' USDC'+(z.hurdle>0?' · '+fmt(fees/z.hurdle*100,0)+'% of hurdle':' · no fees needed to match');
 $('touch').disabled=first===null;
 $('touch').innerHTML=first===null?'No boundary touch':'First touch · h'+first+' '+icon('arrow');
 $('active').textContent=inside+(maxActive===inside?'':'–'+maxActive)+' of '+hours;
 $('timeline').innerHTML=res.path.slice(1).map(p=>'<i class="'+p.state+'" data-idx="'+p.i+'" title="'+utc(p.t,true)+' UTC · '+p.state+'"></i>').join('');
 $('presence').innerHTML=[['inside',inside,' inside'],['mixed',split,' mixed'],['outside',outside,' outside']].map(([cls,v,n])=>'<span><i class="'+cls+'"></i>'+v+n+'</span>').join('');
 const train=sc.calibration[hours];
 const widths=[...new Set([width,Math.max(.1,Math.round(width*5)/10),Math.min(40,width*2),Math.min(40,train.width)])].sort((a,b)=>a-b);
 $('scenarios').innerHTML=widths.map(b=>{
  const x=simulate(sc,{...spec,width:b}),f=x.final;
  const mix=Math.round(f.bag.base*f.mark/f.lp*100);
  return '<tr class="'+(b===width?'select':'')+'"><td>±'+fmt(b,1)+'% <small>'+(b===train.width?'prior 80th':b===width?'current':'')+'</small></td><td>'+x.inside+(x.inside===x.maxActive?'':'–'+x.maxActive)+' / '+hours+'</td><td>'+mix+'% '+symbol+' · '+(100-mix)+'% USDC</td><td>'+fmt(f.hurdle)+'</td><td class="'+trend(f.net)+'">'+signed(f.net)+'</td><td><button data-w="'+b+'" '+(b===width?'disabled':'')+' aria-label="Use '+b+' percent half-width">'+(b===width?'In use':'Try '+icon('arrow'))+'</button></td></tr>';
 }).join('');
 $('compareText').textContent='Same capital, time window and fee assumption. All values in USDC.';
 $('smallSample').textContent='The prior 21 days contain '+train.windows+' non-overlapping '+hours+'h blocks. The 80th percentile of the largest move in each block was ±'+fmt(train.width,1)+'% after rounding.'+(train.windows<=7?' Small sample.':'')+' This is a comparison, not a forecast.';
 $('calibrate').disabled=width===train.width||train.width>40;
 if($('calibrate').disabled&&train.width>40)$('smallSample').textContent+=' Display capped at 40%.';
 renderSeries();
}
function retry(){if(!$('invalid').hidden&&res){for(const k of params)$(k).value=res.spec[k]}}
function changePeriod(h,start){retry();hours=h;offset=start;selection=hours;draw()}
function changeWidth(width){retry();$('width').value=width;draw()}
for(const k of params)$(k).addEventListener('input',draw);
document.querySelectorAll('[data-sym]').forEach(el=>el.onclick=()=>{retry();symbol=el.dataset.sym;$('notice').hidden=true;selection=hours;draw()});
document.querySelectorAll('[data-h]').forEach(el=>el.onclick=()=>changePeriod(+el.dataset.h,holdout-(+el.dataset.h)));
$('back').onclick=()=>changePeriod(hours,offset-24);
$('next').onclick=()=>changePeriod(hours,offset+24);
$('reset').onclick=()=>{for(const k of params)$(k).value=$(k).defaultValue;selection=hours;draw()};
$('scenarios').onclick=e=>{const b=e.target.closest('button[data-w]');if(b)changeWidth(+b.dataset.w)};
$('calibrate').onclick=()=>changeWidth(data[symbol].calibration[hours].width);
$('touch').onclick=()=>focusPoint(res.first??hours);
$('follow').onclick=()=>focusPoint(hours);
function pointAt(e){
 if(geom)focusPoint(Math.round((e.clientX-$('chart').getBoundingClientRect().left-3)/(geom.x2-3)*hours));
}
$('chart').onpointermove=e=>{if(e.pointerType==='mouse')pointAt(e)};
$('chart').onpointerdown=pointAt;
$('chart').onkeydown=e=>{
 const n={ArrowUp:selection+1,ArrowDown:selection-1,ArrowLeft:selection-1,ArrowRight:selection+1,Home:0,End:hours}[e.key];
 if(n!==undefined){focusPoint(n);e.preventDefault()}
};
$('timeline').onclick=e=>{const i=e.target.dataset.idx;if(i)focusPoint(+i)};
new ResizeObserver(()=>renderSeries()).observe($('chart'));
$('export').onclick=()=>{
 const rows=csv(res);
 const b=new Blob([rows],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(b);
 a.download='range-porter-'+symbol+'-'+res.final.t+'-'+hours+'h.csv';
 a.textContent='Save CSV';
 openPage('<h2>Download replay</h2><p>'+symbol+' / USDC · '+(hours+1)+' observations including entry</p><p>Includes the position inputs, pool marks, reference marks, inventory and cost breakdown. Assumed fees apply only to the final row.</p><p id="saveLink"></p><details><summary>Show CSV as text</summary><textarea id="copyCsv" aria-label="Replay CSV" readonly></textarea></details>');
 $('saveLink').append(a);$('copyCsv').value=rows;
 $('explain').addEventListener('close',()=>URL.revokeObjectURL(a.href),{once:true});
};
const renderLink=(url,label)=>'<a class="external" href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
function guides(){
 return '<h2>What fees would you need?</h2><p>Compare a fixed liquidity position with holding exactly the same token quantities. Both portfolios start at the pool open. The same CoinGecko market cross values both at the end.</p><div class="formula">Fees needed = max(0, hold value − LP value before fees + costs)</div><p>“LP vs holding” adds only the fees you entered. It subtracts your flat round-trip costs and the stated slippage on initial capital. The zero floor applies only to fees needed.</p><h3>The two marks</h3><p>Orca closes determine inventory as swaps move the pool. The market mark is CoinGecko asset USD divided by USDC USD, with matching hourly timestamps. The adjustment is the difference in base quantities times the spread between this mark and the pool close.</p><h3>The range model</h3><p>Set a symmetric interval around entry. Let a and b be the square roots of its ends, and s the square root of pool price clamped to that range. Liquidity L scales the starting basket to your budget.</p><div class="formula"><code>base = L × (1/s − 1/b)  ·  USDC = L × (s − a)</code></div><p>This is a continuous '+renderLink('https://uniswap.org/whitepaper-v3.pdf','concentrated-liquidity model')+' using '+renderLink('https://docs.orca.so/','Orca')+' observations. Tick rounding, fee tiers, transaction paths, emissions, yield on idle balances, taxes, reward tokens and rebalancing are outside the model.</p><h3>Reading a marked hour</h3><p>Each point is the end of an hour except the opening point. The top-left value follows the cursor or arrow keys. The fee panel always uses the end of the selected window. Wicks indicate the observed extremes. The timeline classifies whole candles. Mixed activity and intervals with no recorded trade make exact active seconds and actual fees unknowable here.</p>';
}
function sourceNotes(){
 const u=universe[symbol],e=endpoints(symbol);
 return '<h2>Sources and assumptions</h2><p>'+symbol+' / USDC · Orca on Solana. A manual refresh requests public data for the selected pair only. Requests contain public identifiers and no wallet information.</p><p><code>Pool &nbsp; '+u.pool+'<br>Base &nbsp; '+u.mint+'<br>USDC &nbsp; '+quote+'</code></p><ul><li>'+renderLink(e.registry,'Pool and token relationships')+'</li><li>'+renderLink(e.pool,'Hourly OHLCV in quote tokens')+'</li><li>'+renderLink(e.asset,'CoinGecko '+symbol+' market chart')+'</li><li>'+renderLink(e.stable,'CoinGecko USDC market chart')+'</li></ul><p>Live links move forward over time. A saved case contains normalized observations rounded to one part per million and summary widths. A refresh stays in this tab. Incomplete windows and inconsistent token directions fail validation.</p><h3>Width comparison</h3><p>The 21 days before the replay week are divided into consecutive windows. For each, measure the maximum absolute move of the CoinGecko reference from its starting value, sampled hourly. Use the nearest-rank 80th percentile, rounded up to the next 0.1 percentage point. No observations after the replay begins enter this estimate.</p><p>Two active pools cannot represent all tokens or venues. The week is a held-out illustration of how a chosen band behaved. Width comparisons assume the same fees to isolate the mechanics. Different ranges may earn very different amounts.</p><p>Powered by '+renderLink('https://www.coingecko.com/en/api','Coingecko API')+'. On-chain data provided by '+renderLink('https://www.geckoterminal.com/','GeckoTerminal')+'.</p>';
}
function inventoryNote(){
 const {entry,start,final:f,first,firstOutside,firstReturn}=res;
 const priceWord=t=>t===null?'None':'h'+t+' · '+utc(res.path[t].t,true);
 return '<h2>How your inventory changed</h2><p>Fixed range · '+hours+' hours · '+symbol+' / USDC</p><dl>'+row('Starting price',price(entry))+row('Opening '+symbol,fmt(start.base,5))+row('Opening USDC',fmt(start.cash,3))+row('First candle touching a limit',priceWord(first))+row('First close outside',priceWord(firstOutside))+row('First close back inside',priceWord(firstReturn))+row('Last pool price',price(f.c))+row('Last CoinGecko cross',price(f.mark))+row('Ending '+symbol,fmt(f.bag.base,5))+row('Ending USDC',fmt(f.bag.cash,3))+'</dl><div class="formula">'+({in:'The pool finished inside the band. You own both assets.',below:'Below the lower bound, the position holds only '+symbol+'.',above:'Above the upper bound, the position holds only USDC.'})[f.location]+'</div><p>Balances exclude all fees and expenses. The hold benchmark keeps the opening quantities, including the same USDC balance. All times are UTC.</p>';
}
function openPage(content){$('page').innerHTML=content;$('explain').showModal();$('explain').scrollTop=0}
$('how').onclick=$('details').onclick=()=>openPage(guides());
$('inspect').onclick=()=>openPage(inventoryNote());
$('evidence').onclick=()=>openPage(sourceNotes());
$('shut').onclick=()=>$('explain').close();
function feedback(text,bad=false){$('notice').textContent=text;$('notice').className=bad?'bad':'';$('notice').hidden=false}
$('sync').onclick=async()=>{
 if(locked||Date.now()<nextRun)return;
 const key=symbol;locked=true;nextRun=Date.now()+60000;$('sync').disabled=true;
 feedback('Checking '+key+' mints, pool candles and two CoinGecko reference series…');
 try{
  const d=await current(key);
  simulate(d);data[key]=d;live.add(key);
  if(key===symbol){retry();selection=hours;draw()}
  feedback(key+' refreshed through '+utc(d.end,true,true)+' UTC. Inputs are unchanged. Refresh available once per minute.');
 }catch(e){feedback(key+' refresh unavailable. '+(e.message||'Source error')+' Retaining the prior case.',true)}
 finally{locked=false;setTimeout(()=>{$('sync').disabled=false},Math.max(0,nextRun-Date.now()))}
};
try{
 data=await (await fetch('./week.json')).json();for(const s of Object.keys(universe))simulate(data[s]);draw();
}catch(e){feedback('The example could not load. Refresh a pair or check the local preview instructions.',true)}
