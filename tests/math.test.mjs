import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inventory,value,evidence,simulate,stride,endpoints,universe,quote,unpack,csv,current} from '../dist/math.mjs';
const {SOL,JUP}=JSON.parse(readFileSync(new URL('../dist/week.json',import.meta.url)));
const approx=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<e,x+' != '+y);
const t0=1_800_000_000;
const fresh=()=>{
 const {pool,mint}=universe.SOL;
 const rows=Array.from({length:673},(_,i)=>[(t0-(672-i)*stride)*1000,100]);
 const doc={
   registry:{data:[{id:'solana_'+pool,attributes:{address:pool},relationships:{base_token:{data:{id:'solana_'+mint}},quote_token:{data:{id:'solana_'+quote}},dex:{data:{id:'orca'}}}}]},
   pool:{meta:{base:{address:mint},quote:{address:quote}},data:{attributes:{ohlcv_list:rows.slice(-169).map(([t])=>[t/1000,100,101,99,100,50])}}},
   stable:{prices:rows.map(([t])=>[t,1])},
   asset:{prices:rows}
 };
 return doc;
};
const get=(d=fresh())=>evidence('SOL',d,t0+120);
test('inventory at exact boundaries and clamps',()=>{
 assert.deepEqual(inventory(4,1,1,4),{base:2,cash:0});
 assert.deepEqual(inventory(4,4,1,4),{base:0,cash:4});
 assert.deepEqual(inventory(4,.01,1,4),inventory(4,1,1,4));
 assert.deepEqual(inventory(4,12,1,4),inventory(4,4,1,4));
 approx(value(inventory(4,2.25,1,4),2.25),3.5);
 assert.throws(()=>inventory(1,-1,3,2));
});
test('two actual pools and their fully aligned windows',()=>{
 for(const s of [SOL,JUP]){assert.equal(unpack(s).length,169);assert.equal(s.end-s.open,168*stride);assert.equal(s.calibration[168].windows,3);assert.equal(s.calibration[24].windows,21)}
 const r=simulate(SOL);assert.equal(r.first,32);assert.equal(r.firstOutside,87);assert.equal(r.firstReturn,89);
 assert.equal(r.final.location,'below');assert.equal(r.final.bag.cash,0);approx(r.final.hurdle,21.387,.001);
 const j=simulate(JUP);assert.equal(j.final.location,'in');approx(j.final.hurdle,12.464,.001);
});
test('initial scale, decomposition and the equivalent independent geometric formula',()=>{
 for(const d of [SOL,JUP])for(const width of [.1,2.5,10,40])for(const hours of [24,72,168]){
  const r=simulate(d,{capital:790,width,hours,fees:5.31});
  approx(value(r.start,r.entry),790);
  assert.equal(r.inside+r.split+r.outside,hours);
  for(const p of r.path){
   approx(p.gap,p.curvature+p.markDelta);
   approx(p.markDelta,(r.start.base-p.bag.base)*(p.mark-p.c));
   assert.ok(p.curvature>-1e-8);
   if(p.location==='in')approx(p.curvature,r.liquidity*(Math.sqrt(p.c)-Math.sqrt(r.entry))**2/Math.sqrt(r.entry));
   assert.ok(p.bag.base>=0&&p.bag.cash>=0);
  }
 }
});
test('flat market leaves only input costs to cover',()=>{
 const r=simulate(get(),{capital:500,slippage:12,flat:.5,fees:1.1});
 approx(r.final.hurdle,1.1);approx(r.final.net,0);assert.equal(r.inside,168);assert.equal(r.first,null);
});
test('active time bounds include mixed candles and a full trip out and back',()=>{
 const d=get();
 d.path[0]=[1.08,.94,1,1];
 d.path[1]=[1.13,1.06,1.1,1.1];
 d.path[2]=[1.1,1,1,1];
 const r=simulate(d);
 assert.deepEqual([r.inside,r.split,r.outside,r.maxActive],[165,2,1,167]);
 assert.equal(r.first,1);assert.equal(r.firstOutside,2);assert.equal(r.firstReturn,3);
 approx(r.final.gap,0);
});
test('the pool controls inventory and the market cross controls valuation',()=>{
 const d=fresh();d.stable.prices.at(-1)[1]=.96;d.pool.data.attributes.ohlcv_list.at(-2)[2]=103;d.pool.data.attributes.ohlcv_list.at(-2)[4]=103;
 const x=simulate(get(d));approx(x.final.mark,100/.96,.0001);
 assert.ok(x.final.markDelta>0);
 const z=get(d);z.path[167][3]=.90;
 const a=simulate(z);assert.deepEqual(a.final.bag,x.final.bag);
 assert.ok(a.final.gap<0);assert.equal(a.final.hurdle,0);assert.ok(a.final.net>0);
});
test('calibration only consumes observations at or before the replay boundary',()=>{
 const d=fresh();const ref=get(d);
 for(const row of d.asset.prices.slice(-168))row[1]=999;
 assert.deepEqual(get(d).calibration,ref.calibration);
 for(let i=3;i<504;i+=24)d.asset.prices[i][1]=113;
 assert.equal(get(d).calibration[24].width,13);
});
test('ohlcv and reference are aligned at the close, excluding the current candle',()=>{
 const d=fresh();d.pool.data.attributes.ohlcv_list.at(-1)[2]=501;
 d.asset.prices.push([(t0+1)*1000,302]);
 const x=get(d);assert.equal(x.end,t0);
 assert.equal(x.path.at(-1)[0],1.01);assert.equal(x.path.at(-1)[3],1);
});
test('market data gaps or ambiguity fail closed',()=>{
 for(const mod of [d=>d.asset.prices.splice(1,1),d=>d.stable.prices.splice(530,1),d=>d.pool.data.attributes.ohlcv_list.splice(16,1),d=>d.pool.data.attributes.ohlcv_list[0][1]=0,d=>d.pool.data.attributes.ohlcv_list.push(d.pool.data.attributes.ohlcv_list[12]),d=>d.asset.prices.push(d.asset.prices[6])]){
  const d=fresh();mod(d);assert.throws(()=>get(d));
 }
 assert.throws(()=>evidence('SOL',fresh(),t0+6*stride));
});
test('chain, dex, mint and direction checks work',()=>{
 for(const mod of [d=>d.registry.data[0].id='other',d=>d.registry.data[0].relationships.dex.data.id='other',d=>d.pool.meta.base.address=quote,d=>d.registry.data[0].relationships.quote_token.data.id='solana_'+universe.SOL.mint]){
  let d=fresh();mod(d);assert.throws(()=>get(d));
 }
 assert.throws(()=>endpoints('constructor'));
});
test('changing the assumption does not change the simulated inventory',()=>{
 const m=simulate(SOL);
 const n=simulate(SOL,{fees:m.final.hurdle});
 assert.deepEqual(m.final.bag,n.final.bag);approx(n.final.net,0);
});
test('each 24-hour window uses the original start and end times, without peeking forward',()=>{
 for(let i=0;i<7;i++){
  const r=simulate(SOL,{hours:24,offset:i*24});
  assert.equal(r.path.length,25);
  assert.equal(r.final.t,SOL.open+(i+1)*86400);
  assert.equal(r.entry,unpack(SOL)[24*i].c);
 }
});
test('invalid ranges, negative inputs, stale exports and injection strings are rejected',()=>{
 for(const s of [{width:NaN},{hours:5},{capital:0},{width:100},{fees:-1},{offset:1},{flat:Infinity},{slippage:1001},{capital:'1,000'}])assert.throws(()=>simulate(SOL,s));
 assert.throws(()=>simulate({...SOL,path:SOL.path.slice(1)}));
});
test('CSV contains no synthetic fee accrual for intermediate checkpoints',()=>{
 const out=csv(simulate(JUP,{fees:2,hours:24})).trim().split('\r\n');assert.equal(out.length,26);
 assert.equal(out[1].split(',').at(-1),'');assert.equal(out.at(-1).split(',').at(-2),'2');
 assert.ok(out.every(line=>line.split(',').length===22));assert.equal(out[1].split(',')[11],'JUP');
});
test('limited public retrieval, no credential leakage, no silent fallback on 429',async()=>{
 const d=fresh();let count=0;
 const docs=Object.values(d);
 const fixture=async(url,options)=>{assert.equal(options.credentials,'omit');assert.ok(url.startsWith('https://api.'));return {ok:true,json:async()=>docs[count++]}};
 // The real endpoint order is registry, pool, reference asset, quote.
 [docs[2],docs[3]]=[docs[3],docs[2]];
 const result=await current('SOL',fixture,()=>t0*1000);
 assert.equal(count,4);assert.deepEqual(result.path,get().path);
 await assert.rejects(current('SOL',async()=>({ok:false,status:429})),/429/);
});
