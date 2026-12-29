import './mobile-market-table.css';

export function MarketTableViewButton({ compact, onClick }) {
  return <button className="pm-button wm-table-toggle" type="button" onClick={onClick}>{compact ? '完整表' : '重点列'}</button>;
}

export function MarketTableReading({ value, tone, label, dates, validEtf }) {
  return <>
    <div className="wm-reading" data-etf-reading={validEtf ? "valid" : undefined}><strong>{value}</strong>{label && <span className={tone ? 'is-' + tone : undefined}>{label}</span>}</div>
    {dates.map(([name, date]) => {
      const day = date ? String(date).slice(0, 10) : null;
      return <small key={name}>{name} {day ? <time dateTime={day}>{day}</time> : '待确认'}</small>;
    })}
  </>;
}

function SortHeading({ label, column, sortKey, sortDirection, onSort }) {
  const active = column === sortKey;
  return <th scope="col" aria-sort={active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}>
    <button type="button" aria-label={'按' + label + '排序'} onClick={event => onSort(column, event)}>{label}<span aria-hidden="true">{active ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></button>
  </th>;
}

export default function MobileMarketTable({ rows, hrefFor, nameLabel, metricLabel, metricKey, sortKey, sortDirection, onSort, renderReading }) {
  return <div className="wm-market-table">
    <table aria-label={nameLabel + '和' + metricLabel}>
      <thead><tr>
        <SortHeading label={nameLabel} column="name" sortKey={sortKey} sortDirection={sortDirection} onSort={onSort}/>
        <SortHeading label={metricLabel} column={metricKey} sortKey={sortKey} sortDirection={sortDirection} onSort={onSort}/>
      </tr></thead>
      <tbody>{rows.map(row => <tr key={row.code}>
        <td><a href={hrefFor(row)}><b>{row.name}</b><span>{row.code}</span></a></td>
        <td>{renderReading(row)}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}
