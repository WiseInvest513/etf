import { premiumQuality } from './etf-activity.js';
import { chinaCalendarDate, etfPremiumView } from '../data/model.js';

function day(value) {
  const date=chinaCalendarDate(value);
  return date && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date ? date : '';
}

// A quote can use yesterday's NAV, an IOPV or a same-day NAV. None is the
// historical percentile input; that comes from the verified close series.
export function referenceReading(row) {
  const view=etfPremiumView(row);
  const quote=day(view.quoteAsOf), ref=day(view.referenceAsOf);
  const mismatch=view.alignment==='misaligned';
  const iopv=view.source==='iopv';
  const cross=quote && ref && quote!==ref;
  const available=Boolean(quote && ref && !mismatch && premiumQuality(row));
  const basis=mismatch?'日期错位':!available?'待确认':iopv?'IOPV 参考':cross?'跨日估算':'同日收盘';
  const label=view.kind==='stale' && available?'历史'+basis:basis;
  const dates='价格 '+(quote||'待确认')+' · '+(iopv?'IOPV ':'净值 ')+(ref||'待确认');
  const value=available?view.value:null;
  return {quote,ref,available,value,basis,label,dates};
}

export function referenceAgainstClose(row,latest) {
  if (!row || !latest) return '';
  const r=referenceReading(row);
  if (!r.quote || !r.ref || (!r.available && r.basis!=='日期错位')) return '';
  if (r.basis==='同日收盘' && r.quote===latest.date && r.value.toFixed(2)===latest.premium.toFixed(2)) return '';
  const reading=r.available?r.label+' '+r.value.toFixed(2)+'%':r.label+'，不作比较';
  return reading+' · '+r.dates;
}
