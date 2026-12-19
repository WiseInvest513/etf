export const filingNote='股数变化率为两季末申报股数之差除以上期股数。上期为零时不算比例，缺报时标为“待对比”。13F-HR/A 为修订申报。';

// Keep the effective filing chain once per fund. A restatement replaces the
// original in the snapshot, while a supplementary amendment adds a source.
export function filingReports(fund){
  return [fund.current,fund.previous].filter(Boolean).map(({reportDate,sources})=>({
    reportDate,sources:sources.map(({form,filed,url})=>({form,filed,url})),
  }));
}

export function holderReports(holder,reports){
  // A single available filing can belong to either quarter. Never infer its
  // period from the array offset, or its original filing date from an amendment.
  const find=(date,legacyUrl)=>reports
    ? reports.find(report=>report.reportDate===date)
    : legacyUrl && {reportDate:date,sources:[{url:legacyUrl}]};
  return {
    current:find(holder.reportDate,holder.source),
    previous:find(holder.previousReportDate,holder.previousSource),
  };
}
