// Layout uses the rendered FullCalendar segment (including clipping at midnight).
// Only descendants change. Never resize the observed border box or its handles.
const canvas = document.createElement('canvas').getContext('2d')!
const minimum = 9

export function fitEvent(el:HTMLDivElement|null,zoom:number) {
  if(!el) return
  const strong=el.querySelector('strong')!
  const text=strong.querySelector('b')!
  const baseline=text.querySelector('i')!
  const scale=1.1**zoom
  const observer=new ResizeObserver(([entry])=>{
    const {inlineSize:w,blockSize:h}=entry.borderBoxSize[0]
    const family=getComputedStyle(strong).fontFamily
    const title=text.textContent!
    const measure=(size:number)=>{
      canvas.font='600 '+size+'px '+family
      return canvas.measureText(title)
    }
    // Reserve whitespace around ink (not just around a nominal line box).
    // Font hinting is discrete, so remeasure after reducing a constrained size.
    const pad=Math.min(4,Math.max(2,h*.1))
    let size=Math.max(minimum,Math.min(14*scale,h/1.3,(w-12)/3))
    let ink=measure(size)
    while(size>minimum && ink.actualBoundingBoxAscent+ink.actualBoundingBoxDescent>h-2*pad){
      size=Math.max(minimum,size-.5)
      ink=measure(size)
    }
    const {actualBoundingBoxAscent:above,actualBoundingBoxDescent:below}=ink
    const bar=h<minimum*1.3 || above+below>h-3 || w<12+Math.min(ink.width,minimum*2)
    const clock=Math.min(12*scale,size*12/14)
    canvas.font='400 '+clock+'px '+family
    const clockWidth=canvas.measureText(el.querySelector('time')!.textContent!).width
    const compact=h<size*2.3 || w<400
    const available=w-ink.width-(compact?24:42)
    const repeat=el.querySelector('.repeat-icon')&&!bar&&h>=size+3&&available>=size+8
    el.classList.toggle('show-repeat',Boolean(repeat))
    const spare=available-(repeat?size+8:0)
    const time=!bar && clock>=9 && h>=clock*1.4+4 && spare>=clockWidth+10
    const icons=time && h>=Math.max(20,size+4) && spare>=clockWidth+size+24
    el.dataset.detail=bar?'bar':icons?'full':time?'time':'title'
    el.classList.toggle('compact',compact)
    el.style.fontSize=size+'px'
    el.style.setProperty('--clock',clock+'px')
    if(bar)return
    // The inline marker tracks Chromium's actual baseline, including CJK fallback.
    // Center the measured glyphs in the same box as the Notes icon. Keep the
    // enclosing strong at full height for horizontal ellipsis and vertical clipping.
    text.style.top='0px'
    const origin=baseline.getBoundingClientRect().top-strong.getBoundingClientRect().top
    text.style.top=((h+above-below)/2-origin)+'px'
  })
  observer.observe(el,{box:'border-box'})
  return ()=>observer.disconnect()
}
