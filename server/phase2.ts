import crypto from 'node:crypto';
import type { Application, Request, Response, RequestHandler } from 'express';
import { Pool, type PoolClient } from 'pg';
import { z } from 'zod';
import { INITIAL_PRODUCTS, INITIAL_COUPONS, INITIAL_POLICIES } from '../src/data/catalog.ts';
import { GAME_MODES, convertInrToRegional, getEffectiveInr, type Product, type Coupon, type RegionCode, type Order, type UserProfile, type AdminRole } from '../src/types/store.ts';
import { listPaymentMethods, validQrImage, canManagePaymentRegion } from './paymentMethods.ts';

let pool: Pool | undefined;
let ready: Promise<void> | undefined;
export async function storeDb() {
  if (!process.env.DATABASE_URL) throw new Error('Database not configured');
  const db = pool ??= new Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:5000});
  ready ??= (async () => {
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock(19498)');
      await c.query(`
        CREATE TABLE IF NOT EXISTS nk2_meta (id text PRIMARY KEY, data jsonb NOT NULL);
        CREATE TABLE IF NOT EXISTS nk2_catalog (kind text NOT NULL, id text NOT NULL, data jsonb NOT NULL, PRIMARY KEY(kind,id));
        CREATE TABLE IF NOT EXISTS nk2_players (id uuid PRIMARY KEY, email text UNIQUE NOT NULL, hash text NOT NULL, profile jsonb NOT NULL);
        CREATE TABLE IF NOT EXISTS nk2_sessions (digest text PRIMARY KEY, uid uuid NOT NULL REFERENCES nk2_players(id) ON DELETE CASCADE, expires timestamptz NOT NULL);
        CREATE TABLE IF NOT EXISTS nk2_orders (id uuid PRIMARY KEY, uid uuid NOT NULL REFERENCES nk2_players(id), region text NOT NULL CHECK(region IN ('IN','PK')), data jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now(), UNIQUE(uid, id));
        CREATE INDEX IF NOT EXISTS nk2_orders_uid_idx ON nk2_orders(uid,created DESC);
        CREATE UNIQUE INDEX IF NOT EXISTS nk2_order_proof_idx ON nk2_orders ((data->>'paymentProofUrl')) WHERE coalesce(data->>'paymentProofUrl','')<>'';
        CREATE UNIQUE INDEX IF NOT EXISTS nk2_order_code_idx ON nk2_orders ((data->>'orderCode'));
        CREATE UNIQUE INDEX IF NOT EXISTS nk2_reference_mode_idx ON nk2_orders (region, (data->>'testMode'), (lower(data->>'paymentRef'))) WHERE coalesce(data->>'paymentRef','') <> '';
        CREATE TABLE IF NOT EXISTS nk2_proofs (id uuid PRIMARY KEY, uid uuid NOT NULL REFERENCES nk2_players(id), data text NOT NULL, created timestamptz NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS nk2_tickets (id uuid PRIMARY KEY, uid uuid NOT NULL REFERENCES nk2_players(id), region text NOT NULL, data jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS nk2_messages (id uuid PRIMARY KEY, ticket uuid NOT NULL REFERENCES nk2_tickets(id), private boolean NOT NULL, data jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS nk2_audit (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, data jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS nk2_assets (id uuid PRIMARY KEY,data text NOT NULL);
        CREATE TABLE IF NOT EXISTS nk2_staff (id text PRIMARY KEY, username text UNIQUE NOT NULL, data jsonb NOT NULL);
      `);
      const seed = await c.query("INSERT INTO nk2_meta(id,data) VALUES ('seed','{}') ON CONFLICT DO NOTHING RETURNING id");
      if (seed.rowCount) for (const [kind,items] of [['products',INITIAL_PRODUCTS],['coupons',INITIAL_COUPONS],['policies',INITIAL_POLICIES]] as const) {
        for (const item of items) await c.query('INSERT INTO nk2_catalog(kind,id,data) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[kind,item.id,JSON.stringify(item)]);
      }
      // Correct stale explicit addresses on policy pages without replacing any other policy text.
      await c.query("UPDATE nk2_catalog SET data=jsonb_set(data,'{body}',to_jsonb(replace(data->>'body','nksmp.xyz:19149','nksmp.xyz:19132'))) WHERE kind='policies' AND data->>'body' LIKE '%nksmp.xyz:19149%'");
      await c.query('COMMIT');
    } catch(e){await c.query('ROLLBACK');throw e;} finally{c.release();}
  })().catch(e=>{ready=undefined;throw e;});
  await ready; return db;
}
type Db = Pool | PoolClient;
type Staff = {id:string;username:string;role:AdminRole};
const staff = (req:Request) => (req as Request & {adminSession:{staff:Staff}}).adminSession.staff;
const fail=(status:number,message:string):never=>{throw Object.assign(new Error(message),{status});};
const checked=(ok:unknown,status:number,msg:string)=>{if(!ok)fail(status,msg);};
const now=()=>new Date().toISOString();
const id=()=>crypto.randomUUID();
const sha=(v:string)=>crypto.createHash('sha256').update(v).digest('hex');
const hashPassword=async(password:string)=>{
  const salt=crypto.randomBytes(16).toString('hex');
  const key=await new Promise<Buffer>((resolve,reject)=>crypto.scrypt(password,salt,64,(e,k)=>e?reject(e):resolve(k)));
  return salt+':'+key.toString('hex');
};
const verifyPassword=async(password:string,encoded:string)=>{
  const [salt,hex]=encoded.split(':');
  if(!salt||!hex||hex.length!==128)return false;
  const key=await new Promise<Buffer>((resolve,reject)=>crypto.scrypt(password,salt,64,(e,k)=>e?reject(e):resolve(k)));
  return crypto.timingSafeEqual(key,Buffer.from(hex,'hex'));
};
const cookieName='nk2_player';
function sessionToken(req:Request){return req.headers.cookie?.split(';').map(p=>p.trim()).find(p=>p.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';}
async function player(req:Request,optional=false):Promise<UserProfile|null>{
  const raw=sessionToken(req);
  if(!/^[a-f0-9]{64}$/.test(raw)){if(optional)return null;fail(401,'Sign in to continue.');}
  const db=await storeDb();
  const r=await db.query('SELECT p.profile FROM nk2_sessions s JOIN nk2_players p ON p.id=s.uid WHERE s.digest=$1 AND s.expires>now()',[sha(raw)]);
  if(!r.rowCount){if(optional)return null;fail(401,'Session expired. Sign in again.');}
  return r.rows[0].profile;
}
async function issuePlayer(res:Response,uid:string){
  const db=await storeDb(); const raw=crypto.randomBytes(32).toString('hex');
  await db.query("DELETE FROM nk2_sessions WHERE expires<=now() AND uid=$1",[uid]);
  await db.query("INSERT INTO nk2_sessions(digest,uid,expires) VALUES($1,$2,now()+interval '7 days')",[sha(raw),uid]);
  res.cookie(cookieName,raw,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:7*86400000});
}
const route=(fn:(req:Request,res:Response)=>Promise<unknown>):RequestHandler=>(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  void fn(req,res).catch(e=>{
    if(res.headersSent)return;
    if(e instanceof z.ZodError)return res.status(400).json({error:e.issues[0]?.message||'Invalid input.'});
    if(e.status)return res.status(e.status).json({error:e.message});
    if(e.code==='23505')return res.status(409).json({error:'This value or payment reference is already in use.'});
    console.error('[NK2] request failed',req.method,req.path,e.code||e.name);
    res.status(503).json({error:'Store service temporarily unavailable. Please try again.'});
  });
};
const text=(n:number)=>z.string().trim().max(n);
const region=z.enum(['IN','PK']);
const platform=z.enum(['java','bedrock']);
const category=z.enum(['ranks','kits','coins','shards','money','keys']);
const uuid=z.string().uuid();
const key=z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const safeImage=z.string().max(1500).refine(v=>!v||/^https:\/\//i.test(v)||/^\/(?!\/)/.test(v),'Use an HTTPS image URL or local image path.');
const productSchema=z.object({id:key,name:text(100).min(1),category,subcategory:text(80).optional(),description:text(3000),priceInr:z.number().int().min(1).max(1000000),discountPercent:z.number().min(0).max(95).optional(),imageUrl:safeImage.optional(),featured:z.boolean().optional(),active:z.boolean(),sortOrder:z.number().int().min(0).max(100000),allowQuantity:z.boolean().optional(),quantityValue:z.number().int().min(0).max(1000000000).optional(),benefits:z.array(text(300)).max(40).optional(),armourType:text(100).optional(),protectionLevel:text(100).optional(),durationLabel:text(100).optional(),coinsReward:z.number().int().min(0).max(1000000000).optional(),shardsReward:z.number().int().min(0).max(1000000000).optional(),kitItems:z.array(z.object({slot:text(80),item:text(100),quantity:z.number().int().min(1).max(10000),enchantments:text(300).optional()})).max(40).optional()});
const couponSchema=z.object({id:key,code:text(32).min(2).transform(v=>v.toUpperCase()),title:text(100).min(1),description:text(500).optional(),discountType:z.enum(['percent','fixed']),discountValue:z.number().int().min(1).max(1000000),minOrderInr:z.number().int().min(0).max(1000000).optional(),maxUses:z.number().int().min(0).max(1000000).optional(),usedCount:z.number().int().min(0).optional(),perPlayerLimit:z.number().int().min(0).max(1000000).optional(),eligibleCategories:z.array(category).optional(),regionRestriction:z.enum(['ALL','IN','PK']),active:z.boolean(),startAt:text(40).optional(),expiresAt:text(40).optional()}).refine(c=>c.discountType!=='percent'||c.discountValue<=95,'Percentage must be at most 95%.').refine(c=>[c.startAt,c.expiresAt].every(v=>!v||Number.isFinite(Date.parse(v))),'Invalid coupon dates.');
const policySchema=z.object({id:z.enum(['terms','privacy','refund','payment','delivery']),title:text(100).min(1),body:text(20000)});
export const gameModeSchema=z.enum(GAME_MODES);
export const profileSchema=z.object({displayName:text(80).min(1).optional(),minecraftUsername:text(24).regex(/^[a-zA-Z0-9_. ]{0,24}$/).optional(),platform:platform.optional(),gameMode:gameModeSchema.optional(),region:region.optional()}).strict();
const credentials=z.object({email:z.email().max(254).transform(v=>v.toLowerCase()),password:z.string().min(12).max(128)});
export const registrationSchema=credentials.extend({displayName:text(80).min(1),region,gameMode:gameModeSchema});
export const loginSchema=credentials.extend({password:z.string().min(1).max(128),gameMode:gameModeSchema});
export const checkoutSchema=z.object({region,platform,gameMode:gameModeSchema,minecraftUsername:text(24).regex(/^[a-zA-Z0-9_. ]{3,24}$/),items:z.array(z.object({productId:key,quantity:z.number().int().min(1).max(99)}).strict()).min(1).max(25),couponCode:text(32).optional(),paymentMethodId:uuid,expectedTotal:z.number().int().min(0),requestId:uuid}).strict();
export async function storedRate(fallback:number,db?:Db):Promise<number>{const r=await (db||await storeDb()).query("SELECT data FROM nk2_meta WHERE id='pkr-rate'");return r.rows[0]?.data?.rate||fallback;}
async function catalog<T>(db:Db,kind:string):Promise<T[]>{return (await db.query('SELECT data FROM nk2_catalog WHERE kind=$1 ORDER BY id',[kind])).rows.map(r=>r.data);}
async function audit(db:Db,a:Staff,action:string,targetType:string,targetId:string,r:RegionCode|'ALL',details:string){
  await db.query('INSERT INTO nk2_audit(data) VALUES($1)',[JSON.stringify({actorUid:a.id,actorEmail:a.username,actorRole:a.role,action,targetType,targetId,region:r,details,createdAt:now()})]);
}
async function transaction<T>(fn:(c:PoolClient)=>Promise<T>){const db=await storeDb(),c=await db.connect();try{await c.query('BEGIN');const v=await fn(c);await c.query('COMMIT');return v;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
function allowed(a:Staff,r:RegionCode){checked(canManagePaymentRegion(a.role,r),403,'Regional access denied.');}
const regionalFilter=(a:Staff)=>a.role==='super_admin'?null:a.role==='india_owner'?'IN':'PK';
export function calculateOrder(products:Product[],coupons:Coupon[],input:Pick<z.infer<typeof checkoutSchema>,'items'|'region'|'couponCode'>,rate:number,playerUses=0){
  const seen=new Set<string>(); const items=input.items.map(i=>{
    checked(!seen.has(i.productId),400,'Duplicate product.');seen.add(i.productId);
    const p=products.find(p=>p.id===i.productId&&p.active); if(!p) return fail(400,'Product is unavailable.');
    checked(p.allowQuantity||i.quantity===1,400,'This product may only be purchased once per order.');
    return {productId:p.id,name:p.name,category:p.category,quantity:i.quantity,unitPriceInr:p.priceInr,finalUnitInr:getEffectiveInr(p.priceInr,p.discountPercent),imageUrl:p.imageUrl,coinsReward:p.coinsReward,shardsReward:p.shardsReward};
  });
  const subtotalInr=items.reduce((s,i)=>s+i.finalUnitInr*i.quantity,0);let discountInr=0;let applied:Coupon|undefined;
  if(input.couponCode){
    applied=coupons.find(c=>c.code===input.couponCode!.toUpperCase()&&c.active);
    if(!applied)return fail(400,'Coupon unavailable.');
    const c=applied;
    checked((c.regionRestriction==='ALL'||c.regionRestriction===input.region)&&subtotalInr>=(c.minOrderInr||0)&&(!c.startAt||Date.parse(c.startAt)<=Date.now())&&(!c.expiresAt||Date.parse(c.expiresAt)>Date.now())&&(!c.maxUses||c.usedCount<c.maxUses)&&(!c.perPlayerLimit||playerUses<c.perPlayerLimit),400,'Coupon not eligible or expired.');
    const eligible=items.filter(i=>!c.eligibleCategories?.length||c.eligibleCategories.includes(i.category)).reduce((s,i)=>s+i.finalUnitInr*i.quantity,0);
    checked(eligible>0,400,'No products eligible for coupon.');
    discountInr=Math.min(eligible,c.discountType==='fixed'?c.discountValue:Math.round(eligible*c.discountValue/100));
  }
  const finalInr=subtotalInr-discountInr;
  return {items,subtotalInr,discountInr,finalInr,finalRegional:convertInrToRegional(finalInr,input.region,rate),couponCode:applied?.code||'',coupon:applied};
}
function publicOrder(o:any){const {adminNotes, ...safe}=o; return safe;}
function validateProof(input:string){checked(input.length<=350000&&validQrImage(input)&&!!input,400,'Upload PNG, JPEG or WebP up to 256 KB.');}
import { canTransition, isPaymentApproved } from '../src/types/orderFlow.ts';
export { canTransition } from '../src/types/orderFlow.ts';
export function registerPhase2(app:Application,admin:RequestHandler,superAdmin:RequestHandler,rateLimit:(n:number)=>RequestHandler,getRate:()=>number){
  // Restrict browser cross-origin writes; same-site cookies are HttpOnly/Strict.
  app.use('/api/v2',(req,res,next)=>{const origin=req.get('origin');if(origin&&origin!==`${req.protocol}://${req.get('host')}`)return res.status(403).json({error:'Cross-origin request denied.'});next();});
  app.get('/api/v2/catalog',route(async(_q,res)=>{const db=await storeDb();res.json({products:await catalog(db,'products'),coupons:await catalog(db,'coupons'),policies:await catalog(db,'policies'),pkrRate:await storedRate(getRate(),db),testMode:process.env.NK_LIVE_PAYMENTS!=='true'});}));
  app.get('/api/v2/admin/settings',admin,superAdmin,route(async(_req,res)=>res.json({pkrRate:await storedRate(getRate()),testMode:process.env.NK_LIVE_PAYMENTS!=='true'})));
  app.put('/api/v2/admin/settings',admin,superAdmin,rateLimit(10),route(async(req,res)=>{const a=staff(req),d=z.object({pkrRate:z.number().min(0.01).max(100)}).parse(req.body);await transaction(async c=>{await c.query("INSERT INTO nk2_meta(id,data) VALUES('pkr-rate',$1) ON CONFLICT(id) DO UPDATE SET data=excluded.data",[JSON.stringify({rate:d.pkrRate})]);await audit(c,a,'settings.rate','settings','pkr-rate','ALL','Updated INR to PKR rate');});res.json({ok:true});}));
  app.get('/api/v2/admin/customers',admin,superAdmin,route(async(_req,res)=>{const db=await storeDb();res.json((await db.query("SELECT p.profile,(SELECT count(*)::int FROM nk2_orders o WHERE o.uid=p.id) AS orders FROM nk2_players p ORDER BY p.profile->>'createdAt' DESC LIMIT 250")).rows.map(r=>({uid:r.profile.uid,email:r.profile.email,displayName:r.profile.displayName,region:r.profile.region,gameMode:r.profile.gameMode,createdAt:r.profile.createdAt,orders:r.orders})));}));
  app.get('/api/v2/player/me',route(async(req,res)=>res.json({profile:await player(req,true)})));
  app.post('/api/v2/player/register',rateLimit(5),route(async(req,res)=>{
    const d=registrationSchema.parse(req.body);
    const uid=id(),profile:UserProfile={uid,email:d.email,displayName:d.displayName,platform:'java',gameMode:d.gameMode,region:d.region,coinsBalance:0,shardsBalance:0,createdAt:now(),updatedAt:now()};
    const db=await storeDb();await db.query('INSERT INTO nk2_players(id,email,hash,profile) VALUES($1,$2,$3,$4)',[uid,d.email,await hashPassword(d.password),JSON.stringify(profile)]);
    await issuePlayer(res,uid);res.status(201).json({profile});
  }));
  app.post('/api/v2/player/login',rateLimit(8),route(async(req,res)=>{
    const d=loginSchema.parse(req.body),db=await storeDb(),r=await db.query('SELECT id,hash,profile FROM nk2_players WHERE email=$1',[d.email]);
    const row=r.rows[0];const ok=await verifyPassword(d.password,row?.hash||'00000000000000000000000000000000:'+ '00'.repeat(64));checked(row&&ok,401,'Invalid email or password.');
    // Update only the preferred game mode after successful authentication; preserve all other profile fields.
    const updated=(await db.query("UPDATE nk2_players SET profile=jsonb_set(jsonb_set(profile,'{gameMode}',to_jsonb($2::text),true),'{updatedAt}',to_jsonb($3::text),true) WHERE id=$1 RETURNING profile",[row.id,d.gameMode,now()])).rows[0].profile;
    await issuePlayer(res,row.id);res.json({profile:updated});
  }));
  app.post('/api/v2/player/logout',route(async(req,res)=>{const raw=sessionToken(req);if(raw)await (await storeDb()).query('DELETE FROM nk2_sessions WHERE digest=$1',[sha(raw)]);res.clearCookie(cookieName,{path:'/',sameSite:'strict',secure:process.env.NODE_ENV==='production',httpOnly:true});res.json({ok:true});}));
  app.patch('/api/v2/player/profile',route(async(req,res)=>{const p=(await player(req))!;const patch=profileSchema.parse(req.body);const profile={...p,...patch,updatedAt:now()};await (await storeDb()).query('UPDATE nk2_players SET profile=$2 WHERE id=$1',[p.uid,JSON.stringify(profile)]);res.json({profile});}));
  app.post('/api/v2/player/password',rateLimit(5),route(async(req,res)=>{
    const p=(await player(req))!,d=z.object({currentPassword:z.string().min(1).max(128),newPassword:z.string().min(12).max(128)}).parse(req.body);
    await transaction(async c=>{const row=(await c.query('SELECT hash FROM nk2_players WHERE id=$1 FOR UPDATE',[p.uid])).rows[0];checked(await verifyPassword(d.currentPassword,row.hash),400,'Current password incorrect.');await c.query('UPDATE nk2_players SET hash=$2 WHERE id=$1',[p.uid,await hashPassword(d.newPassword)]);await c.query('DELETE FROM nk2_sessions WHERE uid=$1',[p.uid]);});await issuePlayer(res,p.uid);res.json({ok:true});
  }));
  app.post('/api/v2/checkout',rateLimit(8),route(async(req,res)=>{
    const p=(await player(req))!,d=checkoutSchema.parse(req.body);
    checked(d.platform==='bedrock'||/^[A-Za-z0-9_]{3,16}$/.test(d.minecraftUsername),400,'Invalid Java username.');
    const result=await transaction(async c=>{
      await c.query('SELECT pg_advisory_xact_lock(19499)');
      const old=(await c.query('SELECT data FROM nk2_orders WHERE id=$1 AND uid=$2',[d.requestId,p.uid])).rows[0]; if(old)return old.data;
      const testMode=process.env.NK_LIVE_PAYMENTS!=='true';
      const products=await catalog<Product>(c,'products'),coupons=await catalog<Coupon>(c,'coupons');
      const uses=(await c.query("SELECT count(*)::int n FROM nk2_orders WHERE uid=$1 AND data->>'couponCode'=$2 AND data->>'testMode'=$3",[p.uid,(d.couponCode||'').toUpperCase(),String(testMode)])).rows[0].n;
      const {coupon,...quote}=calculateOrder(products,coupons,d,await storedRate(getRate(),c),uses);
      checked(quote.finalRegional===d.expectedTotal,409,'Prices or discounts changed. Refresh the cart and try again.');
      checked(quote.finalRegional>0,400,'Free orders are not supported.');
      const method=(await listPaymentMethods(d.region,false)).find(m=>m.id===d.paymentMethodId);if(!method)return fail(400,'Payment method is unavailable.');
      const order={...quote,id:d.requestId,orderCode:'NK-'+crypto.randomBytes(7).toString('hex').toUpperCase(),userId:p.uid,userEmail:p.email,minecraftUsername:d.minecraftUsername,platform:d.platform,gameMode:d.gameMode,region:d.region,currency:d.region==='IN'?'INR':'PKR',status:'Pending Payment',deliveryStatus:'awaiting_payment',paymentRef:'',paymentProofUrl:'',paymentMethod:testMode?{...method,qrImage:'',handle:'',accountNumber:'',iban:'',ifsc:'',accountTitle:'Test payment only',bankName:'',branch:'',instructions:'Do not send money. Use a dummy reference.'}:method,testMode,celebrationShown:false,createdAt:now(),updatedAt:now()};
      await c.query('INSERT INTO nk2_orders(id,uid,region,data) VALUES($1,$2,$3,$4)',[d.requestId,p.uid,d.region,JSON.stringify(order)]);
      if(coupon&&!testMode)await c.query("UPDATE nk2_catalog SET data=jsonb_set(data,'{usedCount}',to_jsonb($2::int)) WHERE kind='coupons' AND id=$1",[coupon.id,coupon.usedCount+1]);
      return order;
    });res.status(201).json(publicOrder(result));
  }));
  app.get('/api/v2/player/orders',route(async(req,res)=>{const p=(await player(req))!;const db=await storeDb();res.json((await db.query('SELECT data FROM nk2_orders WHERE uid=$1 ORDER BY created DESC LIMIT 100',[p.uid])).rows.map(r=>publicOrder(r.data)));}));
  app.post('/api/v2/player/proofs',rateLimit(10),route(async(req,res)=>{const p=(await player(req))!,d=z.object({dataUrl:z.string().max(350000)}).parse(req.body);validateProof(d.dataUrl);const proof=id();await transaction(async c=>{await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[p.uid]);const count=(await c.query("SELECT count(*)::int n FROM nk2_proofs WHERE uid=$1 AND created>now()-interval '1 day'",[p.uid])).rows[0].n;checked(count<20,429,'Daily upload limit reached.');await c.query('INSERT INTO nk2_proofs(id,uid,data) VALUES($1,$2,$3)',[proof,p.uid,d.dataUrl]);});res.json({url:'/api/v2/proofs/'+proof});}));
  app.get('/api/v2/proofs/:id',route(async(req,res)=>{const proof=uuid.parse(req.params.id),p=(await player(req))!,db=await storeDb();const row=(await db.query('SELECT data FROM nk2_proofs WHERE id=$1 AND uid=$2',[proof,p.uid])).rows[0];if(!row)return fail(404,'Proof not found.');sendImage(res,row.data);}));
  app.get('/api/v2/admin/proofs/:id',admin,route(async(req,res)=>{const proof=uuid.parse(req.params.id),a=staff(req),db=await storeDb();const row=(await db.query("SELECT p.data,o.region FROM nk2_proofs p JOIN (SELECT uid,region,data->>'paymentProofUrl' AS path FROM nk2_orders UNION ALL SELECT uid,region,data->>'attachmentUrl' FROM nk2_tickets) o ON o.uid=p.uid AND o.path=$2 WHERE p.id=$1",[proof,'/api/v2/proofs/'+proof])).rows[0];if(!row)return fail(404,'Proof not found.');allowed(a,row.region);sendImage(res,row.data);}));
  app.patch('/api/v2/player/orders/:id',rateLimit(15),route(async(req,res)=>{
    const p=(await player(req))!,oid=uuid.parse(req.params.id),d=z.discriminatedUnion('action',[z.object({action:z.literal('submit'),reference:text(120).min(4),proofUrl:text(100)}),z.object({action:z.literal('cancel')}),z.object({action:z.literal('celebration'),stage:z.enum(['payment','delivery']).default('delivery')}),z.object({action:z.literal('simulate')})]).parse(req.body);
    await transaction(async c=>{const row=(await c.query('SELECT data FROM nk2_orders WHERE id=$1 AND uid=$2 FOR UPDATE',[oid,p.uid])).rows[0];if(!row)return fail(404,'Order not found.');const o=row.data;
      if(d.action==='celebration'){if(d.stage==='payment'){checked(isPaymentApproved(o.status)||o.status==='Delivered',400,'Payment not approved.');o.paymentCelebrationShown=true;}else{checked(o.status==='Delivered',400,'Order not delivered.');o.celebrationShown=true;}}
      else if(d.action==='simulate'){checked(o.testMode===true&&(o.status==='Pending Payment'||o.status==='Payment Rejected'),409,'Only pending test orders can simulate payment.');o.paymentRef='TEST-'+oid;o.status='Payment Submitted';}
      else if(d.action==='cancel'){checked(o.status==='Pending Payment',409,'Order cannot be cancelled.');o.status='Cancelled';}
      else{checked(o.status==='Pending Payment'||o.status==='Payment Rejected',409,'Order is not awaiting payment.');const m=/^\/api\/v2\/proofs\/([a-f0-9-]{36})$/.exec(d.proofUrl);if(!m)return fail(400,'Attach a payment screenshot.');const proofId=uuid.parse(m[1]);const pr=await c.query('SELECT id FROM nk2_proofs WHERE id=$1 AND uid=$2',[proofId,p.uid]);checked(pr.rowCount,400,'Proof not found.');const reused=await c.query("SELECT id FROM nk2_orders WHERE id<>$1 AND data->>'paymentProofUrl'=$2",[oid,d.proofUrl]);checked(!reused.rowCount,409,'Proof already used.');o.paymentRef=d.reference;o.paymentProofUrl=d.proofUrl;o.status='Payment Submitted';}
      o.updatedAt=now();await c.query('UPDATE nk2_orders SET data=$2 WHERE id=$1',[oid,JSON.stringify(o)]);
    });res.json({ok:true});
  }));
  app.get('/api/v2/admin/orders',admin,route(async(req,res)=>{const a=staff(req),db=await storeDb();res.json((await db.query('SELECT data FROM nk2_orders WHERE ($1::text IS NULL OR region=$1) ORDER BY created DESC LIMIT 250',[regionalFilter(a)])).rows.map(r=>({...r.data,paymentMethod:undefined})));}));
  app.patch('/api/v2/admin/orders/:id',admin,rateLimit(25),route(async(req,res)=>{
    const a=staff(req),oid=uuid.parse(req.params.id),d=z.object({status:z.enum(['Under Verification','Payment Approved','Payment Rejected','Queued for Delivery','Delivered','Failed','Refunded']),adminNotes:text(500).optional()}).parse(req.body);
    await transaction(async c=>{const row=(await c.query('SELECT data,region FROM nk2_orders WHERE id=$1 FOR UPDATE',[oid])).rows[0];if(!row)return fail(404,'Order not found.');allowed(a,row.region);const o=row.data;checked(canTransition(o.status,d.status,o.testMode===true),409,o.status==='Pending Payment'?'Player must submit payment proof before real payment can be approved.':'Invalid order status transition.');const previous=o.status;o.status=d.status;o.adminNotes=d.adminNotes||'';o.updatedAt=now();if(d.status==='Payment Approved'||d.status==='Payment Rejected'){o.verifiedBy=a.username;o.verificationDate=now();}if(d.status==='Delivered'){o.deliveredAt=now();o.deliveryStatus='delivered';}else if(d.status==='Queued for Delivery')o.deliveryStatus='queued';else if(d.status==='Failed')o.deliveryStatus='failed';await c.query('UPDATE nk2_orders SET data=$2 WHERE id=$1',[oid,JSON.stringify(o)]);await audit(c,a,'order.status','order',o.orderCode,row.region,previous+' → '+d.status);});res.json({ok:true});
  }));
  for(const [kind,schema] of [['products',productSchema],['coupons',couponSchema],['policies',policySchema]] as const){
    app.put('/api/v2/admin/'+kind,admin,superAdmin,rateLimit(30),route(async(req,res)=>{const a=staff(req),d=schema.parse(req.body);await transaction(async c=>{await c.query('SELECT pg_advisory_xact_lock(19499)');if(kind==='coupons'){const rows=await catalog<Coupon>(c,'coupons');checked(!rows.some(v=>v.id!==d.id&&v.code===(d as Coupon).code),409,'Coupon code already exists.');(d as Coupon).usedCount=rows.find(v=>v.id===d.id)?.usedCount||0;}await c.query('INSERT INTO nk2_catalog(kind,id,data) VALUES($1,$2,$3) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data',[kind,d.id,JSON.stringify(d)]);await audit(c,a,kind+'.saved',kind,d.id,'ALL','Saved '+d.id);});res.json({ok:true});}));
    if(kind!=='policies')app.delete('/api/v2/admin/'+kind+'/:id',admin,superAdmin,rateLimit(20),route(async(req,res)=>{const a=staff(req),target=key.parse(req.params.id);await transaction(async c=>{await c.query('SELECT pg_advisory_xact_lock(19499)');await c.query("UPDATE nk2_catalog SET data=jsonb_set(data,'{active}','false') WHERE kind=$1 AND id=$2",[kind,target]);await audit(c,a,kind+'.disabled',kind,target,'ALL','Disabled '+target);});res.json({ok:true});}));
  }
  app.post('/api/v2/admin/assets',admin,superAdmin,rateLimit(12),route(async(req,res)=>{const d=z.object({dataUrl:z.string().max(350000)}).parse(req.body);validateProof(d.dataUrl);const asset=id();await (await storeDb()).query('INSERT INTO nk2_assets(id,data) VALUES($1,$2)',[asset,d.dataUrl]);res.json({url:'/api/v2/assets/'+asset});}));
  app.get('/api/v2/assets/:id',route(async(req,res)=>{const asset=uuid.parse(req.params.id),row=(await (await storeDb()).query('SELECT data FROM nk2_assets WHERE id=$1',[asset])).rows[0];if(!row)return fail(404,'Image not found.');sendImage(res,row.data);}));
  app.get('/api/v2/admin/audit',admin,superAdmin,route(async(_req,res)=>{const db=await storeDb();const events=(await db.query('SELECT id,data FROM nk2_audit ORDER BY created DESC LIMIT 200')).rows.map(r=>({...r.data,id:String(r.id)}));const paymentAudit=await db.query("SELECT to_regclass('nk_payment_audit') AS name");if(paymentAudit.rows[0].name){events.push(...(await db.query('SELECT * FROM nk_payment_audit ORDER BY created_at DESC LIMIT 100')).rows.map(r=>({id:'payment-'+r.id,action:'payment.'+r.action,actorUid:r.actor_id,actorEmail:r.actor_id,actorRole:'staff',targetType:'payment',targetId:r.method_id,region:r.region,details:'Regional payment method '+r.action,createdAt:r.created_at})));}res.json(events.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)));}));
  app.post('/api/v2/player/tickets',rateLimit(8),route(async(req,res)=>{const p=(await player(req))!,d=z.object({region,category:text(60).min(1),subject:text(140).min(3),description:text(2000).min(5),orderCode:text(40).optional(),minecraftUsername:text(24).optional(),attachmentUrl:text(100).optional()}).parse(req.body);if(d.attachmentUrl){const m=/^\/api\/v2\/proofs\/([a-f0-9-]{36})$/.exec(d.attachmentUrl);if(!m)return fail(400,'Invalid attachment.');checked((await (await storeDb()).query('SELECT id FROM nk2_proofs WHERE id=$1 AND uid=$2',[uuid.parse(m[1]),p.uid])).rowCount,400,'Attachment not found.');}const ticket={...d,id:id(),userId:p.uid,userEmail:p.email,status:'open',assignedTo:'',createdAt:now(),updatedAt:now()};const db=await storeDb();await db.query('INSERT INTO nk2_tickets(id,uid,region,data) VALUES($1,$2,$3,$4)',[ticket.id,p.uid,d.region,JSON.stringify(ticket)]);res.status(201).json(ticket);}));
  app.get('/api/v2/player/tickets',route(async(req,res)=>{const p=(await player(req))!;res.json((await (await storeDb()).query('SELECT data FROM nk2_tickets WHERE uid=$1 ORDER BY created DESC LIMIT 100',[p.uid])).rows.map(r=>r.data));}));
  app.get('/api/v2/admin/tickets',admin,route(async(req,res)=>{const a=staff(req);res.json((await (await storeDb()).query('SELECT data FROM nk2_tickets WHERE ($1::text IS NULL OR region=$1) ORDER BY created DESC LIMIT 200',[regionalFilter(a)])).rows.map(r=>r.data));}));
  app.patch('/api/v2/admin/tickets/:id',admin,route(async(req,res)=>{const a=staff(req),tid=uuid.parse(req.params.id),d=z.object({status:z.enum(['open','in_progress','resolved','closed'])}).parse(req.body);await transaction(async c=>{const t=(await c.query('SELECT data,region FROM nk2_tickets WHERE id=$1 FOR UPDATE',[tid])).rows[0];if(!t)return fail(404,'Ticket not found.');allowed(a,t.region);t.data.status=d.status;t.data.assignedTo=a.username;t.data.updatedAt=now();await c.query('UPDATE nk2_tickets SET data=$2 WHERE id=$1',[tid,JSON.stringify(t.data)]);await audit(c,a,'ticket.status','ticket',tid,t.region,d.status);});res.json({ok:true});}));
  for(const isAdmin of [false,true]){
    const path='/api/v2/'+(isAdmin?'admin':'player')+'/tickets/:id/messages';
    const middleware=isAdmin?[admin]:[];
    app.get(path,...middleware,route(async(req,res)=>{const tid=uuid.parse(req.params.id),db=await storeDb(),t=(await db.query('SELECT uid,region FROM nk2_tickets WHERE id=$1',[tid])).rows[0];if(!t)return fail(404,'Ticket not found.');if(isAdmin)allowed(staff(req),t.region);else checked(t.uid===(await player(req))!.uid,403,'Ticket access denied.');const privateNote=isAdmin&&req.query.private==='true';res.json((await db.query('SELECT data FROM nk2_messages WHERE ticket=$1 AND private=$2 ORDER BY created LIMIT 200',[tid,privateNote])).rows.map(r=>r.data));}));
    app.post(path,...middleware,rateLimit(20),route(async(req,res)=>{const tid=uuid.parse(req.params.id),d=z.object({body:text(2000).min(1),private:z.boolean().optional()}).parse(req.body),db=await storeDb(),t=(await db.query('SELECT uid,region,data FROM nk2_tickets WHERE id=$1',[tid])).rows[0];if(!t)return fail(404,'Ticket not found.');let msg:any;const privateNote=Boolean(isAdmin&&d.private);if(isAdmin){const a=staff(req);allowed(a,t.region);msg=privateNote?{authorUid:a.id,authorEmail:a.username}:{senderUid:a.id,senderName:a.username,senderRole:'staff'};}else{const p=(await player(req))!;checked(t.uid===p.uid,403,'Ticket access denied.');checked(t.data.status!=='closed'&&t.data.status!=='resolved',409,'Ticket is closed.');msg={senderUid:p.uid,senderName:p.displayName,senderRole:'player'};}msg={...msg,id:id(),body:d.body,createdAt:now()};await db.query('INSERT INTO nk2_messages(id,ticket,private,data) VALUES($1,$2,$3,$4)',[msg.id,tid,privateNote,JSON.stringify(msg)]);res.status(201).json(msg);}));
  }
}
function sendImage(res:Response,data:string){const m=/^data:(image\/(png|jpeg|webp));base64,(.+)$/.exec(data);if(!m)return fail(404,'Proof not found.');res.setHeader('Content-Type',m[1]);res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Disposition','inline');res.send(Buffer.from(m[3],'base64'));}
