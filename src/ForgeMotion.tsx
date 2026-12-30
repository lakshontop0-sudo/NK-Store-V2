import {WeaponLoop} from './WeaponLoop'
import {useEffect,useRef,useState} from 'react'
import {Pause,Play} from 'lucide-react'
import {Wordmark,Landscape} from './components/Skyline'
import {useStore} from './context/StoreContext'
import {formatMoney,convertInrToRegional} from './types/store'
import prices from './data/prices.json'

export function Cost({id}:{id:string}){
 const {region,pkrRate}=useStore()
 const amount=prices[id as keyof typeof prices]
 return <span className="sCost">{formatMoney(convertInrToRegional(amount,region,pkrRate),region)}{region==='PK'&&<small>₹{amount}</small>}</span>
}

export function PreviewLoop({id}:{id:string}){
 const ref=useRef<HTMLVideoElement>(null)
 useEffect(()=>{
  const v=ref.current!
  let visible=false
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  function sync(){
   if(visible&&!document.hidden&&(!reduced.matches||document.documentElement.classList.contains('play5'))&&!document.documentElement.classList.contains('paused5')&&!document.querySelector('dialog[open]')){
    if(!v.src)v.src='/forge/'+id+'.mp4'
    v.play().catch(()=>{})
   }else v.pause()
  }
  const watcher=new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>.45;sync()},{threshold:[0,.46]})
  watcher.observe(v)
  const flags=new MutationObserver(sync)
  flags.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  document.querySelectorAll('dialog').forEach(d=>flags.observe(d,{attributes:true,attributeFilter:['open']}))
  document.addEventListener('visibilitychange',sync)
  reduced.addEventListener('change',sync)
  return ()=>{watcher.disconnect();flags.disconnect();document.removeEventListener('visibilitychange',sync);reduced.removeEventListener('change',sync);v.pause()}
 },[id])
 return <video aria-hidden="true" ref={ref} muted playsInline loop poster={'/forge/'+id+'.webp'}/>
}
export function MotionToggle(){
 const root=document.documentElement
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const stopped=()=>root.classList.contains('paused5')||(reduced.matches&&!root.classList.contains('play5'))
 const [paused,set]=useState(stopped)
 useEffect(()=>{
   const update=()=>set(stopped())
   reduced.addEventListener('change',update)
   return ()=>reduced.removeEventListener('change',update)
 },[reduced])
 function toggle(){
   root.classList.toggle('paused5',!paused)
   root.classList.toggle('play5',paused)
   try{localStorage.setItem('nkMotion',paused?'on':'off')}catch{}
   set(stopped())
 }
 const label=paused?'Play animations':'Pause animations'
 return <button className="motion5" aria-label={label} title={label} onClick={toggle}>{paused?<><Play size={16}/> Play animation</>:<><Pause size={16}/><span>Pause</span></>}</button>
}
export function SkyEffects(){
 return <><div className="sun5"/><Landscape/>
 <div aria-hidden="true" className="showers">{[0,1,2,3,4].map(i=><i key={i} style={{left:20+i*21+'%',top:(i*31)%40+'%',animationDelay:-1.9*i+'s'}}/>)}</div></>
}
export function Seal({id,onClick}:{id:string,onClick:()=>void}){
 return <button aria-label={'Preview '+(id==='storm'?'Stormbreaker':'Dragon Fang')} onClick={onClick} className={'seal5 '+id}>
 <span className="halo5"/><span className="runes5">{Array.from({length:16},(_,i)=><i key={i} style={{transform:'rotate('+i*22.5+'deg) translateY(-48%)'}}/>)}</span>
 
 <WeaponLoop id={id}/>
 {Array.from({length:10},(_,i)=><b key={i} style={{left:15+(i*27)%74+'%',animationDelay:-(i*.47)+'s'}}/>)}
 </button>
}
export function Mark(){
 return <h1 className="mark5" aria-label="NKSMP Season 5"><Wordmark/><span>Season 5</span></h1>
}
