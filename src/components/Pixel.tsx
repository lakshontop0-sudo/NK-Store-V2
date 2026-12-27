import {useState,type CSSProperties} from 'react';
import type {Product} from '../types/store.ts';

const shapes:Record<string,string[]> = {
 crown:[
 '.......ww.......','......wyyw......','......ywwy......','ww....oyyo....ww','yww...oyyo...wwy','oyyw.oywwyo.wyyo','oyyywyywwyywyyyo','.oyyyyyyyyyyyyo.','.oyyooyyyyooyyo.','.oyooywrrwyooyo.','.ooyyyrrrryyyoo.','.oooooyrryooooo.','..wwwwyyyyyyyy..','..yyyyyyyyyooo..','..ooobbbbbbbbb..'],
 parrot:[
 '....rrrrrr......','...rrRWWRrr.....','..rrRRRRRRrr....','..rRRRWWWWrrr...','..rRRRWkWWryyy..','..rrRRWWWWooooo.','..rrrRRRRrk..oo.','..gggrrrRrk.....','.gGGGGgrrr......','.gGGgggyyr......','gGggyyyaar......','ggyyyaaaao......','yaaaaaddo.......','aaaddo.oo.......','add.ooo.ooo.....','dd..............'],
 cryptic:[
 '.....pppppp.....','...pppPPPPppp...','..ppPPwwPPPPpp..','.ppPPppppppPPpp.','.pPppddddddppPp.','pppdkkkkkkkkdppp','ppdkkkaaaakkkdpp','pdkWWakkkkaWWkdp','pdkkWWakkkWWkkdp','pdkkkaakkkakkkdp','ppdkppddddppkdpp','.ppppPPppPPpppp.','..pppPPPPPPppp..','...ddppPPppdd...','....ddppppdd....','......dddd......'],
 coconut:[
 '..ggggg..gggg...','.gGGGGgggGGGgg..','gGgggGGgGGgggGg.','gg...ggggg...gg.','...ggggoogggg...','..gGgobboogGGg..','.gGg.obobb.gGGg.','.gg..bbbo...ggg.','.g.....oo.....g.','......oyb.......','......ob........','.....oyb........','.....ob.........','....oyb.........','..yyyyyyy.......','aoooooyyyooaaaa.'],
 crab:[
 '.r..r......r..r.','rR..Rr....rR..Rr','rRrrRr....rRrrRr','rRRRRr....rRRRRr','.rrrr..WW..rrrr.','...r.WkWWkW.r...','...rrWWrrWWrr...','..rRRRRRRRRRRr..','.rRRoRRRRRRoRRr.','r.rrRRrrrrRRrr.r','.r.rrrrrrrrrr.r.','r.r..oooooo..r.r','..r..........r..'],
 kits:[
 '....yyyyyyyy....','..yywwwwwwwwyy..','.ywwyyyyyyyyyyo.','.oyyooooooooyyo.','.obbbbbbbbbbbbo.','.bbbbWWWWWWbbbb.','.ooooWaaaaWoooo.','.yyyoWaWWaWoyyo.','.oyyoWaaaaWoyyo.','.oyyobWWWWboyyo.','.oyyoooooooooyo.','.obbbbbbbbbbbbo.','.oooooooooooooo.'],
 keys:[
 '..........yyyy..','.........ywwyyYo','........ywy..oyo','........yw...oyo','........yy...oyo','.......ywyyooyo.','......ywyoyyoo..','.....ywyo.......','....ywyo........','...ywyooo.......','..ywyooyo.......','.ywyo..o........','yyoyyo..........','oo.oo...........'],
 coins:[
 '.....oooooo.....','...ooyyyyyyoo...','..oyywwwwyyyyO..','.oywwyyyyyyyoob.','.oywyyoooooyoob.','oywyyoowwoyyyoob','oywyyoowwoyyyoob','oywyyoowwoyyyoob','oyyyyoowwoyyyoob','oyyyyoowwoyyyoob','.oyyyyooooyyoob.','.oyyyyyyyyyyoob.','..ooyyyyyyyoob..','...ooyyyyyobb...','.....bbbbbb.....'],
 shards:[
 '.......WW.......','......WaaW......','.....WaAAaW.....','....WaAAAAaW....','...WaAaaaaAaW...','..WaAaaaaddaAW..','.WaAaaaaddddaAW.','WaAaaaaddddddaAW','.aAAaaddddddAad.','..aAAadddddAad..','...aAAadddAad...','....aAAadAad....','.....aAAaad.....','......aAad......','.......ad.......'],
 money:[
 '.....gggggg.....','...ggGGGGGGgg...','..gGWWWWWWGGGg..','.gGWGggggggGGgg.','.gWGgGGGGGGgGgg.','.gWGgGGGGGGgGgg.','.gWGgGGGGGGgGgg.','.gWGgGGGGGGgGgg.','.gWGgGGGGGGgGgg.','.gWGgGGGGGGgGgg.','.ggGgGGGGGGgGgg.','..ggGggggggGgg..','...ggGGGGGGgg...','.....gggggg.....'],
 home:['.......yy.......','......ywwy......','.....ywwwwy.....','....ywwwwwwy....','...ywwwwwwwwy...','..yyyyyyyyyyyy..','.yoyyyyyyyyyyoy.','..oyyyyyyyyyyo..','..oyyooooooyyo..','..oyyobbbboyyo..','..oyyobbbboyyo..','..oyyobbbboyyo..','..oooo....oooo..'],
 offers:['......RRRR......','....RRr..rRR....','....RRr..rRR....','..rrrRRyyRRrrr..','.RRRRRRyyRRRRRR.','.rrrrrroorrrrrr.','..rRRRRyyRRRRr..','..rRRRRyyRRRRr..','..rRRRRyyRRRRr..','..rRRRRyyRRRRr..','..rrrrroorrrr..'],
};
const palette:Record<string,string>={w:'#fff6b6',W:'#effeff',y:'#ffd33f',Y:'#ffbe22',o:'#e6881b',O:'#c26513',b:'#984010',r:'#e33145',R:'#ff6756',a:'#52e4ff',A:'#9cf8ff',d:'#3157ad',k:'#130e28',g:'#119b64',G:'#6afa79',p:'#7646db',P:'#bc8dff'};
export function Pixel({name}:{name:string}){
 const rows=shapes[name]||shapes.crown;
 const paths:Record<string,string>={};
 rows.forEach((row,y)=>[...row].forEach((c,x)=>{if(palette[c])paths[c]=(paths[c]||'')+'M'+x+' '+y+'h1v1h-1z'}));
 return <svg className="pixel" aria-hidden="true" viewBox="0 0 16 16" shapeRendering="crispEdges"><g transform={'translate(0 '+Math.floor((16-rows.length)/2)+')'}>{Object.entries(paths).map(([c,d])=><path key={c} fill={palette[c]} d={d}/>)}</g></svg>
}
export function artFor(p:Pick<Product,'category'|'name'>){
 const id=p.category==='ranks' ? p.name.toLowerCase().split(' ')[0] : p.category;
 const tones:Record<string,string>={parrot:'#35e7a8',cryptic:'#b481ff',coconut:'#51dfff',crab:'#ff645f',exotic:'#ffba32',kits:'#ff8b49',coins:'#fbbe32',keys:'#a384ff',shards:'#5ad6ff',money:'#54e597'};
 return {id,style:{'--tone':tones[id]||'#fec536'} as CSSProperties};
}
export function Emblem({product}:{product:Pick<Product,'category'|'name'|'imageUrl'>}){
 const {id,style}=artFor(product);
 const [broken,setBroken]=useState('');
 const src=product.imageUrl;
 if(src && src!==broken && !src.includes('/src/assets/images/') && (src.startsWith('/api/v2/assets/') || src.startsWith('https://')))return <img alt={product.name} src={src} onError={()=>setBroken(src)} className="w-full h-full object-contain" referrerPolicy="no-referrer"/>;
 return <span className="emblem" style={style} aria-hidden="true"><i/><i/><i/><i/><Pixel name={id}/></span>
}
