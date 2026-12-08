import { useState } from 'react';

const IDENTITIES = {
  cz: [['cz', 'CZ'], ['yihe', '何一']],
  elon: [['elon', '马斯克']],
  binance: [['binance', '币安']],
  korea: [['upbit', 'Upbit'], ['bithumb', 'Bithumb']],
};

function Portrait({ identity, name }) {
  const [failed, setFailed] = useState(false);
  return failed ? <span className="cn-identity-fallback">{name.slice(0, 2)}</span> : <img src={`/crypto/channels/${identity}.webp`} alt={name} width="28" height="28" decoding="async" onError={() => setFailed(true)} />;
}

export default function ChannelIdentity({ channel }) {
  const identities = IDENTITIES[channel];
  if (identities) return <span className={`cn-channel-mark cn-channel-portraits${identities.length > 1 ? ' cn-channel-pair' : ''}`}>{identities.map(([identity, name]) => <Portrait key={identity} identity={identity} name={name} />)}</span>;
  if (channel === 'main') return <span className="cn-channel-mark cn-channel-brand"><img src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" alt="" width="28" height="28" /></span>;
  const paths = {
    earn: 'M7 17 17 7M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M16 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
    pricechange: 'M2 13h5l3-8 4 14 3-6h5',
    major: 'M7 3v18M3 7l4-4 4 4M17 21V3M13 17l4 4 4-4',
    oi: 'M5 20V12M12 20V7M19 20V3',
  };
  return <span className={`cn-channel-mark cn-mark-${channel}`}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={paths[channel]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>;
}
