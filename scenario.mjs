#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import {universe,current,simulate,csv} from './dist/math.mjs';
const args=process.argv.slice(2);
if(args.includes('--help')){
 console.log('node scenario.mjs [SOL|JUP] [--live] [--csv] [--calibrated] [width=5] [hours=168] [capital=1000] [fees=0] [slippage=5] [flat=1] [offset=0]');
 process.exit(0);
}
try{
 const key=args.find(x=>Object.hasOwn(universe,x))||'SOL';
 const settings={};
 for(const a of args){
  if(['--live','--csv','--calibrated',key].includes(a))continue;
  const match=/^(width|hours|capital|fees|slippage|flat|offset)=(\d+(?:\.\d+)?)$/.exec(a);
  if(!match||Object.hasOwn(settings,match[1]))throw Error('Unexpected input. See --help.');
  settings[match[1]]=Number(match[2]);
 }
 const sample=args.includes('--live')?await current(key):JSON.parse(await readFile(new URL('./dist/week.json',import.meta.url),'utf8'))[key];
 if(args.includes('--calibrated')){
  if(settings.width!==undefined)throw Error('Choose width or --calibrated.');
  settings.width=sample.calibration[settings.hours??168]?.width;
 }
 const {path,...out}=simulate(sample,settings);
 console.error('Powered by Coingecko API https://www.coingecko.com/en/api and GeckoTerminal https://www.geckoterminal.com/');
 console.error('Passive scenario. Fee income is a user assumption. No wallet or trade.');
 if(args.includes('--csv'))process.stdout.write(csv({...out,path}));
 else console.log(JSON.stringify({...out,from:new Date(path[0].t*1000).toISOString(),until:new Date(out.final.t*1000).toISOString(),source:args.includes('--live')?'refreshed':'recorded',pool:universe[key].pool,comparison:sample.calibration[out.spec.hours]},null,2));
}catch(error){console.error(error.message);process.exitCode=1}
