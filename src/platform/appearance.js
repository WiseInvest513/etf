import {createContext,useEffect,useState} from 'react';

export const Appearance=createContext(false);
const preference='wiseticks:hold:theme';
export function useAppearance(enabled){
  const [mode,setMode]=useState(()=>{
    try{return localStorage.getItem(preference);}catch{return null;}
  });
  const [system,setSystem]=useState(()=>window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(()=>{
    const media=window.matchMedia('(prefers-color-scheme: dark)');
    const change=e=>setSystem(e.matches);
    const sync=e=>{if(e.key===preference)setMode(e.newValue);};
    media.addEventListener('change',change);
    window.addEventListener('storage',sync);
    return ()=>{media.removeEventListener('change',change);window.removeEventListener('storage',sync);};
  },[]);
  const dark=enabled&&(mode?mode==='dark':system);
  function toggle(){
    const next=dark?'light':'dark';
    setMode(next);
    try{localStorage.setItem(preference,next);}catch{/* Still switch for this visit. */}
  }
  return {dark,toggle};
}
