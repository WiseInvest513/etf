import {useMemo} from 'react';
import {usePublicSnapshot} from './usePublicSnapshot.js';
import {StockQuotesContext} from './useStockQuotes.js';
import {selectStockQuotes} from './stock-quotes.js';
const EMPTY={};
export default function StockQuotesProvider({symbols,archive=EMPTY,children}){
 const path=`/api/market/stock-quotes?symbols=${encodeURIComponent([...new Set(symbols)].sort().join(','))}`;
 const {data,loading,error}=usePublicSnapshot(path,{interval:60000});
 const value=useMemo(()=>{
  const quotes=selectStockQuotes(symbols,data,archive,Boolean(error));
  return {quotes,loading,error,sharedCount:Object.values(quotes).filter(q=>q.origin==='shared').length,archiveCount:Object.values(quotes).filter(q=>q.origin==='archive').length};
 },[symbols,data,archive,loading,error]);
 return <StockQuotesContext.Provider value={value}>{children}</StockQuotesContext.Provider>;
}
