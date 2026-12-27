import {useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ChevronLeft,ChevronRight,Eye,ImageIcon,Maximize2,X} from 'lucide-react';
import type {Product} from '../types/store.ts';

export const kitPreviews=[
 {key:'parrot',name:'Parrot kit',file:'parrot.png',tone:'#45e5aa'},
 {key:'cryptic',name:'Cryptic kit',file:'cryptic.webp',tone:'#bc91ff'},
 {key:'coconut',name:'Coconut kit',file:'coconut.webp',tone:'#62dfff'},
 {key:'crab',name:'Crab kit',file:'crab.webp',tone:'#ff776d'},
 {key:'exotic',name:'Exotic kit',file:'exotic.webp',tone:'#ffd14b'},
 {key:'exotic+',name:'Exotic+ kit',file:'exotic-plus.webp',tone:'#b7b8d0'},
] as const;
type KitPreview=typeof kitPreviews[number];
export function previewFor(product:Pick<Product,'category'|'name'|'id'>){
 if(product.category!=='ranks'&&product.category!=='kits')return undefined;
 const name=product.name.trim().toLowerCase().split(/\s+/)[0];
 return kitPreviews.find(p=>(product.id===('kit-'+p.key)||product.id===('rank-'+p.key)||name===p.key));
}
const src=(p:KitPreview)=>'/kit-previews/'+p.file;

export function KitSnapshot({preview}:{preview:KitPreview}){
 return <span className="kitSnapshot">
  <img src={src(preview)} alt={preview.name+' inventory screenshot'} loading="lazy" decoding="async"/>
  <span className="kitZoom"><Maximize2 size={16}/></span>
 </span>;
}

export function KitPreviewButton({preview,thumbnail=false}:{preview:KitPreview;thumbnail?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const heading=useId();
 const [index,setIndex]=useState(kitPreviews.indexOf(preview));
 const active=kitPreviews[index];
 const move=(step:number)=>setIndex(i=>(i+step+kitPreviews.length)%kitPreviews.length);
 const open=()=>{setIndex(kitPreviews.indexOf(preview));dialog.current?.showModal()};
 const close=()=>dialog.current?.close();
 return <>
  <button ref={trigger} type="button" className={thumbnail?'kitThumb nkMotion':'kitPreviewBtn nkMotion'} onClick={open} aria-label={'Preview '+preview.name} aria-haspopup="dialog">
   {thumbnail?<KitSnapshot preview={preview}/>:<><Eye size={17}/> View kit preview <Maximize2 size={14}/></>}
  </button>
  {createPortal(<dialog ref={dialog} className="kitDialog" aria-labelledby={heading} onClose={()=>trigger.current?.focus()} onClick={e=>{if(e.target===e.currentTarget)close()}} onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(-1)}else if(e.key==='ArrowRight'){e.preventDefault();move(1)}}}>
   <div className="kitDialogInner">
    <header><div><p><ImageIcon size={14}/> IN-GAME INVENTORY</p><h2 id={heading}>{active.name}</h2></div><button type="button" className="kitIconBtn nkMotion" aria-label="Close preview" onClick={close}><X size={22}/></button></header>
    <div className="kitLarge" key={active.key} style={{'--preview-tone':active.tone} as React.CSSProperties}><img src={src(active)} alt={active.name+' original Minecraft inventory screenshot'}/></div>
    <div className="kitDialogNav"><button type="button" className="kitIconBtn nkMotion" aria-label="Previous kit preview" onClick={()=>move(-1)}><ChevronLeft size={20}/></button><span>{index+1} / {kitPreviews.length}</span><button type="button" className="kitIconBtn nkMotion" aria-label="Next kit preview" onClick={()=>move(1)}><ChevronRight size={20}/></button></div>
    <div className="kitThumbStrip">{kitPreviews.map((p,i)=><button type="button" key={p.key} title={p.name} aria-label={'Show '+p.name} aria-pressed={i===index} onClick={()=>setIndex(i)}><img src={src(p)} alt=""/></button>)}</div>
   </div>
  </dialog>,document.body)}
 </>;
}

export function ExtraKitPreviews(){
 return <section className="kitExtras" aria-labelledby="extraKitPreviewTitle">
  <div className="sectionTop"><h2 id="extraKitPreviewTitle"><ImageIcon size={22}/> More kit previews</h2></div>
  <div className="kitExtraGrid">{kitPreviews.slice(4).map(p=><article className="kitExtraCard" key={p.key} style={{'--tone':p.tone} as React.CSSProperties}><KitPreviewButton preview={p} thumbnail/><h3>{p.name}</h3></article>)}</div>
 </section>;
}
