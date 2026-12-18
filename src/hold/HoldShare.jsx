import {useContext,useEffect,useState} from 'react';
import {Dialog} from '../platform/PlatformUI.jsx';
import {Appearance} from '../platform/appearance.js';
import {reportPath} from './directory-model.js';
import {SITE_ORIGIN} from '../seo/seo-content.js';
import {KINDS,downloadCsv} from './hold-utils.js';
import {csv,quarter,money} from './holdings-model.js';
import {filteredShareUrl,posterReport} from './hold-poster-model.js';
import './hold-share.css';

const paths={
  share:'M12 15V3m-5 5 5-5 5 5M5 11H4v10h16V11h-1',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  copy:'M9 9h12v12H9zM15 6V3H3v12h3',
  link:'m9 15 6-6m-5-2 2.5-2.5a5 5 0 0 1 7 7L17 14m-3 3-2.5 2.5a5 5 0 0 1-7-7L7 10',
};
function Icon({name='share'}){
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function LinkActions({url,title,compact=false,onNotice}){
  const [status,setLocalNotice]=useState('');
  const setStatus=onNotice||setLocalNotice;
  const [manual,setManual]=useState(false);
  async function copyUrl(){
    try{
      await navigator.clipboard.writeText(url);
      setStatus('链接已复制');
      setManual(false);
    }catch{
      setManual(true);
      setStatus('请选择下方网址复制');
    }
  }
  async function shareLink(){
    try{await navigator.share({title,url});}
    catch(error){if(error.name!=='AbortError') await copyUrl();}
  }
  return <>
    <button className="wt-button" type="button" onClick={copyUrl}><Icon name="link"/>复制链接</button>
    {compact&&typeof navigator!=='undefined'&&typeof navigator.share==='function'&&<button type="button" className="wt-button" onClick={shareLink}><Icon/>系统分享</button>}
    {status&&<p role="status" className="hold-share-notice">{status}</p>}
    {manual&&<input aria-label="页面网址" readOnly value={url} onFocus={e=>e.target.select()}/>}
  </>;
}

// Render into the shared portal with the same theme as the page that opened it.
function ShareTrigger({children,compact=false,buttonLabel}){
  const dark=useContext(Appearance);
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="wt-button hold-share-trigger" aria-haspopup="dialog"
      onClick={()=>setOpen(true)}>
      <Icon/>{buttonLabel||(compact?'分享':'分享与导出')}
    </button>
    {open&&<Dialog title={compact?'分享页面':'分享与导出'} onClose={()=>setOpen(false)}
      className={['wt-platform','hold-share-dialog',compact?'is-link':'',dark?'hold-dark':''].join(' ')}>
      {children}
    </Dialog>}
  </>;
}

function LinkPreview({path,title}){
  const [url]=useState(()=>filteredShareUrl(new URL(path,SITE_ORIGIN),window.location.search));
  return <div className="hold-share-actions">
    <strong>{title}</strong>
    <a href={url}>{url}</a>
    <LinkActions url={url} title={title} compact/>
  </div>;
}

export function HoldLinkShare({path,title}){
  return <ShareTrigger compact><LinkPreview path={path} title={title}/></ShareTrigger>;
}

function PosterPreview({title,description,url,filename,renderCanvas,children,exportCsv}){
  const [png,setPng]=useState(null);
  const [error,setError]=useState(false);
  const [notice,setNotice]=useState('');
  const [zoom,setZoom]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true,objectUrl;
    async function generate(){
      const canvas=await renderCanvas();
      if(!active)return;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!active)return;
      if(!blob)throw new Error('PNG encoding failed');
      objectUrl=URL.createObjectURL(blob);
      const file=new File([blob],filename+'.png',{type:'image/png'});
      let shareable=false;
      try{shareable=Boolean(navigator.share&&navigator.canShare?.({files:[file]}));}
      catch{/* Some in-app browsers disallow file sharing but can still download PNG. */}
      setPng({objectUrl,file,blob,shareable,width:canvas.width,height:canvas.height});
    }
    generate().catch(()=>{if(active)setError(true);});
    return ()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[renderCanvas,filename,attempt]);

  async function copyImage(){
    try{
      await navigator.clipboard.write([new ClipboardItem({'image/png':png.blob})]);
      setNotice('图片已复制，可以直接粘贴。');
    }catch{
      setNotice('未能复制图片，请下载 PNG 或打开原图保存。');
    }
  }
  async function shareImage(){
    try{await navigator.share({files:[png.file],title});}
    catch(error){if(error.name!=='AbortError')setNotice('分享未完成，可以下载图片后发送。');}
  }
  return <div className="hold-share-layout">
    <div className="hold-share-preview" aria-label="分享长图预览" aria-busy={!png&&!error}>
      {error?<p role="alert">长图生成失败。<button type="button" className="wt-button" onClick={()=>{setError(false);setAttempt(n=>n+1);}}>重试</button></p>
        :png?<button type="button" className="hold-share-zoom" aria-pressed={zoom} aria-label={zoom?'适应宽度':'放大长图'} onClick={()=>setZoom(!zoom)}>
          <img src={png.objectUrl} alt={title+'长图'} width={png.width} height={png.height}/>
        </button>:<p role="status">正在生成分享长图…</p>}
    </div>
    <div className="hold-share-actions">
      <div className="hold-share-info">
        {children||<><strong>{title}</strong><span>{description}</span></>}
      </div>
      <div className="hold-share-resolution">
        <span>{png?'PNG · '+png.width+' × '+png.height:'PNG 长图'}</span>
        {png&&<a href={png.objectUrl} target="_blank" rel="noreferrer">查看原图 ↗</a>}
      </div>
      <div className="hold-share-buttons">
        {png?<a className="wt-button wt-primary" href={png.objectUrl} download={png.file.name}><Icon name="download"/>下载 PNG</a>
          :<button type="button" className="wt-button wt-primary" disabled><Icon name="download"/>下载 PNG</button>}
        <button type="button" className="wt-button" onClick={copyImage} disabled={!png}><Icon name="copy"/>复制图片</button>
        {png?.shareable&&<button type="button" className="wt-button" onClick={shareImage}><Icon/>分享图片</button>}
        {exportCsv&&<button type="button" className="wt-button" onClick={exportCsv}><Icon name="download"/>完整 CSV</button>}
        <LinkActions url={url} title={title} onNotice={setNotice}/>
      </div>
      {notice&&<p role="status" className="hold-share-notice">{notice}</p>}
    </div>
  </div>;
}

