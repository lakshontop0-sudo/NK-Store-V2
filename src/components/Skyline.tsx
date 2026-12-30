import {memo} from 'react';
import {Copy,Gamepad2} from 'lucide-react';
import {useStore} from '../context/StoreContext.tsx';
import {SERVER_INFO} from '../data/catalog.ts';
const letters=[
 'M0 0H5V2H7V4H9V6H11V0H16V17H11V14H9V12H7V10H5V17H0Z',
 'M18 0H23V6H25V4H27V2H29V0H35V4H33V6H31V8H29V9H31V11H33V13H35V17H29V15H27V13H25V11H23V17H18Z',
 'M39 0H53V4H42V6H51V8H53V15H51V17H37V13H48V11H39V9H37V2H39Z',
 'M55 0H60V2H62V4H64V2H66V0H71V17H66V8H64V11H62V8H60V17H55Z',
 'M73 0H87V2H89V10H87V12H78V17H73ZM78 4V8H84V4Z'];
export function Wordmark(){
 return <svg viewBox="-5 -4 99 29" className="nkWord" aria-hidden="true">
 <defs>{['gold','ice'].map((id,i)=><linearGradient key={id} id={id} x2="0" y2="1"><stop stopColor={i?'#ffffff':'#fff592'}/><stop offset=".49" stopColor={i?'#fefefe':'#ffda36'}/><stop offset=".5" stopColor={i?'#d5dbed':'#ffbf20'}/><stop offset="1" stopColor={i?'#a696c7':'#ff8413'}/></linearGradient>)}</defs>
 <g transform="skewX(-5)" fillRule="evenodd">
 {[3,2,1,0].map(y=><g key={y} transform={'translate(1 '+y+')'}>{letters.map((d,i)=><path key={i} className="logoBlock" style={{animationDelay:i*90+"ms"}} d={d} stroke="#160d21" strokeWidth={y===3?3.4:y===0?1.45:2.6} paintOrder="stroke" fill={y?(i<2?'#a44608':'#564579'):i<2?'url(#gold)':'url(#ice)'}/>)}</g>)}
 </g>
 </svg>
}
function ridge(base:number,amp:number,offset:number){
 return 'M0 100'+Array.from({length:181},(_,i)=>'H'+i*2+'V'+Math.round(base-amp*(Math.sin(i*.112+offset)*.46+Math.sin(i*.35+offset)*.14+Math.cos(i*.072+offset)*.44+Math.sin(i*1.71)*.09+Math.abs(i-90)/95))).join('')+'V100Z'
}
export const Landscape=memo(function Landscape(){
 return <div className="scenery" aria-hidden="true">
 <svg viewBox="0 0 360 100" preserveAspectRatio="none" shapeRendering="crispEdges">
 <defs><path id="pine" d="M-1 0H1V3H2V5H3V7H2V8H4V10H5V12H3V13H5V15H6V17H2V21H-2V17H-6V15H-5V13H-3V12H-5V10H-4V8H-2V7H-3V5H-2V3H-1Z"/></defs>
 {Array.from({length:76},(_,i)=><rect key={i} x={(i*73.7)%360} y={((i*23.4)%53)+1} width={i%5?.42:.8} height={i%5?.58:1.15} fill="#fff2b5" opacity={.23+(i%6)*.12}/>)}
 <g className="clouds" fill="#ffa580" opacity=".32"><path d="M0 26H25V22H41V24H54V28H69V30H0ZM70 39H93V36H108V34H120V39H132V41H70ZM235 28H249V25H258V21H271V25H284V29H301V31H235ZM310 40H326V36H345V32H360V42H310Z"/></g>
 <path fill="#96516e" d={ridge(79,19,3)}/><path fill="#613969" d={ridge(82,19,5)}/>
 <path fill="#392950" d={ridge(92,24,1)}/>
 {[0,1].map(j=><g key={j} fill={j?'#121020':'#251b3a'}>
 {Array.from({length:83},(_,i)=>{const x=i*4.4;const f=Math.abs(x-180)/180;const scale=(.16+.62*f*f+.35*Math.sin(i*41+j)**2)*(1+j*.67);return <use key={i} href="#pine" transform={'translate('+x+' '+(95+8*j-17*f*f-19*scale)+') scale('+scale+')'}/>})}
 <path d={'M0 '+(74+j*6)+'L100 '+(93+j*5)+'H260L360 '+(74+j*6)+'V100H0Z'}/></g>)}
 </svg>
 {Array.from({length:22},(_,i)=><i key={i} style={{left:((i*47)%100)+'%',animationDelay:-(i*1.73%8)+'s',animationDuration:(6+i%5)+'s'}}/>)}
 </div>
});
export function Skyline(){
 const {notify,navigate}=useStore()
 const addr=SERVER_INFO.address
 async function copy(){
   try{await navigator.clipboard.writeText(addr);notify('IP copied · Bedrock port '+SERVER_INFO.port,'success')}
   catch{notify(addr+' · Bedrock port '+SERVER_INFO.port)}
 }
 return <section className="sky">
 <Landscape/>
 <div className="skyInner">
  <button className="skyLink" onClick={copy}><span><Copy size={20}/></span><div><b>{addr}</b><small>Bedrock · {SERVER_INFO.port}</small></div></button>
  <button className="nkLogo" onClick={()=>navigate('store')} aria-label="NKSMP store home"><Wordmark/><span>Season 5 Store</span></button>
  <a className="skyLink discord" href="https://discord.gg/nksmp" target="_blank" rel="noreferrer"><span><Gamepad2 size={24}/></span><div><b>Discord Server</b><small>Join the community</small></div></a>
 </div></section>
}
