import { priceAlert } from './market-row-model.js';
import { changeClass } from './market-model.js';

export default function MarketMoveRow({ item, channel, time, onOpen }) {
  const alert = priceAlert(item.title, channel);
  return <article className="cm-move-row"><button className="cm-move-open" onClick={onOpen} aria-label={`查看异动详情：${item.title}`}>
    {alert ? <>
      <span className="cm-move-main"><b title={alert.pair}>{alert.symbol}</b><strong className={changeClass(alert.change)}>{alert.change > 0 ? '+' : ''}{alert.change}%</strong></span>
      <span className="cm-move-meta"><span>{alert.exchange}合约 · {alert.window}</span><time dateTime={item.published_at}>{time}</time></span>
    </> : <>
      <span className="cm-move-title">{item.title}</span>
      <span className="cm-move-meta"><span>{channel === 'oi' ? 'OI 异动' : channel === 'pricechange' ? '价格异动' : '重大行情'} · 查看详情</span><time dateTime={item.published_at}>{time}</time></span>
    </>}
  </button></article>;
}
