import {Pixel} from './Pixel.tsx';
interface Props {src?:string;alt:string;label?:string;className?:string}
export function StoreImage({src,alt,label,className='h-full w-full'}:Props){
 const key=(label||alt).toLowerCase().split(' ')[0];
 if(src && !src.includes('/src/assets/images/') && /^(https:\/\/|\/api\/v2\/assets\/)/.test(src))return <img src={src} className={className} alt={alt} referrerPolicy="no-referrer"/>;
 return <span className={className+' miniPixel'}><Pixel name={key}/></span>
}
