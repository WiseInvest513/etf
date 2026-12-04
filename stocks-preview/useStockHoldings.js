import {useEffect,useState} from 'react';
import {useAuth} from '../src/auth/AuthProvider.jsx';
const pending=new Map();
export function useStockHoldings(){
 const {user,loading:authLoading}=useAuth();
 const scope=user?`${user.wiseUserId}:${user.membershipTier}`:'guest';
 const [state,setState]=useState({scope:null,data:null,loading:true,error:null});
 useEffect(()=>{
  if(authLoading||!user)return;
  let active=true;
  if(!pending.has(scope))pending.set(scope,fetch('/api/v2/qdii/valuations',{credentials:'same-origin',signal:AbortSignal.timeout(20000)}).then(async r=>{if(!r.ok)throw Error(r.status===401?'登录后查看已授权的持仓数据':'持仓快照暂不可用');return r.json();}).finally(()=>pending.delete(scope)));
  pending.get(scope).then(data=>{if(active)setState({scope,data,loading:false,error:null});}).catch(error=>{if(active)setState({scope,data:null,loading:false,error:error.message});});
  return()=>{active=false;};
 },[scope,authLoading,user]);
 if(!authLoading&&!user)return {data:null,loading:false,error:'登录后查看已授权的持仓数据'};
 return state.scope===scope?state:{data:null,loading:true,error:null};
}
