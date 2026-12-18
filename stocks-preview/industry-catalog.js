import snapshot from './industry-catalog.json' with {type:'json'};
import taxonomy from './taxonomy.json' with {type:'json'};

export const INDUSTRIES = snapshot.industries;
export const CHAIN_RELATIONS = snapshot.relations;
export const CHAIN_AUDIT = snapshot.relationshipAudit;
export const CHAIN_IMPORTED_ON = snapshot.importedOn;
const coveredSymbols = new Set(taxonomy.companies.map(company=>company.symbol));
export const industryFor = sectorId => INDUSTRIES.find(industry=>industry.id===sectorId);
export const industryCompany = (industry,id) => industry?.companies.find(company=>company.id===id);
export function companyProfileSymbol(company) {
  // A source catalog identifier is not proof of a supported, listed instrument.
  return company?.ticker && company.ticker!=='N/A' && coveredSymbols.has(company.ticker) ? company.ticker : null;
}
const hbmRelations = new Set([
  'micron-to-nvidia-hbm3e','skhynix-to-nvidia-hbm3e',
  'skhynix-to-tsmc-hbm-packaging','micron-to-tsmc-hbm-packaging',
]);
export function relationsForModule(industry,module,all=false) {
  if(industry.id==='memory') return module.id==='hbm' ? CHAIN_RELATIONS.filter(r=>hbmRelations.has(r.id)) : [];
  if(industry.id!=='ai_chip') return [];
  const ids=new Set(module.companyIds);
  return all ? CHAIN_RELATIONS : CHAIN_RELATIONS.filter(r=>ids.has(r.fromCompanyId)||ids.has(r.toCompanyId));
}
export function companyIndustryRoles(symbol) {
  return INDUSTRIES.flatMap(industry=>industry.companies.filter(c=>c.ticker===symbol && companyProfileSymbol(c)).map(company=>({
    industry,company,modules:industry.modules.filter(module=>module.companyIds.includes(company.id)),
  })));
}
