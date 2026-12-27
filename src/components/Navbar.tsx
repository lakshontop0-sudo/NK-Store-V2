import {useState} from 'react';
import {Search,ShoppingCart,Globe,Headset,UserRound,ReceiptText,X,House} from 'lucide-react';
import {useStore} from '../context/StoreContext.tsx';
import {Skyline} from './Skyline.tsx';
import {Pixel} from './Pixel.tsx';
import {PlayerSessionBar} from './PlayerSessionBar.tsx';
import {formatMoney} from '../types/store.ts';
export function Navbar(){
 const {view,navigate,user,region,setRegion,setCartOpen,cartCount,finalRegional,openAuthModal,setSearchQuery}=useStore();
 const [search,setSearch]=useState(false);
 const [term,setTerm]=useState('');
 const go=(v:typeof view)=>{setSearch(false);setSearchQuery('');navigate(v)};
 return <>
 <header className="nkTop"><div className="nkWidth topInside">
  <button className="nkBrand" onClick={()=>go('home')}><Pixel name="crown"/><b>NK<span>STORE</span></b></button>
  <nav>
   <button className={view==='home'?'here':''} onClick={()=>go('home')}><House size={16}/>Home</button>
   <button onClick={()=>go('orders')}><ReceiptText size={16}/>My orders</button>
   <button onClick={()=>go('support')}><Headset size={16}/>Support</button>
  </nav>
  <div className="actions">
   <button aria-label="Search store" aria-expanded={search} onClick={()=>setSearch(!search)}>{search?<X size={19}/>:<Search size={19}/>}</button>
   <button aria-label="Switch INR and PKR" onClick={()=>setRegion(region==='IN'?'PK':'IN')}><Globe size={16}/>{region==='IN'?'INR':'PKR'}</button>
   <button onClick={()=>user?go('account'):openAuthModal()} aria-label={user?'My account':'Sign in'}><UserRound size={17}/><span>{user?'Account':'Sign in'}</span></button>
  </div>
 </div></header>
 {search&&<form className="nkWidth nkSearch" onSubmit={e=>{e.preventDefault();if(term.trim()){setSearchQuery(term.trim());navigate('ranks');setSearch(false)}}}><input type="search" aria-label="Search all packages" placeholder="Find a rank, kit or currency…" autoFocus required value={term} onChange={e=>setTerm(e.target.value)}/><button className="primaryNk">Search</button></form>}
 <Skyline/>
 <div className="nkWidth playerStrip">
   <PlayerSessionBar/>
   <button className="basket" onClick={()=>setCartOpen(true)}><ShoppingCart size={19}/><span>Your cart</span><b>{cartCount}</b><strong>{formatMoney(finalRegional,region)}</strong></button>
 </div>
 </>
}
