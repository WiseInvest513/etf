import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {filteredShareUrl} from './hold-poster-model.js';
import {MAG_SEVEN,companyDirectory,companyResearch,magSevenMatrix,cellText,formatWeight} from './company-research.js';

const period='2026-09-30';
const row={kind:'STOCK',state:'unchanged',reportDate:period,shares:15,priorShares:15,weight:15,priorWeight:10,fundId:'a',fundName:'A'};
const fund={id:'a',value:1500,comparable:true,currentReportDate:period};
test('company summary distinguishes share count and weight, retaining exits separately',()=>{
  const research=companyResearch({symbol:'AMZN',holders:[
    row,{...row,fundId:'b',weight:0,shares:0,state:'exit'},
    {...row,fundId:'c',kind:'PUT'},{...row,fundId:'d',reportDate:'2026-06-30'},
    {...row,fundId:'e',state:'unknown',shares:null,weight:null},
  ]},period);
  assert.match(research.intro,/AWS/);
  assert.match(research.summary,/15\.00%/);
  assert.match(research.summary,/10\.00%/);
  assert.equal(research.count,1);
  assert.equal(research.changes.exit,1);
  assert.equal(research.changes.unknown,1);
  assert.equal(research.changes.unchanged,1);
  assert.deepEqual(research.leaders,[row]);
});
test('Alphabet matrix merges share classes before calculating changes, never sums percentages',()=>{
  const matrix=magSevenMatrix({
    currentReportDate:period,funds:[fund,{...fund,id:'b',value:null},{...fund,id:'c',comparable:false}],
    companies:[
      {symbol:'GOOGL',holders:[row,{...row,kind:'CALL'}]},
      {symbol:'GOOG',holders:[{...row,shares:25,priorShares:5,weight:25,state:'increase'}]},
    ],
  });
  const col=MAG_SEVEN.indexOf('GOOGL');
  assert.equal(cellText(matrix[0].cells[col],'weight'),'40.00%');
  assert.equal(cellText(matrix[0].cells[col],'change'),'+100.00%');
  assert.equal(cellText(matrix[0].cells[0],'weight'),'—');
  assert.equal(cellText(matrix[1].cells[col],'weight'),'缺报告');
  assert.equal(cellText(matrix[2].cells[col],'change'),'待对比');
  assert.equal(formatWeight(.001),'<0.01%');
});
test('confidential changes stay distinct from purchases and sales',()=>{
  const [result]=magSevenMatrix({
    currentReportDate:period,funds:[fund],
    companies:[
      {symbol:'MSFT',holders:[{...row,priorShares:0,state:'disclosed'}]},
      {symbol:'AMZN',holders:[{...row,shares:0,weight:0,state:'omitted'}]},
    ],
  });
  assert.equal(cellText(result.cells[0],'change'),'新披露');
  assert.equal(cellText(result.cells[2],'change'),'未再披露');
  assert.equal(cellText(result.cells[2],'weight'),'未再披露');
});
test('matrix gives the exact number of distinct reporting funds for each company in the local 13F snapshot',async()=>{
  const index=JSON.parse(await readFile(new URL('../../public/hold/data/index.json',import.meta.url),'utf8'));
  const matrix=magSevenMatrix(index);
  assert.equal(matrix.length,index.funds.length);
  MAG_SEVEN.forEach((ticker,i)=>{
    const companies=index.companies.filter(c=>c.symbol===ticker||(ticker==='GOOGL'&&c.symbol==='GOOG'));
    const holders=companies.flatMap(c=>c.holders).filter(h=>h.reportDate===index.currentReportDate&&h.kind==='STOCK'&&h.shares>0);
    assert.equal(matrix.filter(r=>r.cells[i]?.shares>0).length,new Set(holders.map(h=>h.fundId)).size);
  });
});

test('company directory restores a filtered preview and only shares the highlighted ticker',()=>{
  const all=[
    {symbol:'AMZN',name:'亚马逊',count:5,holders:[]},
    {symbol:'AAPL',name:'苹果',count:4,holders:[]},
    {symbol:'SPCX',name:'SpaceX',count:3,holders:[{name:'Space Exploration'}]},
  ];
  const base='https://www.wise-etf.com/hold/companies';
  const initial=companyDirectory(all,'');
  assert.equal(initial.selected.symbol,'AMZN');
  assert.equal(initial.search,'');
  const result=companyDirectory(all,'?q=SpCx&sort=symbol&focus=AMZN');
  assert.equal(result.selected.symbol,'SPCX');
  assert.equal(result.query,'SpCx');
  assert.equal(result.sort,'symbol');
  assert.deepEqual(companyDirectory(all,result.search),result);
  assert.equal(filteredShareUrl(base,result.search),base+'?focus=SPCX');
  assert.equal(filteredShareUrl(base+'/SPCX',result.search),base+'/SPCX');
  assert.equal(companyDirectory(all,'?q=亚马逊').selected.symbol,'AMZN');
  assert.equal(companyDirectory(all,'?q=exploration').selected.symbol,'SPCX');
  assert.equal(companyDirectory(all,'?sort=symbol').selected.symbol,'AAPL');
  assert.equal(companyDirectory(all,'?sort=symbol&focus=amzn').selected.symbol,'AMZN');
  assert.equal(companyDirectory(all,'?sort=bad&focus=bad').search,'');
  assert.equal(companyDirectory(all,'?q=missing&focus=AMZN').search,'q=missing');
});
