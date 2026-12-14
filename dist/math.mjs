// Range Porter. Prices are in USDC per base token. Times are in epoch seconds.
export const universe={
 SOL:{symbol:'SOL',id:'solana',label:'Wrapped SOL',mint:'So11111111111111111111111111111111111111112',pool:'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE'},
 JUP:{symbol:'JUP',id:'jupiter-exchange-solana',label:'Jupiter',mint:'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',pool:'4Ui9QdDNuUaAGqCPcDSp191QrixLzQiLxJ1Gnqvz3szP'}
};
export const quote='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const stride=3600,training=504,holdout=168;
const chart=(id)=>'https://api.coingecko.com/api/v3/coins/'+id+'/market_chart?vs_currency=usd&days=30';
export function endpoints(symbol){
 const u=universe[symbol];if(!Object.hasOwn(universe,symbol))throw Error('Unknown asset');
 return {registry:'https://api.geckoterminal.com/api/v2/networks/solana/pools/multi/'+u.pool+'?include=base_token,quote_token,dex',
 pool:'https://api.geckoterminal.com/api/v2/networks/solana/pools/'+u.pool+'/ohlcv/hour?aggregate=1&limit=720&currency=token&token=base',
 asset:chart(u.id),stable:chart('usd-coin')};
}
const chk=(test,msg)=>{if(!test)throw Error(msg)};
const positive=a=>Number.isFinite(a)&&a>0;
const round=x=>Math.round(x*1e6)/1e6;
function steps(prices,n){
 const peaks=[];
 for(let offset=0;offset<prices.length-1;offset+=n){
  const chunk=prices.slice(offset,offset+1+n);
  chk(chunk.length===n+1,'Incomplete calibration interval.');
  peaks.push(Math.max(...chunk.map(q=>Math.abs(q/chunk[0]-1))));
 }
 peaks.sort((a,b)=>a-b);
 const rank=Math.ceil(.8*peaks.length);
 // Round to the next allowed tenth of a percentage point. No post-period inputs.
 return {hours:n,windows:peaks.length,rank,width:Math.max(.1,Math.ceil(peaks[rank-1]*1000)/10)};
}
function indexed(prices){
 const out=new Map();
 for(const row of prices||[]){
  const [ms,p]=row;
  if(!Number.isSafeInteger(ms)||ms%(1000*stride)!==0||!positive(p))continue;
  chk(!out.has(ms/1000),'Ambiguous CoinGecko timestamp.');
  out.set(ms/1000,p);
 }
 return out;
}
export function evidence(symbol,docs,asOf=Date.now()/1000){
 const u=universe[symbol];
 chk(Object.hasOwn(universe,symbol),'Unknown asset');
 const pair=docs.registry?.data?.find(p=>p.id==='solana_'+u.pool);
 const rel=pair?.relationships;
 chk(pair?.attributes?.address===u.pool&&rel?.dex?.data?.id==='orca'&&
 rel?.base_token?.data?.id==='solana_'+u.mint&&rel?.quote_token?.data?.id==='solana_'+quote&&
 docs.pool?.meta?.base?.address===u.mint&&docs.pool?.meta?.quote?.address===quote,'Pool, network, direction or mint mismatch.');
 const a=indexed(docs.asset?.prices),s=indexed(docs.stable?.prices);
 const bars=new Map();
 for(const row of docs.pool?.data?.attributes?.ohlcv_list||[]){
  let [t,o,h,l,c]=row;
  if(t+stride>asOf) continue;
  chk(Number.isSafeInteger(t)&&t%stride===0&&[o,h,l,c].every(positive)&&l<=Math.min(c,o)&&h>=Math.max(o,c),'Invalid or unaligned pool candle.');
  chk(!bars.has(t),'Repeated pool candle.');
  bars.set(t,{o,h,l,c});
 }
 // t is the beginning of a candle. We mark at its end using only completed observations.
 const end=Math.min(Math.floor(asOf/stride)*stride,Math.max(...a.keys()),Math.max(...s.keys()),Math.max(...bars.keys())+stride);
 chk(Number.isFinite(end)&&asOf-end<=3*stride,'Recent complete hourly data unavailable.');
 const open=end-holdout*stride;
 const prices=Array.from({length:training+holdout+1},(_,i)=>{
  let t=open+(i-training)*stride;
  let price=a.get(t)/s.get(t);
  chk(positive(price),'Missing reference hour. No gap filling.');
  return price;
 });
 const history=prices.slice(0,training+1);
 const calibration=Object.fromEntries([24,72,168].map(n=>[n,steps(history,n)]));
 const start=bars.get(open)?.o;
 chk(positive(start),'Opening pool quote unavailable.');
 // Only the selected holdout's normalized excursions and cross rates are retained.
 const path=Array.from({length:holdout},(_,i)=>{
  const row=bars.get(open+i*stride);
  chk(row,'Missing pool hour. No gap filling.');
  return [row.h,row.l,row.c,prices[training+i+1]].map(v=>round(v/start));
 });
 return {schema:1,symbol,open,end,start,initialMark:prices[training],path,calibration};
}
export function unpack(d){
 chk(d?.schema===1&&Object.hasOwn(universe,d.symbol)&&Number.isSafeInteger(d.end)&&Number.isSafeInteger(d.open)&&d.end-d.open===holdout*stride&&d.open%stride===0&&positive(d.start)&&positive(d.initialMark)&&Array.isArray(d.path)&&d.path.length===holdout,'Invalid case.');
 for(const n of [24,72,168]){
  let c=d.calibration?.[n];
  chk(c?.hours===n&&c.windows*n===training&&positive(c.width)&&c.rank===Math.ceil(.8*c.windows),'Inconsistent calibration.');
 }
 return [{t:d.open,c:d.start,mark:d.initialMark},...d.path.map((row,i)=>{
  chk(Array.isArray(row)&&row.length===4&&row.every(positive),'Invalid normalized series.');
  const [h,l,c,mark]=row.map(x=>d.start*x);
  chk(l<=c&&c<=h,'Impossible price bounds.');
  return {t:d.open+(i+1)*stride,h,l,c,mark};
 })];
}
export function inventory(L,p,low,high){
 chk([L,p,low,high].every(positive)&&high>low,'Invalid range.');
 let a=Math.sqrt(low),b=Math.sqrt(high),x=Math.sqrt(Math.max(low,Math.min(high,p)));
 return {base:L*(1/x-1/b),cash:L*(x-a)};
}
export const value=(bag,p)=>bag.base*p+bag.cash;
export function simulate(d,spec={}){
 const {capital=1000,width=5,hours=168,flat=1,slippage=5,fees=0,offset=holdout-hours}=spec;
 chk(positive(capital)&&capital<=10000000&&capital>=10&&width>=.1&&width<=75&&[flat,slippage,fees,width].every(x=>Number.isFinite(x)&&x>=0)&&slippage<=1000&&flat<=10000000&&fees<=10000000,'Check the size, width and cost assumptions.');
 chk([24,72,168].includes(hours)&&Number.isSafeInteger(offset)&&offset>=0&&offset+hours<=holdout,'Window outside the held-out week.');
 const p=unpack(d).slice(offset,offset+hours+1);
 const entry=p[0].c,lower=entry*(1-width/100),upper=entry*(1+width/100);
 const unit=inventory(1,entry,lower,upper);
 const liquidity=capital/value(unit,entry);
 const start=inventory(liquidity,entry,lower,upper);
 const costs=flat+capital*slippage/10000;
 let inside=0,outside=0,split=0,first=null,firstReturn=null,firstOutside=null;
 const path=p.map(({t,c,h,l,mark},i)=>{
  const bag=inventory(liquidity,c,lower,upper);
  const hold=value(start,mark),lp=value(bag,mark);
  const gap=hold-lp;
  const curvature=value(start,c)-value(bag,c);
  let state='entry';
  const location=c>=upper?'above':c<=lower?'below':'in';
  if(i){
   if(l>lower&&h<upper){inside++;state='inside'}
   else if(l>=upper||h<=lower){outside++;state='outside'}
   else{split++;state='mixed'}
   if(first===null&&state!=='inside')first=i;
   if(firstOutside===null&&location!=='in')firstOutside=i;
   else if(firstOutside!==null&&firstReturn===null&&location==='in')firstReturn=i;
  }
  return {i,t,c,h,l,mark,bag,hold,lp,gap,curvature,markDelta:gap-curvature,location,state,cost:costs,hurdle:Math.max(0,gap+costs),net:fees-gap-costs};
 });
 const final=path.at(-1);
 return {spec:{capital,width,hours,flat,slippage,fees,offset},symbol:d.symbol,entry,liquidity,lower,upper,start,path,final,first,firstOutside,firstReturn,inside,outside,split,maxActive:hours-outside,annualized:false};
}
export async function current(symbol,read=fetch,clock=Date.now){
 const docs={};
 for(const [k,url]of Object.entries(endpoints(symbol))){
  const r=await read(url,{cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(19000)});
  chk(r.ok,'Market data request returned '+r.status+'. Try again later.');
  docs[k]=await r.json();
 }
 return evidence(symbol,docs,clock()/1000);
}
export function csv(result){
 const lines=['time_utc,hour,pool_usdc,benchmark_usdc,range_state,base_tokens,quote_usdc,hold_value,lp_ex_fees,cost_input,fee_hurdle,base_symbol,initial_usdc,width_pct,low_price,high_price,overhead_usdc,slippage_bps,divergence,mark_difference,assumed_fees_final,net_advantage_final'];
 for(const p of result.path){
  const end=p===result.final;
  lines.push([new Date(p.t*1000).toISOString(),p.i,p.c,p.mark,p.state,p.bag.base,p.bag.cash,p.hold,p.lp,p.cost,p.hurdle,result.symbol,result.spec.capital,result.spec.width,result.lower,result.upper,result.spec.flat,result.spec.slippage,p.curvature,p.markDelta,end?result.spec.fees:'',end?p.net:''].map(x=>typeof x==='number'?String(Number(x.toPrecision(11))):x).join(','));
 }
 return lines.join('\r\n')+'\r\n';
}
