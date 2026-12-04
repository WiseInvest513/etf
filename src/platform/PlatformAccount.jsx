import { useState } from 'react';
import UserCenter from '../user/UserCenter.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';
import { mergeProductData } from '../product/product-detail-model.js';
import catalog from '../../catalog/products.v1.json';

const categoryKey={nasdaq_passive:'nasdaq',sp500_passive:'sp500',us_active:'active'};
const allFunds={nasdaq:[],sp500:[],active:[],etfs:[]};
for(const product of catalog.products){const key=product.product_type==='etf'?'etfs':categoryKey[product.category];if(key)allFunds[key].push(mergeProductData(product,{}));}
function storedFavorites(){try{const value=JSON.parse(localStorage.getItem('etf-favorites')||'[]');return Array.isArray(value)?value.filter(v=>typeof v==='string'):[];}catch{return [];}}
export default function PlatformAccount({onClose}) {
  const {user,logout,isLocalPreview}=useAuth();
  const [favorites,setFavorites]=useState(storedFavorites);
  const toggle=code=>{const next=favorites.includes(code)?favorites.filter(v=>v!==code):[...favorites,code];setFavorites(next);try{localStorage.setItem('etf-favorites',JSON.stringify(next));window.dispatchEvent(new Event('wiseticks:favorites-changed'));}catch{/* Browsing remains available when storage is disabled. */}};
  return user?<UserCenter user={user} onClose={onClose} onLogout={async()=>{if(await logout())onClose();}} favorites={favorites} allFunds={allFunds} onToggleFavorite={toggle} localPreview={isLocalPreview}/>:null;
}
