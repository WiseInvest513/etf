import { useState } from 'react';
import nvidiaLogo from '../../stocks-preview/assets/nvidia.ico';
import appleLogo from '../../stocks-preview/assets/aapl.ico';
import microsoftLogo from '../../stocks-preview/assets/microsoft.ico';
import PlatformIcon from './PlatformIcon.jsx';

// Reuse the same brand assets as the company list and market overview.
const LOGOS = {
  NDX: '/wiseticks/brands/nasdaq.ico',
  NVDA: nvidiaLogo,
  AAPL: appleLogo,
  MSFT: microsoftLogo,
  BTC: '/wiseticks/brands/bitcoin.png',
  ETH: '/wiseticks/brands/ethereum.svg',
  SOL: '/wiseticks/brands/solana.svg',
  BNB: '/wiseticks/brands/bnb.svg',
};
// These are compact ticker labels, not substitutes for official index logos.
const LABELS = { SPX: 'S&P', DJI: 'DJI', QQQ: 'QQQ' };

export default function MarketTickerIcon({ item }) {
  const [failed, setFailed] = useState(false);
  const symbol = item.symbol || '';
  const logo = LOGOS[symbol];
  const label = LABELS[symbol];
  let content;
  if (logo && !failed) {
    content = <img className="mt-logo" src={logo} alt="" width="24" height="24" draggable={false} onError={() => setFailed(true)} />;
  } else if (logo || label) {
    content = <span className="mt-symbol">{label || symbol.slice(0, 3)}</span>;
  } else if (item.group === 'metals') {
    content = <svg className="mt-bullion" viewBox="0 0 24 24" fill="none"><path d="m8 3-2 6h12l-2-6H8Zm-4 9-3 8h10l-1-8H4Zm10 0-1 8h10l-3-8h-6Z" fill="currentColor"/><path d="M8 5h6M4 15h4m8 0h3" stroke="white" strokeWidth="1.2" strokeLinecap="round"/></svg>;
  } else if (item.group === 'etf') {
    content = <span className="mt-fund-mark">🧺</span>;
  } else {
    content = <PlatformIcon type={item.group === 'sentiment' || item.symbol === 'CRYPTO-FG' ? 'active' : item.group === 'crypto' ? 'network' : 'market'} />;
  }
  return <span className={`mt-icon mt-icon-${item.group} mt-asset-${symbol.toLowerCase()}${logo ? ' mt-icon-brand' : ''}`} aria-hidden="true">{content}</span>;
}
