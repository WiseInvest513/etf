import {createContext,useContext} from 'react';
export const StockQuotesContext=createContext({quotes:{},loading:true,error:null,sharedCount:0,archiveCount:0});
export const useStockQuotes=()=>useContext(StockQuotesContext);
