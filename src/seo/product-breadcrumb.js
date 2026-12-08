import { categoryLabel, productRoute } from "../product/product-detail-model.js";
import { CATEGORY_PAGE_META, SITE_ORIGIN, TODAY_PAGE_META } from "./seo-content.js";

export function productCategoryPath(product) {
  if (product.product_type === "etf") return CATEGORY_PAGE_META.etf.path;
  return Object.values(CATEGORY_PAGE_META).find((page) => page.category && product.categories?.includes(page.category))?.path
    || TODAY_PAGE_META.limits.path;
}

export function productBreadcrumb(product) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "WiseTicks", item: `${SITE_ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: categoryLabel(product), item: `${SITE_ORIGIN}${productCategoryPath(product)}` },
      { "@type": "ListItem", position: 3, name: product.name, item: `${SITE_ORIGIN}${productRoute(product)}` },
    ],
  };
}
