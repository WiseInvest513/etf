import { mergeProductData } from '../product/product-detail-model.js';

export const ACCOUNT_GROUPS = [
  { key: 'nasdaq', category: 'nasdaq_passive', label: '纳指基金', href: '/nasdaq', description: '比较跟踪纳指的基金产品', icon: 'chart' },
  { key: 'sp500', category: 'sp500_passive', label: '标普基金', href: '/sp500', description: '了解标普 500 指数产品', icon: 'grid' },
  { key: 'active', category: 'us_active', label: '主动基金', href: '/active', description: '查看美股主动管理基金', icon: 'globe' },
  { key: 'etfs', category: 'etfs', label: '场内 ETF', href: '/etf', description: '核对场内价格与折溢价', icon: 'layers' },
];

export function groupAccountProducts(products) {
  const grouped = Object.fromEntries(ACCOUNT_GROUPS.map(group => [group.key, []]));
  for (const product of products) {
    const group = product.product_type === 'etf'
      ? ACCOUNT_GROUPS.find(item => item.key === 'etfs')
      : ACCOUNT_GROUPS.find(item => (product.categories || [product.category]).includes(item.category));
    if (group) grouped[group.key].push(mergeProductData(product, {}));
  }
  return grouped;
}

export function flattenAccountFunds(groups) {
  const unique = new Map();
  for (const group of ACCOUNT_GROUPS) {
    for (const fund of groups[group.key] || []) {
      if (!unique.has(fund.code)) unique.set(fund.code, {
        ...fund, categoryKey: group.key, categoryLabel: group.label,
        href: `/${group.key === 'etfs' ? 'etf' : 'fund'}/${fund.code}`,
      });
    }
  }
  return [...unique.values()];
}

export function orderedFavorites(funds, favorites) {
  const byCode = new Map(funds.map(fund => [fund.code, fund]));
  return [...new Set(favorites)].reverse().map(code => byCode.get(code)).filter(Boolean);
}

export function accountMetric(fund, key, suffix = '') {
  const value = fund[key];
  if (value == null || value === '' || !Number.isFinite(Number(value))) return { text: '—', date: '暂无数据' };
  const date = fund[key === 'fee_rate' ? 'fee_as_of' : `${key}_as_of`]
    || (key === 'fee_rate' ? fund.metadata_as_of : null);
  return {
    text: `${key === 'rolling_1y' && Number(value) > 0 ? '+' : ''}${Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}${suffix}`,
    date: date ? String(date).slice(0, 10) : '日期待确认',
  };
}
