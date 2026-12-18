import {colors} from './portfolio-chart-model.js';
import {SITE_ORIGIN} from '../seo/seo-content.js';

// Chart shares use the same snapshot, order and metric as the research view.
export async function renderHoldChart({title,subtitle,rows,source,path}){
  await document.fonts.ready;
  const width=1080,rowHeight=96,header=252,height=header+rows.length*rowHeight+178;
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  const ink='#172636',muted='#596677',gold='#e6c267',paper='#f7f6f0';
  const text=(value,x,y,size=21,color=ink,weight=500,align='left',max=width-90)=>{
    ctx.font=weight+' '+size+'px HoldPosterInter, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle=color;ctx.textAlign=align;
    let label=String(value??'—');
    if(ctx.measureText(label).width>max){
      while(label.length&&ctx.measureText(label+'…').width>max)label=label.slice(0,-1);
      label+='…';
    }
    ctx.fillText(label,x,y);
  };
  const rect=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  rect(paper,0,0,width,height);
  text('WISE HOLD',40,58,34,ink,850);rect(gold,40,70,76,5);
  text('机构持仓研究',1040,58,23,ink,700,'right');
  text(title,40,131,43,ink,800);text(subtitle,40,174,23,muted);
  rect(ink,0,196,width,56);
  text('申报机构',40,233,22,gold,700);text('上季 / 本季仓位',382,233,22,gold,700);
  text('本季申报市值',847,233,22,gold,700,'right');text('股数变化',1040,233,22,gold,700,'right');
  const max=Math.max(1,...rows.flatMap(r=>[r.weight||0,r.priorWeight||0]));
  rows.forEach((r,i)=>{
    const y=header+i*rowHeight;
    const hue=colors[i%colors.length];
    rect('#d8dad7',40,y+rowHeight-1,1000,1);
    rect(hue,40,y+22,7,50);
    text(r.label,62,y+43,23,ink,700,'left',302);text(r.detail,62,y+72,18,muted,500,'left',302);
    [r.priorWeight,r.weight].forEach((weight,j)=>{
      const base=y+23+j*35;
      rect('#e7e7e1',382,base,190,15);
      rect(j?hue:hue+'60',382,base,(weight||0)/max*190,15);
      text(weight==null?'—':weight.toFixed(2)+'%',672,base+15,19,j?ink:muted,j?750:500,'right');
    });
    text(r.value,847,y+57,22,ink,650,'right',162);
    text(r.change,1040,y+57,23,r.direction==='up'?'#23745b':r.direction==='down'?'#bd4f50':muted,700,'right',176);
  });
  const bottom=header+rows.length*rowHeight;
  text('仓位按各机构的申报组合计算。浅色为上季，实色为本季。',40,bottom+41,20,muted);
  text(source||'SEC 13F 公开申报',40,bottom+77,20,muted);
  rect(ink,40,bottom+102,1000,2);
  text('WiseTicks',40,bottom+150,30,ink,800);
  const url=new URL(path,SITE_ORIGIN);
  text(url.host+url.pathname,1040,bottom+150,23,ink,650,'right',740);
  return canvas;
}
