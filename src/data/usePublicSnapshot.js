import {useCallback,useEffect,useState} from 'react';

const pending=new Map(),recent=new Map();
function read(path){
  const cached=recent.get(path);
  if(cached&&Date.now()-cached.at<45000)return Promise.resolve(cached.value);
  if(!pending.has(path)){
    pending.set(path,fetch(path,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(28000)})
      .then(async response=>{if(!response.ok)throw new Error('数据暂时无法更新');const value=await response.json();recent.set(path,{value,at:Date.now()});while(recent.size>48)recent.delete(recent.keys().next().value);return value;})
      .finally(()=>pending.delete(path)));
  }
  return pending.get(path);
}
export function usePublicSnapshot(path,{interval=60000,enabled=true}={}){
  const [state,setState]=useState({path:null,value:null,loading:true,error:null});
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    if(!path||!enabled)return;
    let active=true,timer;
    const run=async()=>{
      if(document.hidden){timer=setTimeout(run,interval);return;}
      try{const value=await read(path);if(active)setState({path,value,loading:false,error:null});}
      catch(error){if(active)setState(previous=>({path,value:previous.path===path?previous.value:null,loading:false,error:error.message}));}
      if(active)timer=setTimeout(run,interval);
    };
    const resume=()=>{if(!document.hidden){clearTimeout(timer);run();}};
    run();document.addEventListener('visibilitychange',resume);
    return()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
  },[path,enabled,interval,revision]);
  const refresh=useCallback(()=>{recent.delete(path);setRevision(value=>value+1);},[path]);
  const current=enabled&&state.path===path?state:{value:null,loading:Boolean(enabled&&path),error:null};
  return {data:current.value?.data||null,meta:current.value,loading:current.loading,error:current.error,refresh};
}
