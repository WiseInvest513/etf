import { useState } from 'react';
import StocksWorkspace from '../../stocks-preview/StocksPreview.jsx';
import StockQuotesProvider from '../data/StockQuotesProvider.jsx';
import { Arrow, Dialog } from '../platform/PlatformUI.jsx';
import { QUOTES } from '../../stocks-preview/stock-model.js';
import catalog from '../../stocks-preview/taxonomy.json';
import '../crypto/crypto.css';
import '../crypto/typography.css';
import '../../stocks-preview/preview.css';
import '../../stocks-preview/research.css';
import '../../stocks-preview/workspace.css';
import './stocks-page.css';

const QUOTE_SYMBOLS = [...new Set(catalog.sectors.flatMap(sector => sector.primary_symbols))];
// Native dialog.showModal() honors this attribute after React mounts the focus target.
const initialFocus = node => { if (node) node.setAttribute('autofocus', ''); };

// Reuse the existing stock workspaces inside the application's shared shell.
export default function StocksPage() {
  const [showNotice, setShowNotice] = useState(true);
  return <>
    <StockQuotesProvider symbols={QUOTE_SYMBOLS} archive={QUOTES}><StocksWorkspace/></StockQuotesProvider>
    {showNotice && <Dialog title={<span ref={initialFocus} tabIndex={-1} className="stocks-notice-title">美股内容完善中</span>} onClose={() => setShowNotice(false)} className="stocks-availability-dialog">
      <div className="stocks-notice-brand"><img src="/wiseticks/brand/wiseticks-icon.svg" width="28" height="28" alt=""/><span>WISETICKS</span><span className="stocks-notice-section">美股</span></div>
      <p className="stocks-notice-description">数据和内容正在逐步接入，敬请期待。</p>
      <p className="stocks-notice-description">你可以先浏览当前已开放的功能。</p>
      <div className="wt-button-row"><button type="button" className="wt-button wt-primary" onClick={() => setShowNotice(false)}>继续浏览<Arrow/></button></div>
    </Dialog>}
  </>;
}
