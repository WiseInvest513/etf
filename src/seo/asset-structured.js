import { SITE_ORIGIN } from './seo-content.js';

export function platformWebPageStructured(page) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: page.heading,
    description: page.description,
    url: `${SITE_ORIGIN}${page.path}`,
    isPartOf: { '@type': 'WebSite', name: 'WiseTicks', url: SITE_ORIGIN },
  };
}

export function assetStructuredData(page) {
  return {
    ...platformWebPageStructured(page),
    about: { '@type': 'Thing', name: page.name || page.heading, identifier: page.symbol },
  };
}

export function homeStructuredData(page) {
  return { '@context': 'https://schema.org', '@type': 'WebSite', name: 'WiseTicks', url: `${SITE_ORIGIN}/`, description: page.description };
}
