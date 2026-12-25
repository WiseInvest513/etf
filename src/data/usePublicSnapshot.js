import {useCallback,useEffect,useMemo,useState} from 'react';
import {readStockSnapshotSeed,settlePublicSnapshot} from './stock-snapshot-seed.js';

const pending=new Map(),recent=new Map();
function read(path,revalidate){
  const cached=recent.get(path);
  if(!revalidate&&cached&&Date.now()-cached.at<45000)return Promise.resolve(cached.value);
  if(!pending.has(path)){
    pending.set(path,fetch(path,{...(revalidate?{cache:'no-store'}:{}),headers:{Accept:'application/json'},signal:AbortSignal.timeout(28000)})
      .then(async response=>{if(!response.ok)throw new Error('数据暂时无法更新');const value=await response.json();recent.set(path,{value,at:Date.now()});while(recent.size>48)recent.delete(recent.keys().next().value);return value;})
      .finally(()=>pending.delete(path)));
  }
  return pending.get(path);
}
export function usePublicSnapshot(path,{interval=60000,enabled=true,revalidate=false,retryOnce}={}){
  const seed=useMemo(()=>readStockSnapshotSeed(path),[path]);
  const [state,setState]=useState({path:null,value:null,loading:true,error:null});
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    if(!path||!enabled)return;
    let active=true,timer,running=false,retried=false;
    const run=async()=>{
      if(running)return;
      if(document.hidden){timer=setTimeout(run,interval);return;}
      running=true;
      let delay=interval;
      try{
        const value=await read(path,revalidate);
        if(!retried && retryOnce?.(value)){ retried=true; delay=2500; }
        if(active)setState(previous=>({path,...settlePublicSnapshot(path,previous.path===path?previous.value:seed,value),loading:false}));
      }catch(error){
        if(active)setState(previous=>({path,...settlePublicSnapshot(path,previous.path===path?previous.value:seed,null,error.message),loading:false}));
      }
      running=false;
      if(active)timer=setTimeout(run,delay);
    };
    const resume=()=>{if(!document.hidden){clearTimeout(timer);run();}};
    run();document.addEventListener('visibilitychange',resume);
    return()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
  },[path,enabled,interval,revision,seed,revalidate,retryOnce]);
  const refresh=useCallback(()=>{recent.delete(path);setRevision(value=>value+1);},[path]);
  const current=enabled&&state.path===path?state:{value:enabled?seed:null,loading:Boolean(enabled&&path),error:null};
  return {data:current.value?.data||null,meta:current.value,loading:current.loading,error:current.error,refresh};
}
