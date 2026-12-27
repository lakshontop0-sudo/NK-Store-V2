import {useState} from 'react';
import {Star,ChevronLeft,ChevronRight,Copy,Headset} from 'lucide-react';
import {useStore} from '../context/StoreContext.tsx';
import {ProductCard} from '../components/ProductCard.tsx';
import {CategorySelector} from '../components/CategorySelector.tsx';
import {SERVER_INFO} from '../data/catalog.ts';
export function HomePage(){
 const {products,navigate,notify,coupons,region}=useStore();
 const [offset,slide]=useState(0);
 const featured=products.filter(p=>p.active&&p.featured).sort((a,b)=>a.sortOrder-b.sortOrder);
 const list=featured.length?featured:products.filter(p=>p.active);
 const visible=Array.from({length:Math.min(list.length,3)},(_,i)=>list[(offset+i)%list.length]);
 const offer=coupons.find(c=>c.active&&(!c.regionRestriction||c.regionRestriction==='ALL'||c.regionRestriction===region));
 return <div className="nkWidth shopLayout">
  <CategorySelector/>
  <div className="shopMain">
   <div className="sectionTop">
    <h1><Star fill="currentColor"/>Featured packages</h1>
    {list.length>2&&<div className="sliderNav"><button aria-label="Previous package" onClick={()=>slide((offset+list.length-1)%list.length)}><ChevronLeft size={19}/></button><button aria-label="Next package" onClick={()=>slide((offset+1)%list.length)}><ChevronRight size={19}/></button></div>}
   </div>
   <div className="packGrid featured" key={offset}>{visible.map(product=><ProductCard key={product.id} product={product}/>)}</div>
   {!list.length&&<p>No packages are currently available.</p>}
   <section className="welcome">
    <div><h2>Welcome to the <em>NK SMP Store</em></h2>
     <p>Choose a category to browse ranks, kits and more. Use your in-game name and select Java or Bedrock before checkout.</p>
     <p>Java · {SERVER_INFO.address} &nbsp; / &nbsp; Bedrock · Port {SERVER_INFO.port}</p></div>
    <button onClick={()=>navigate('support')}><Headset size={18}/>Support</button>
   </section>
   {offer&&<section className="couponRow"><div><b>{offer.title}</b><p>{offer.minOrderInr?'Minimum order ₹'+offer.minOrderInr:'Apply in your cart'}</p></div><button onClick={async()=>{try{await navigator.clipboard.writeText(offer.code);notify('Coupon copied','success')}catch{notify(offer.code)}}}>{offer.code}<Copy size={14}/></button></section>}
  </div>
 </div>
}
