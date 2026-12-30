import {WeaponLoop} from './WeaponLoop'
import {Cost,Mark,MotionToggle,PreviewLoop,Seal,SkyEffects} from './ForgeMotion'
import {Skyline} from './components/Skyline'
import {SERVER_INFO} from './data/catalog'
import {useState,useRef,useEffect} from 'react'
import {Menu,ShoppingCart,Copy,Play,ArrowRight,Heart,Swords,Store,Globe,X,Crown,Shield,MessagesSquare,Axe,Sword,Pickaxe,ChevronRight,User,Search,Headset,ReceiptText} from 'lucide-react'
import {useStore,preview} from './context/StoreContext'
import {PlayerSessionBar} from './components/PlayerSessionBar'
import powers from './data/hearts.json'
import arms from './data/forge.json'
const pages=['home','store','powers','weapons','punishments','patrons'] as const
const discord='https://discord.gg/nksmp'
export function Header(){
 const {view,navigate,user,region,setRegion,setCartOpen,cartCount,openAuthModal,setSearchQuery}=useStore()
 const [menu,toggle]=useState(false)
 const [search,setSearch]=useState(false)
 const [term,setTerm]=useState('')
 const shop=['store','ranks','kits','keys','shards','coins','money','offers','product','checkout'].includes(view)
 const go=(next:typeof view)=>{navigate(next);toggle(false);setSearch(false);setSearchQuery('')}
 return <><header className="sTop"><div className="shell">
 <button className="sBrand" onClick={()=>go('home')}><svg width="40" height="42" viewBox="0 0 40 42"><path fill="#ffc533" d="M2 37V4h10l15 17V4h10v33H27L12 20v17z"/><path fill="#df8722" d="M2 37h10V20L2 11zm25 0h10L27 26z"/></svg>NK<span>SMP</span></button>
 <nav className={menu?'show':''}>{pages.map(p=><button key={p} aria-current={view===p||shop&&p==='store'?'page':undefined} onClick={()=>go(p)}>{p}</button>)}</nav>
 <button className="sIcon" aria-label="Switch currency" onClick={()=>setRegion(region==='IN'?'PK':'IN')}><Globe size={16}/>{region==='IN'?'INR':'PKR'}</button>
 {!preview&&<button className="sIcon" aria-label={user?"My account":"Sign in"} title={user?"My account":"Sign in"} onClick={()=>user?go('account'):openAuthModal()}><User size={18}/></button>}
 <button className="sIcon basket5" aria-label="Cart" onClick={()=>{toggle(false);setCartOpen(true)}}><ShoppingCart size={18}/>{cartCount}</button>
 <button className="sMenu" aria-label="Menu" aria-expanded={menu} onClick={()=>toggle(!menu)}>{menu?<X/>:<Menu/>}</button>
 </div></header>{view==="store"&&<div className="storeSky"><Skyline/><MotionToggle/></div>}
 {shop&&<div className="shell sShop"><PlayerSessionBar/>
 <div className="sServiceActions">
 <button className="sIcon" aria-label="Search store" aria-expanded={search} onClick={()=>setSearch(v=>!v)}><Search size={17}/><span>Search</span></button>
 {!preview&&<><button className="sIcon" onClick={()=>go('orders')}><ReceiptText size={17}/><span>My orders</span></button><button className="sIcon" onClick={()=>go('support')}><Headset size={17}/><span>Support</span></button></>}
 {preview&&<small>Preview · Checkout offline</small>}
 </div></div>}
 {shop&&search&&<form className="shell nkSearch" onSubmit={e=>{e.preventDefault();if(term.trim()){setSearchQuery(term.trim());navigate('ranks');setSearch(false)}}}><input type="search" aria-label="Search all packages" placeholder="Find a rank, kit or currency…" autoFocus required value={term} onChange={e=>setTerm(e.target.value)}/><button type="submit" className="primaryNk">Search</button></form>}</>
}
function Community({patrons}:{patrons:boolean}){
 const [rows,set]=useState<any[]>([]),[query,q]=useState(''),[status,s]=useState('All'),[msg,report]=useState('Loading…')
 useEffect(()=>{fetch('/community.json').then(r=>r.json()).then(d=>{set(patrons?d.patrons:d.punishments);report('No records published yet.')}).catch(()=>report('Records are unavailable.'))},[])
 const matches=rows.filter(r=>(status==='All'||status===r.status)&&[r.player,r.reason,r.id,r.type].join(' ').toLowerCase().includes(query.toLowerCase()))
 return <section className="shell sArea"><div className="sLabel">NKSMP / SEASON 5</div>
 <h2>{patrons?<Crown/>:<Shield/>}{patrons?'Patrons':'Punishments'}</h2>
 {patrons?<><p>Our top Season 5 supporters, ranked by contribution.</p><div className="podium">{[1,0,2].map(i=><article key={i}><Crown/>#{i+1}<b>{rows[i]?.player||'Open spot'}</b>{rows[i]?.amount}</article>)}</div>{rows.slice(3).map((r,i)=><p key={i}>#{i+4}　{r.player}　{r.amount}</p>)}</>:<>
 <div className="sRow"><input placeholder="Player, case ID or reason" value={query} onChange={e=>q(e.target.value)}/><select aria-label="Case status" value={status} onChange={e=>s(e.target.value)}>{['All','Active','Expired','Revoked'].map(a=><option key={a}>{a}</option>)}</select></div>
 {matches.map(r=><article key={r.id} className="case5"><strong>#{r.id} · {r.player} · {r.type}</strong><p>{r.reason} · {r.date} · {r.status}</p>{/^https:\/\//.test(r.proof)&&<a href={r.proof} target="_blank" rel="noreferrer">View evidence</a>}</article>)}
 {!matches.length&&<p>{rows.length?'No matching cases.':msg}</p>}</>}
 <a className="sBtn" href={discord}><MessagesSquare size={18}/>{patrons?'Join Discord':'Appeal on Discord'}</a></section>
}
const gear=[...arms].sort((a,b)=>Number(!!a.bonus)-Number(!!b.bonus))
type Item=typeof arms[number]|typeof powers[number]
function Art({id}:{id:string}){
 const Icon=({thorn:Pickaxe,gale:Sword,prism:Axe} as any)[id]
 return <div className="sArt">{Icon?<Icon size={82}/>:<WeaponLoop id={id}/>}</div>
}
function Details({item}:{item:Item}){
 const [n,level]=useState(1)
 return <>{'cd' in item?<><video src={'/forge/'+item.id+'.mp4'} poster={'/forge/'+item.id+'.webp'} autoPlay playsInline muted loop controls/>
 <h3>{item.name} Heart</h3><p>{item.effect} · {item.cd}s cooldown</p>
 <h4>{n===1?'Craft level 1':'Upgrade '+(n-1)+' → '+n}</h4>
 <div className="sLevels">{[1,2,3,4,5].map(i=><button key={i} aria-pressed={n===i} onClick={()=>level(i)}>Lv {i}</button>)}</div>
 <strong>{item.count*n} shards · {2*n} × {item.material} · {n} × diamond block</strong>
 <p>{item.hunt} for shards. Use plain materials.</p>
 <p>{item.damage?(item.damage*(1+(n-1)*.1)).toFixed(1)+' damage'+(item.id==='domain'?' per wave':''):(5+n)+' HP restored'} at level {n}.</p>
 <p>Open <code>/power</code> to craft. Use <code>/power upgrade</code> for the next level and <code>/power cast</code> to activate.</p></>:<>
 <div className="relic5"><Art id={item.id}/></div><h3>{item.name}</h3>
 {item.bonus&&<p>{item.bonus}</p>}
 {item.skill&&<><p>{item.skill} · {item.cooldown}s　 {item.secondary} · {item['secondary-cooldown']}s　 {item.ultimate} · {item['ultimate-cooldown']}s</p></>}
 <h4>Crafting table · 1 item per slot</h4><div className="sRecipe">{item.grid.map((a,i)=><span key={i}>{a.toLowerCase().replaceAll('_',' ')}</span>)}</div>
 <p>Check <code>/weapons</code> in game. Craft the pattern to start the public ritual. Track it with <code>/ritual</code>.</p></>}
 <div className="buy5"><span>{"cd" in item?"Level 1 price":"Season 5"} · Pre-launch</span><Cost id={item.id}/></div></>
}
export function Season(){
 const {view,navigate,notify}=useStore(), home=view==='home'
 const [selected,pick]=useState<Item|'trailer'|null>(null)
 const dialog=useRef<HTMLDialogElement>(null)
 function open(a:Item|'trailer'){pick(a);dialog.current?.showModal();dialog.current?.scrollTo(0,0)}
 if(view==='patrons'||view==='punishments')return <Community patrons={view==='patrons'}/>
 return <div className="season">
 {home&&<section className="sHero"><SkyEffects/><MotionToggle/><Seal id="storm" onClick={()=>open(arms[1])}/><Seal id="dragon" onClick={()=>open(arms[0])}/><div className="shell"><div className="sLabel"><i/> COMING SOON</div>
 <Mark/>
 <p>11 Heart Powers · 12 legendary weapons</p>
 <div className="sRow"><button className="sBtn" onClick={()=>navigate('store')}><Store size={19}/>Visit Store</button><button className="sBtn ghost5" onClick={()=>open('trailer')}><Play size={16} fill="currentColor"/>Watch Trailer</button></div>
 <div className="sLinks"><button onClick={async()=>{try{await navigator.clipboard.writeText('nksmp.xyz');notify('IP copied · Bedrock '+SERVER_INFO.port,'success')}catch{notify('Server IP · nksmp.xyz')}}}>nksmp.xyz · {SERVER_INFO.port} <Copy size={14}/></button><a href={discord}><MessagesSquare size={17}/>Join Discord</a></div>
 </div></section>}
 <div className="shell">{(['powers','weapons'] as const).filter(k=>home||view===k).map(k=>{
 const heart=k==='powers',list:Item[]=heart?powers:gear
 return <section className="sArea" key={k}>
 <div className="sHead"><h2>{heart?<Heart fill="currentColor"/>:<Swords/>}{heart?'Heart Powers':'NKWeapons'}</h2>{home?<button onClick={()=>navigate(k)}>View all <ArrowRight size={17}/></button>:<div className="sLabel">SEASON 5 <MotionToggle/></div>}</div>
 {!home&&<p>{heart?'Select a power to watch its animation and compare all five levels.':'12 weapons, a mining tool and 4 armor pieces. Select an item for its recipe.'} Preview prices only; these items are not available to purchase yet.</p>}
 <div className="sGrid">{list.slice(0,home?4:list.length).map((a,i)=><button key={a.id} style={{animationDelay:Math.min(i,7)*55+'ms','--magic':('cd' in a?a.color:({dragon:'#b574ff',storm:'#58c7ff',ember:'#ff612e',void:'#9251fc',soul:'#f64868',tide:'#50adff',sonic:'#56dcc6',thorn:'#73d85f',gale:'#56dcfc',frost:'#71eaff',prism:'#ff84ea'} as Record<string,string>)[a.id]||'#ffbb57')} as React.CSSProperties} className="sCard"  onClick={()=>open(a)}>
 {'cd' in a?<><div className="sPic"><PreviewLoop id={a.id}/><span><Play size={14} fill="white"/></span></div><div className="sInfo"><img src={'/forge/hs_core_'+a.id+'.png'} alt=""/><div><b>{a.name} Heart</b><small>{a.effect.split(' •')[0]}</small></div><Cost id={a.id}/></div></>:<><Art id={a.id}/><div className="sInfo"><div><b>{a.name}</b><small>{a.skill||a.bonus}</small></div><Cost id={a.id}/></div></>}
 </button>)}</div></section>})}</div>
 <dialog className="sDialog" ref={dialog} aria-label="Season 5 preview" onClose={()=>pick(null)} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}><div><button aria-label="Close preview" className="sClose" onClick={()=>dialog.current?.close()}><X/></button>
 {selected==='trailer'?<video controls playsInline autoPlay src="/forge/trailer.mp4"/>:selected&&<Details item={selected}/>}</div></dialog>
 </div>
}
