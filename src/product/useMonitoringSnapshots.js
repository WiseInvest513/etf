import {useEffect,useState} from 'react';
import {useReferencePortfolios,portfolioModel} from '../etf/useReferencePortfolios.js';
import {useAuth} from '../auth/AuthProvider.jsx';

const pending=new Map();
function sharedFetch(path,scope){
  const key=`${scope}:${path}`;
  if(!pending.has(key))pending.set(key,fetch(path,{credentials:'same-origin',cache:'no-store'}).then(async r=>{if(!r.ok)throw new Error('快照暂时无法读取');return r.json();}).finally(()=>pending.delete(key)));
  return pending.get(key);
}
export function useMonitoringSnapshots({enabled=true,market:providedMarket=null}={}){
  const {user,loading:authLoading}=useAuth();
  const references=useReferencePortfolios({enabled});
  const scope=user?`${user.wiseUserId}:${user.membershipTier}`:'guest';
  const [result,setResult]=useState({scope:null,valuations:null,market:null,loading:true,error:null});
  useEffect(()=>{
    if(!enabled||authLoading)return;
    let active=true,timer;
    const run=async()=>{
      if(document.hidden){timer=setTimeout(run,60000);return;}
      const [valuationResult,marketResult]=await Promise.allSettled([
        user?sharedFetch('/api/v2/qdii/valuations',scope):Promise.resolve(null),
        providedMarket?Promise.resolve(providedMarket):sharedFetch('/api/market-sentiment','public'),
      ]);
      if(active){setResult(previous=>({scope,loading:false,
        valuations:valuationResult.status==='fulfilled'?valuationResult.value:previous.scope===scope?previous.valuations:null,
        market:marketResult.status==='fulfilled'?marketResult.value:previous.market,
        error:valuationResult.status==='rejected'?'持仓快照暂时无法更新，保留原始日期。':null,
      }));timer=setTimeout(run,60000);}
    };
    const resume=()=>{if(!document.hidden){clearTimeout(timer);run();}};
    run();document.addEventListener('visibilitychange',resume);
    return()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
  },[enabled,authLoading,scope,user,providedMarket]);
  const current=result.scope===scope?result:{valuations:null,market:null,loading:true,error:null};
  return {...current,market:providedMarket||current.market,user,portfolios:Object.fromEntries(Object.entries(references).map(([key,value])=>[key,portfolioModel(value)]))};
}
