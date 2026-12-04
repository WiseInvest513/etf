import {useEffect,useState} from 'react';

// Public risk snapshots only. Share in-flight reads across list and preview;
// cap cold requests independently of the existing quota/premium startup flow.
const cache=new Map(),pending=new Map(),queue=[];
let running=0;
function drain(){
  while(running<2&&queue.length){
    const run=queue.shift();running++;
    run().finally(()=>{running--;drain();});
  }
}
function read(code){
  const previous=cache.get(code);
  if(previous&&previous.expires>Date.now())return Promise.resolve(previous.value);
  if(!pending.has(code)){
    const request=new Promise(resolve=>{
      queue.push(async()=>{
        let value=previous?.value||null;
        try{
          const response=await fetch(`/api/risk/drawdown/${code}`,{signal:AbortSignal.timeout(15000)});
          if(!response.ok)throw new Error('Historical NAV unavailable');
          value=await response.json();
          cache.set(code,{value,expires:Date.now()+6*3600000});
        }catch{
          if(value)value={...value,status:'stale'};
          cache.set(code,{value,expires:Date.now()+300000});
        }finally{pending.delete(code);resolve(value);}
      });
    });
    pending.set(code,request);drain();
  }
  return pending.get(code);
}

export function useRiskSnapshots(codes=[]){
  const key=[...new Set(codes)].filter(code=>/^\d{6}$/.test(code)).sort().join(',');
  const [snapshots,setSnapshots]=useState({});
  useEffect(()=>{
    let active=true;
    // Schedule incrementally so leaving a category does not start more cold reads.
    const requested=key?key.split(','):[];
    let index=0;
    const worker=async()=>{
      while(active&&index<requested.length){
        const code=requested[index++];
        const result=await read(code);
        if(active)setSnapshots(previous=>({...previous,[code]:result}));
      }
    };
    worker();worker();
    return()=>{active=false;};
  },[key]);
  return snapshots;
}

export function drawdownTitle(snapshot){
  if(!snapshot)return '历史净值暂未取得，待更新';
  const data=snapshot.data;
  if(!Number.isFinite(data?.max_drawdown_1y))return `历史净值不足一年或不完整，暂不计算 · ${data?.as_of||'日期待确认'}`;
  return `东方财富 · ${snapshot.caliber} · ${data.window_start} 至 ${data.as_of} · ${data.samples} 个观察值${snapshot.status==='stale'?' · 历史数据待更新':''}`;
}
