import type { Order } from './store.ts';
const transitions:Record<string,string[]>={'Payment Submitted':['Under Verification','Payment Approved','Payment Rejected'],'Under Verification':['Payment Approved','Payment Rejected'],'Payment Approved':['Queued for Delivery','Delivered','Refunded'],'Queued for Delivery':['Delivered','Refunded','Failed'],'Failed':['Queued for Delivery','Refunded'],'Delivered':['Refunded']};
// Only an order whose server-stored testMode is strictly true can skip payment submission.
export function canTransition(from:string,to:string,testMode=false){
  if(testMode===true&&from==='Pending Payment'&&['Payment Approved','Payment Rejected'].includes(to))return true;
  return (transitions[from]||[]).includes(to);
}
export function isPaymentApproved(status:Order['status']){
  return ['Payment Approved','Queued for Delivery','Processing'].includes(status);
}
