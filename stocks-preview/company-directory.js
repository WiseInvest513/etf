import {COMPANY_DIRECTORY as catalogCompanies,knownCompanyName} from './company-catalog.js';
import {QUOTES} from './stock-model.js';

export const companyName = symbol => knownCompanyName(symbol) || QUOTES[symbol]?.name || symbol;
export const FOCUS_SYMBOLS = new Set(['MU','NVDA','AVGO','MSFT','AMZN','GOOGL','AAPL','TSLA','INTC']);
export const COMPANY_DIRECTORY = catalogCompanies.map(company => ({
  ...company,
  name: companyName(company.symbol),
  searchText: `${company.symbol} ${companyName(company.symbol)} ${QUOTES[company.symbol]?.name || ''} ${company.sector?.label || ''} ${company.products.map(product => product.label).join(' ')}`.toLowerCase(),
}));
