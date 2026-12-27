// Server-authoritative V2 API. No calls to the prototype Firebase project.
import { api, getAdminBearer } from './phase2Api.ts';
import { INITIAL_PAYMENT_CONFIGS } from '../data/catalog.ts';
import type { AdminRole,AdminUser,AuditLog,Coupon,DeliveryConfig,DeliveryJob,Order,PaymentConfig,PolicyPage,PrivateNote,Product,RegionCode,SupportTicket,TicketMessage } from '../types/store.ts';
type Actor={uid:string;email:string;role:string};
export async function fetchPublicPaymentInfo(region:RegionCode):Promise<PaymentConfig>{
  try{const r=await fetch('/api/payment-config/'+region,{cache:'no-store'});if(r.ok)return await r.json();}catch{}
  return {...INITIAL_PAYMENT_CONFIGS[region],qrImageUrl:'',paymentHandle:'',accountTitle:''};
}
export const fetchPlayerOrders=(_uid:string)=>api<Order[]>('/player/orders');
export const fetchAdminOrders=(_role:AdminRole)=>api<Order[]>('/admin/orders');
export const submitPaymentProof=(id:string,reference:string,proofUrl:string)=>api('/player/orders/'+id,'PATCH',{action:'submit',reference,proofUrl});
export const cancelUnpaidOrder=(id:string)=>api('/player/orders/'+id,'PATCH',{action:'cancel'});
export const markCelebrationShown=(id:string,stage:'payment'|'delivery'='delivery')=>api('/player/orders/'+id,'PATCH',{action:'celebration',stage});
export const simulateTestPayment=(id:string)=>api('/player/orders/'+id,'PATCH',{action:'simulate'});
export const adminUpdateOrder=(order:Order,patch:{status:Order['status'];deliveryStatus?:string;adminNotes?:string;markVerified?:boolean;markDelivered?:boolean},_actor:Actor)=>api('/admin/orders/'+order.id,'PATCH',{status:patch.status,adminNotes:patch.adminNotes});
export const saveProduct=(p:Product,_a:Actor)=>api('/admin/products','PUT',p);
export const deleteProduct=(id:string,_a:Actor)=>api('/admin/products/'+encodeURIComponent(id),'DELETE');
export const saveCoupon=(p:Coupon,_a:Actor)=>api('/admin/coupons','PUT',p);
export const deleteCoupon=(id:string,_a:Actor)=>api('/admin/coupons/'+encodeURIComponent(id),'DELETE');
export const savePolicy=(p:PolicyPage,_a:Actor)=>api('/admin/policies','PUT',p);
export const fetchAuditLogs=()=>api<AuditLog[]>('/admin/audit');
export const fetchPlayerTickets=(_uid:string)=>api<SupportTicket[]>('/player/tickets');
export const fetchAdminTickets=(_r:AdminRole)=>api<SupportTicket[]>('/admin/tickets');
export const createSupportTicket=(ticket:Omit<SupportTicket,'id'|'status'|'createdAt'|'updatedAt'>)=>api<SupportTicket>('/player/tickets','POST',ticket);
export const updateTicketStatus=(id:string,status:SupportTicket['status'],_assigned:string,_region:RegionCode,_a:Actor)=>api('/admin/tickets/'+id,'PATCH',{status});
const ticketPath=(id:string,admin:boolean)=>'/'+(admin?'admin':'player')+'/tickets/'+id+'/messages';
export const fetchTicketMessages=(id:string,admin=false)=>api<TicketMessage[]>(ticketPath(id,admin));
export const addTicketMessage=(id:string,msg:Omit<TicketMessage,'id'|'createdAt'>)=>api(ticketPath(id,msg.senderRole==='staff'),'POST',{body:msg.body});
export const fetchTicketPrivateNotes=(id:string)=>api<PrivateNote[]>(ticketPath(id,true)+'?private=true');
export const addTicketPrivateNote=(id:string,note:Omit<PrivateNote,'id'|'createdAt'>)=>api(ticketPath(id,true),'POST',{body:note.body,private:true});
export const makeSafeId=(prefix:string)=>prefix+'-'+crypto.randomUUID();
// Retired prototype-only sections. They are not exposed by the V2 UI.
const retired=async()=>{throw new Error('This legacy integration is not enabled.');};
export const fetchAdminPaymentConfig=(_r:RegionCode):Promise<PaymentConfig>=>retired();
export const saveRegionalPaymentConfig=(_p:PaymentConfig,_a:Actor)=>retired();
export const fetchDeliveryConfigs=():Promise<DeliveryConfig[]>=>retired();
export const saveDeliveryConfig=(_p:DeliveryConfig,_a:Actor)=>retired();
export const createDeliveryJobsForOrder=(_o:Order,_c:DeliveryConfig[],_a:Actor):Promise<DeliveryJob[]>=>retired();
export const fetchDeliveryJobs=(_r:AdminRole):Promise<DeliveryJob[]>=>retired();
export const updateDeliveryJob=(_id:string,_p:Partial<DeliveryJob>)=>retired();
export const listAdmins=():Promise<AdminUser[]>=>retired();
export const upsertAdmin=(_a:Omit<AdminUser,'createdAt'|'updatedAt'>,_actor:Actor)=>retired();
export const removeAdmin=(_id:string,_a:Actor)=>retired();
export const seedStoreDatabase=(_actor:Actor)=>retired();
export function toMillis(t:unknown){if(typeof t==='number')return t;if(typeof t==='string')return Date.parse(t)||0;if(t&&typeof t==='object'&&'seconds'in t)return Number(t.seconds)*1000;return 0;}
export function formatDate(t:unknown){const ms=toMillis(t);return ms?new Date(ms).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'Just now';}
