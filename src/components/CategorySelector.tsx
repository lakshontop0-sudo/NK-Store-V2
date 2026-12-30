import {useState} from 'react';
import {ChevronDown,LayoutGrid} from 'lucide-react';
import {Pixel} from './Pixel.tsx';
import {useStore} from '../context/StoreContext.tsx';
export const groups=[
 ['store','Featured','home'],['powers','Heart Powers','shards'],['weapons','NKWeapons','kits'],['ranks','Ranks','crown'],['kits','Kits','kits'],['keys','Keys','keys'],['shards','Shards','shards'],['coins','Coins','coins'],['money','Money','money'],['offers','Offers','offers']
] as const
export function CategorySelector(){
 const {view,navigate,setSearchQuery}=useStore();
 const [open,setOpen]=useState(false);
 return <aside className={'categoryBox'+(open?' expanded':'')}>
 <h2><LayoutGrid size={18}/>Categories</h2>
 <button className="choose" aria-expanded={open} onClick={()=>setOpen(!open)}><LayoutGrid size={18}/>Select a category<ChevronDown size={19}/></button>
 <nav aria-label="Store categories">{groups.map(([id,label,icon])=><button key={id} aria-current={view===id?'page':undefined} onClick={()=>{setOpen(false);setSearchQuery('');navigate(id)}}><Pixel name={icon}/>{label}</button>)}</nav>
 </aside>
}
