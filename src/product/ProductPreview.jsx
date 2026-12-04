import {lazy,Suspense} from 'react';
import {Dialog} from '../platform/PlatformUI.jsx';
import {benchmarkFor} from './monitoring-model.js';
import catalog from '../../catalog/products.v1.json';
import './product-monitoring.css';

const ProductDetailPage=lazy(()=>import('./ProductDetailPage.jsx'));
export default function ProductPreview({type,code,onClose}){
  const product=catalog.products.find(p=>p.code===code&&p.product_type===type);
  const benchmark=benchmarkFor(product);
  const title=product?<span className="pm-preview-title"><span className="pm-preview-meta"><code>{code}</code><span>{product.categories.includes('us_active')?'主动基金':type==='etf'?'场内 ETF':'指数基金'} · {product.share_class==='unspecified'?'人民币':`${product.share_class}类`}</span></span><span className="pm-preview-name">{product.name}{benchmark&&<small>跟踪 {benchmark.name}</small>}</span></span>:'产品详情';
  return <Dialog className="pm-preview" title={title} onClose={onClose}>
    <div className="pm-preview-actions"><a href={`/${type}/${code}`}>打开独立详情 ↗</a></div>
    <Suspense fallback={<p className="pm-empty">正在读取产品数据…</p>}><ProductDetailPage key={`${type}:${code}`} type={type} code={code} embedded/></Suspense>
  </Dialog>;
}
