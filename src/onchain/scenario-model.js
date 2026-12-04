// Illustrative cash flows. No route receives an assumed return advantage.
export function buildScenario({monthly,years,annualReturn,otcCap,premium,routes}){
  const months=years*12;
  if(![monthly,years,annualReturn,otcCap,premium].every(Number.isFinite)||monthly<=0||!Number.isInteger(months)||months<1||months>480||annualReturn<=-100||premium<=-100||otcCap<0)throw new RangeError('Invalid scenario');
  const balances=Object.fromEntries(routes.map(route=>[route.key,{invested:0,cash:0}]));
  const data=[{month:0,...Object.fromEntries(routes.map(route=>[route.key,0]))}];
  for(const route of routes)if(![route.buyFee,route.annualFee].every(Number.isFinite)||route.buyFee<0||route.buyFee>=100||route.annualFee<0||route.annualFee>=100)throw new RangeError('Invalid fee');
  for(let month=1;month<=months;month++){
    const point={month};
    for(const route of routes){
      const amount=route.key==='otc'?Math.min(monthly,otcCap):monthly;
      const costBasis=route.key==='exchange'?1+premium/100:1;
      const monthlyFactor=((1+annualReturn/100)*(1-route.annualFee/100))**(1/12);
      const balance=balances[route.key];
      balance.cash+=monthly-amount;
      balance.invested=(balance.invested+amount*(1-route.buyFee/100)/costBasis)*monthlyFactor;
      point[route.key]=balance.invested;
    }
    data.push(point);
  }
  return {data,months,planned:monthly*months,results:routes.map(route=>({...route,...balances[route.key],total:balances[route.key].invested+balances[route.key].cash}))};
}
