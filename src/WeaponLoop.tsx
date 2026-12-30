import {useEffect,useRef,useState} from 'react'

// Each atlas holds 24 camera poses of the original pack model in six columns.
// Only visible objects receive frame updates. A frame remains visible on pause.
export function WeaponLoop({id}:{id:string}){
 const ref=useRef<HTMLCanvasElement>(null)
 const [ready,setReady]=useState(false)
 const size=id==='storm'||id==='dragon'?512:288
 useEffect(()=>{
  const canvas=ref.current!,ctx=canvas.getContext('2d')
  if(!ctx)return
  const root=document.documentElement, reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const atlas=new Image()
  let onScreen=false,alive=true,task=0,last=0,loaded=false
  let step=id==='storm'?12:36
  function paint(){
   const index=step<24?step:47-step
   ctx!.clearRect(0,0,size,size)
   const lift=Math.sin((step/48)*2*Math.PI)
   ctx!.drawImage(atlas,(index%6)*size,Math.floor(index/6)*size,size,size,size*.05,size*(.045+.085*lift),size*.90,size*.90)
   canvas.dataset.frame=String(index)
  }
  function tick(now:number){
   if(now-last>=40){
    step=(step+1)%48
    last=now
    paint()
   }
   task=requestAnimationFrame(tick)
  }
  function sync(){
   cancelAnimationFrame(task)
   if(!onScreen||document.hidden)return
   if(!atlas.src){atlas.src='/turn/'+id+'.webp';return}
   if(!loaded)return
   const reduced=reduce.matches&&!root.classList.contains('play5')
   const behind=!!document.querySelector('dialog[open]')&&!canvas.closest('dialog')
   if(!reduced&&!behind&&!root.classList.contains('paused5'))task=requestAnimationFrame(tick)
  }
  atlas.onload=()=>{if(alive){loaded=true;paint();setReady(true);sync()}}
  const view=new IntersectionObserver(([e])=>{onScreen=e.isIntersecting;sync()})
  view.observe(canvas)
  const flags=new MutationObserver(sync)
  flags.observe(root,{attributes:true,attributeFilter:['class']})
  document.querySelectorAll('dialog').forEach(d=>flags.observe(d,{attributes:true,attributeFilter:['open']}))
  document.addEventListener('visibilitychange',sync)
  reduce.addEventListener('change',sync)
  return ()=>{alive=false;cancelAnimationFrame(task);flags.disconnect();view.disconnect();document.removeEventListener('visibilitychange',sync);reduce.removeEventListener('change',sync)}
 },[id,size])
 return <><canvas width={size} height={size} ref={ref} aria-hidden="true" className="model5"/>{!ready&&<img style={{position:'absolute'}} src={'/forge/'+id+'.png'} alt=""/>}</>
}
