import {Info,ShoppingCart} from 'lucide-react';
import {useStore} from '../context/StoreContext.tsx';
import {convertInrToRegional, formatMoney, getEffectiveInr, type Product} from '../types/store.ts';
import {Emblem,artFor} from './Pixel.tsx';
import {KitPreviewButton,previewFor} from './KitPreview.tsx';
export function ProductCard({product:p}:{product:Product}){
 const {navigate,addToCart,region,pkrRate}=useStore();
 const price=(n:number)=>formatMoney(convertInrToRegional(n,region,pkrRate),region);
 const show=()=>navigate('product',{productId:p.id});
 const rank=p.category==='ranks';
 const preview=previewFor(p);
 return <article className={'pack'+(preview?' hasKitPreview':'')} style={artFor(p).style}>
  {p.category==='kits'&&preview?<div className="kitCardArt"><KitPreviewButton preview={preview} thumbnail/></div>:<button className="art" onClick={show} aria-label={'View '+p.name}>
    <Emblem product={p}/>
    {!!p.discountPercent&&<b>−{p.discountPercent}%</b>}
  </button>}
  <div className="packBody">
   <button className="packTitle" onClick={show}>{p.name}{rank?' Rank':''}</button>
   <p>{rank?'+'+(p.coinsReward||0).toLocaleString('en-US')+' Coins · '+p.durationLabel:p.subcategory||p.category}</p>
   <strong>{price(getEffectiveInr(p.priceInr,p.discountPercent))}{!!p.discountPercent&&<s>{price(p.priceInr)}</s>}</strong>
   {preview&&<KitPreviewButton preview={preview}/>}
   <div className="packBtns"><button className="primaryNk" onClick={()=>addToCart(p,1)} disabled={!p.active}><ShoppingCart size={16}/> Add to cart</button><button onClick={show} aria-label={'Details for '+p.name}><Info size={18}/></button></div>
  </div>
 </article>
}
