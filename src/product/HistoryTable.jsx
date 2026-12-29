import { memo } from 'react';
import { useReadingEvents } from '../tools/useReadingEvents.js';
import { historyTable } from './history-table.js';
import './history-table.css';

function HistoryTable({rows,type}) {
  const trackRead=useReadingEvents();
  const {headers,cells,title}=historyTable(rows,type);
  if(!cells.length) return null;
  const etf=type==='etf';
  const year=cells[0][0].slice(0,4);
  const oneYear=etf && cells.every(([day])=>day.startsWith(year));
  return <details className="wt-history-days" data-series={type}>
    <summary onClick={event=>{
      if(!event.currentTarget.parentElement.open)trackRead(event,etf?'etf_detail':'qdii_detail');
    }}>{title}</summary>
    <div tabIndex={0} role="region" aria-label={title}>
      <table aria-label={title}>
        {etf && <caption>{oneYear && <span>{year} 年 · </span>}收盘价与净值单位为元</caption>}
        <thead><tr>
          <th scope="col">{headers[0]}</th>
          {etf && <th scope="col" className="wt-history-priority">{headers[3]}</th>}
          {headers.slice(1).map((h,i)=><th key={h} scope="col">{etf && i<2
            ? <>{i===0?'收盘':'净值'}<span>{i===0?'价（元）':'（元）'}</span></> : h}</th>)}
        </tr></thead>
        <tbody>{cells.map(([date,...values])=><tr key={date}>
          <th scope="row"><time dateTime={date}>{oneYear
            ? <><span>{date.slice(0,5)}</span>{date.slice(5)}</> : date}</time></th>
          {etf && <td className="wt-history-priority">{values[2]}</td>}
          {values.map((v,i)=><td key={headers[i+1]}>{v}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </details>;
}

export default memo(HistoryTable);
