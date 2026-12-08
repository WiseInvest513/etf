const LOGO_WAIT_MS=2000;

async function waitForImages(element) {
  let timeout;
  try {
    await Promise.race([
      Promise.allSettled([...element.querySelectorAll('img')].map(image=>image.decode())),
      new Promise(resolve=>{timeout=setTimeout(resolve,LOGO_WAIT_MS);}),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

function rasterize(image) {
  if(!image?.complete||!image.naturalWidth||!image.naturalHeight)return null;
  const canvas=document.createElement('canvas');
  const ratio=96/Math.max(image.naturalWidth,image.naturalHeight);
  canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
  try {
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function exportEarningsPoster(element) {
  const [{default:html2canvas}]=await Promise.all([
    import('html2canvas'), document.fonts.ready, waitForImages(element),
  ]);
  const dialog=element.closest('dialog');
  if(!dialog?.open)throw new Error('预览已关闭');
  const sourceMarks=[...element.querySelectorAll('[data-earnings-mark]')];
  const copy=element.cloneNode(true);
  copy.style.cssText='position:fixed;left:-20000px;top:0;pointer-events:none;';
  copy.inert=true;
  copy.setAttribute('aria-hidden','true');

  // Draw the browser's decoded images into an in-memory copy. The PNG renderer
  // never needs to load the remote company logos again or wait for a missing logo.
  const decodedLogos=new Map();
  for(const [index,mark] of [...copy.querySelectorAll('[data-earnings-mark]')].entries()){
    const image=sourceMarks[index].querySelector('img');
    const source=image?.currentSrc;
    const url=decodedLogos.get(source)||rasterize(image);
    if(source&&url)decodedLogos.set(source,url);
    const node=document.createElement(url?'img':'span');
    if(url){node.src=url;node.alt='';}
    else{node.className='sp-company-initials';node.textContent=mark.dataset.earningsMark;}
    mark.replaceChildren(node);
  }

  // Inherit the dialog tokens without inheriting the interactive preview's scale.
  dialog.append(copy);
  try {
    const canvas=await html2canvas(copy,{scale:2,backgroundColor:'#fff',logging:false});
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>{
      if(blob)resolve(blob);else reject(new Error('PNG 导出失败'));
    },'image/png'));
  } finally {
    copy.remove();
  }
}
