import { useEffect, useState } from 'react';
import UserCenter from '../user/UserCenter.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';
import { groupAccountProducts } from '../user/user-center-model.js';
import catalog from '../../catalog/products.v1.json';

const allFunds=groupAccountProducts(catalog.products);
function storedFavorites(){try{const value=JSON.parse(localStorage.getItem('etf-favorites')||'[]');return Array.isArray(value)?value.filter(v=>typeof v==='string'):[];}catch{return [];}}
export default function PlatformAccount({onClose}) {
  const {user,logout,isLocalPreview}=useAuth();
  const [favorites,setFavorites]=useState(storedFavorites);
  useEffect(()=>{
    const sync=()=>setFavorites(storedFavorites());
    window.addEventListener('storage',sync);
    window.addEventListener('wiseticks:favorites-changed',sync);
    return()=>{window.removeEventListener('storage',sync);window.removeEventListener('wiseticks:favorites-changed',sync);};
  },[]);
  const toggle=code=>{const next=favorites.includes(code)?favorites.filter(v=>v!==code):[...favorites,code];setFavorites(next);try{localStorage.setItem('etf-favorites',JSON.stringify(next));window.dispatchEvent(new Event('wiseticks:favorites-changed'));}catch{/* Browsing remains available when storage is disabled. */}};
  return user?<UserCenter user={user} onClose={onClose} onLogout={async()=>{const done=await logout();if(done)onClose();return done;}} favorites={favorites} allFunds={allFunds} onToggleFavorite={toggle} localPreview={isLocalPreview}/>:null;
}
