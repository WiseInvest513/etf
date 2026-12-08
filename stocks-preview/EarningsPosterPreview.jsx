import {useLayoutEffect,useRef,useState} from 'react';

export default function EarningsPosterPreview({children,expanded}){
  const viewportRef=useRef(null);
  const sheetRef=useRef(null);
  const [layout,setLayout]=useState(null);

  useLayoutEffect(()=>{
    const viewport=viewportRef.current;
    const poster=sheetRef.current.firstElementChild;
    const dialog=viewport.closest('dialog');
    let frame;

    function measure(){
      const width=poster.offsetWidth;
      const height=poster.offsetHeight;
      if(!width||!height||!viewport.clientWidth)return;

      const horizontalFit=Math.min(1,viewport.clientWidth/width);
      let scale=horizontalFit;
      if(dialog&&viewport.clientWidth>=640){
        const dialogStyle=getComputedStyle(dialog);
        const viewportChrome=viewport.offsetHeight-viewport.clientHeight;
        const availableHeight=Math.floor(parseFloat(dialogStyle.maxHeight)-
          (viewport.getBoundingClientRect().top-dialog.getBoundingClientRect().top)-
          parseFloat(dialogStyle.paddingBottom)-parseFloat(dialogStyle.borderBottomWidth)-viewportChrome);
        // On short desktop windows, retain a readable preview and allow vertical scrolling.
        if(availableHeight>0)scale=Math.min(horizontalFit,Math.max(0.65,availableHeight/height));
      }
      setLayout(current=>current?.width===width&&current.height===height&&current.scale===scale?
        current:{width,height,scale});
    }

    function schedule(){
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(measure);
    }

    const observer=new ResizeObserver(schedule);
    observer.observe(viewport);
    observer.observe(poster);
    window.addEventListener('resize',schedule);
    measure();
    return ()=>{
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize',schedule);
    };
  },[]);

  const scale=expanded?1:layout?.scale??1;
  const footprint=layout?{width:Math.ceil(layout.width*scale),height:Math.ceil(layout.height*scale)}:undefined;
  return <div ref={viewportRef} className="sp-poster-scroll" role="region" aria-label="财报周历图片预览" tabIndex={0}>
    <div className="sp-poster-frame" style={footprint}>
      <div ref={sheetRef} className="sp-poster-sheet" style={{transform:`scale(${scale})`}}>{children}</div>
    </div>
  </div>;
}
