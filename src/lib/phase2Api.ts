import type { UserProfile } from '../types/store.ts';
let adminBearer:string|null=null;
export function setAdminBearer(token:string|null){adminBearer=token;}
export function getAdminBearer(){return adminBearer;}
export async function api<T=any>(path:string,method='GET',body?:unknown):Promise<T>{
  const headers:Record<string,string>={};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(path.startsWith('/admin/')&&adminBearer)headers.Authorization='Bearer '+adminBearer;
  const r=await fetch('/api/v2'+path,{method,headers,credentials:'same-origin',cache:'no-store',body:body===undefined?undefined:JSON.stringify(body)});
  const data=await r.json();
  if(!r.ok)throw new Error(data.error||'Request failed.');
  return data as T;
}
export type PlayerIdentity=Pick<UserProfile,'uid'|'email'|'displayName'>;
