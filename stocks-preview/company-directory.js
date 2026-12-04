import catalog from './taxonomy.json';
import {NAMES} from './stock-content.js';
import {EXTRA_NAMES,QUOTES} from './stock-model.js';
export const companyName=symbol=>NAMES[symbol]||EXTRA_NAMES[symbol]||QUOTES[symbol]?.name||symbol;
export const FOCUS_SYMBOLS=new Set(['MU','NVDA','AVGO','MSFT','AMZN','GOOGL','AAPL','TSLA','INTC']);
const primary=new Set(catalog.sectors.flatMap(s=>s.primary_symbols));
export const COMPANY_DIRECTORY=catalog.companies.filter(c=>primary.has(c.symbol)).map(c=>{
 const sector=catalog.sectors.find(s=>s.id===c.primary_sector_id);
 const products=catalog.sectors.flatMap(s=>s.products).filter(p=>p.company_symbols.includes(c.symbol));
 return {...c,name:companyName(c.symbol),sector,products,searchText:`${c.symbol} ${companyName(c.symbol)} ${QUOTES[c.symbol]?.name||''} ${sector?.label||''} ${products.map(p=>p.label).join(' ')}`.toLowerCase()};
});