export function HoldPosterShare({title,path,filename,renderCanvas,description,children,exportCsv,buttonLabel}){
  const url=new URL(path,SITE_ORIGIN).href;
  return <ShareTrigger buttonLabel={buttonLabel}>
    <PosterPreview key={filename} title={title} url={url} filename={filename} description={description} renderCanvas={renderCanvas} exportCsv={exportCsv}>
      {children}
    </PosterPreview>
  </ShareTrigger>;
}

export function HoldShare({fund,kind,person,rows,summary}){
  const target=new URL(reportPath(fund.id,person),SITE_ORIGIN);
  if(kind&&kind!=='STOCK')target.searchParams.set('kind',kind);
  const url=target.href;
  const name=person?fund.profile.person:fund.profile.name;
  const category=KINDS.find(([key])=>kind===key)?.[1]||'全部证券';
  const title=name+' · '+quarter(fund.currentReportDate)+' '+category+' 持仓';
  const filename=['WiseTicks',fund.id,fund.currentReportDate,kind].join('-');

  if(!fund.current)return <HoldLinkShare title={title} path={url}/>;
  async function renderCanvas(){
    const {createPoster}=await import('./hold-poster.js');
    return createPoster(posterReport({fund,kind,rows,summary}),url);
  }
  return <HoldPosterShare title={title} path={url} filename={filename} renderCanvas={renderCanvas}
    exportCsv={()=>downloadCsv(filename+'.csv',csv(fund,rows,kind))}>
    <strong>{name}</strong><span>{quarter(fund.currentReportDate)} · {category}</span>
    <b>{money(summary.value)} · {summary.count} 项</b>
    <span>{fund.previous?'按申报市值展示前十持仓，调仓按数量变化分组，每组另列最多六项。':'仅有本季申报数据，暂不展示调仓。'}</span>
  </HoldPosterShare>;
}
