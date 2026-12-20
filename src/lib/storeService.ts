import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  INITIAL_COUPONS,
  INITIAL_DELIVERY_CONFIGS,
  INITIAL_PAYMENT_CONFIGS,
  INITIAL_POLICIES,
  INITIAL_PRODUCTS,
} from '../data/catalog.ts';
import type {
  AdminRole,
  AdminUser,
  AuditLog,
  CartItem,
  Coupon,
  DeliveryConfig,
  DeliveryJob,
  Order,
  PaymentConfig,
  PolicyPage,
  PrivateNote,
  Product,
  ProductCategory,
  RegionCode,
  SupportTicket,
  TicketMessage,
  UserProfile,
} from '../types/store.ts';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function makeOrderCode(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const code = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `NK-${y}${m}${d}-${code}`;
}

export async function writeAuditLog(entry: Omit<AuditLog, 'id' | 'createdAt'>): Promise<void> {
  if (!auth.currentUser) return;
  const id = makeSafeId('aud');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      actorUid: entry.actorUid,
      actorEmail: entry.actorEmail.slice(0, 254),
      actorRole: entry.actorRole.slice(0, 40),
      action: entry.action.slice(0, 80),
      targetType: entry.targetType.slice(0, 40),
      targetId: entry.targetId.slice(0, 128),
      region: entry.region,
      details: entry.details.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

// ---------- Profile & Admin Role ----------

export async function fetchOrCreateUserProfile(
  uid: string,
  email: string,
  displayName: string,
  defaultRegion: RegionCode
): Promise<UserProfile> {
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      uid,
      email: email.slice(0, 254),
      displayName: (displayName || email.split('@')[0] || 'Player').slice(0, 80),
      minecraftUsername: '',
      platform: 'java',
      region: defaultRegion,
      coinsBalance: 0,
      shardsBalance: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'minecraftUsername' | 'platform' | 'region'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchAdminRole(uid: string): Promise<AdminUser | null> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as AdminUser;
    return data.active ? data : null;
  } catch {
    return null;
  }
}

export async function listAdmins(): Promise<AdminUser[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.data() as AdminUser);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admins');
  }
}

export async function upsertAdmin(
  admin: Omit<AdminUser, 'createdAt' | 'updatedAt'>,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    const ref = doc(db, 'admins', admin.uid);
    const existing = await getDoc(ref);
    await setDoc(ref, {
      uid: admin.uid,
      email: admin.email.slice(0, 254),
      displayName: admin.displayName.slice(0, 80),
      role: admin.role as AdminRole,
      active: admin.active,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: existing.exists() ? 'admin.updated' : 'admin.created',
      targetType: 'admin',
      targetId: admin.uid,
      region: 'ALL',
      details: `Set ${admin.email} role=${admin.role} active=${admin.active}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${admin.uid}`);
  }
}

export async function removeAdmin(
  targetUid: string,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'admin.deleted',
      targetType: 'admin',
      targetId: targetUid,
      region: 'ALL',
      details: `Removed admin access for ${targetUid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${targetUid}`);
  }
}

// ---------- Cart ----------

export async function loadCloudCart(uid: string): Promise<{ items: CartItem[]; couponCode: string }> {
  try {
    const snap = await getDoc(doc(db, 'carts', uid));
    if (!snap.exists()) return { items: [], couponCode: '' };
    const data = snap.data();
    return {
      items: Array.isArray(data.items) ? (data.items as CartItem[]) : [],
      couponCode: typeof data.couponCode === 'string' ? data.couponCode : '',
    };
  } catch {
    return { items: [], couponCode: '' };
  }
}

export async function saveCloudCart(uid: string, items: CartItem[], couponCode: string): Promise<void> {
  try {
    await setDoc(doc(db, 'carts', uid), {
      userId: uid,
      items: items.slice(0, 25),
      couponCode: couponCode.slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Cart sync skipped:', err);
  }
}

// ---------- Catalog, Coupons, Policies ----------

export async function fetchProducts(): Promise<Product[]> {
  try {
    const snap = await getDocs(query(collection(db, 'products'), orderBy('sortOrder'), limit(100)));
    if (snap.empty) return INITIAL_PRODUCTS;
    const seen = new Set<string>();
    const list: Product[] = [];
    for (const d of snap.docs) {
      const p = d.data() as Product;
      if (!seen.has(p.id)) {
        seen.add(p.id);
        list.push(p);
      }
    }
    return list;
  } catch {
    return INITIAL_PRODUCTS;
  }
}

export async function saveProduct(
  product: Product,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    const clean: Record<string, unknown> = {
      id: product.id,
      name: product.name.slice(0, 100),
      category: product.category,
      description: product.description.slice(0, 1000),
      priceInr: Math.max(0, Number(product.priceInr) || 0),
      discountPercent: Math.min(95, Math.max(0, Number(product.discountPercent) || 0)),
      imageUrl: (product.imageUrl || '').slice(0, 500),
      featured: Boolean(product.featured),
      active: Boolean(product.active),
      sortOrder: Math.max(0, Number(product.sortOrder) || 0),
      allowQuantity: Boolean(product.allowQuantity),
      updatedAt: serverTimestamp(),
    };
    if (product.subcategory) clean.subcategory = product.subcategory.slice(0, 40);
    if (product.quantityValue) clean.quantityValue = product.quantityValue;
    if (product.benefits) clean.benefits = product.benefits.slice(0, 20);
    if (product.armourType) clean.armourType = product.armourType.slice(0, 80);
    if (product.protectionLevel) clean.protectionLevel = product.protectionLevel.slice(0, 40);
    if (product.durationLabel) clean.durationLabel = product.durationLabel.slice(0, 40);
    if (typeof product.coinsReward === 'number') clean.coinsReward = Math.max(0, product.coinsReward);
    if (typeof product.shardsReward === 'number') clean.shardsReward = Math.max(0, product.shardsReward);
    if (product.kitItems) clean.kitItems = product.kitItems.slice(0, 30);

    await setDoc(doc(db, 'products', product.id), clean);
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'product.saved',
      targetType: 'product',
      targetId: product.id,
      region: 'ALL',
      details: `Saved ${product.name} (${product.category}) price=₹${product.priceInr} active=${product.active}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function deleteProduct(
  productId: string,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'product.deleted',
      targetType: 'product',
      targetId: productId,
      region: 'ALL',
      details: `Deleted product ${productId}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export async function fetchCoupons(): Promise<Coupon[]> {
  try {
    const snap = await getDocs(query(collection(db, 'coupons'), limit(50)));
    if (snap.empty) return INITIAL_COUPONS;
    return snap.docs.map((d) => d.data() as Coupon);
  } catch {
    return INITIAL_COUPONS;
  }
}

export async function saveCoupon(
  coupon: Coupon,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    const code = coupon.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const id = coupon.id || `coupon-${code.toLowerCase()}`;
    const payload: Record<string, unknown> = {
      id,
      code,
      title: coupon.title.slice(0, 100),
      description: (coupon.description || '').slice(0, 300),
      discountType: coupon.discountType,
      discountValue: Math.max(1, Number(coupon.discountValue) || 1),
      minOrderInr: Math.max(0, Number(coupon.minOrderInr) || 0),
      maxUses: Math.max(0, Number(coupon.maxUses) || 0),
      usedCount: Math.max(0, Number(coupon.usedCount) || 0),
      perPlayerLimit: Math.max(0, Number(coupon.perPlayerLimit) || 0),
      regionRestriction: coupon.regionRestriction,
      active: Boolean(coupon.active),
      startAt: (coupon.startAt || '').slice(0, 40),
      expiresAt: (coupon.expiresAt || '').slice(0, 40),
      updatedAt: serverTimestamp(),
    };
    if (coupon.eligibleCategories && coupon.eligibleCategories.length > 0) {
      payload.eligibleCategories = coupon.eligibleCategories.slice(0, 10);
    }
    await setDoc(doc(db, 'coupons', id), payload);
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'coupon.saved',
      targetType: 'coupon',
      targetId: id,
      region: coupon.regionRestriction,
      details: `Saved coupon ${code} (${coupon.discountType}:${coupon.discountValue}) active=${coupon.active}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `coupons/${coupon.id}`);
  }
}

export async function deleteCoupon(
  couponId: string,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'coupon.deleted',
      targetType: 'coupon',
      targetId: couponId,
      region: 'ALL',
      details: `Deleted coupon ${couponId}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `coupons/${couponId}`);
  }
}

export async function fetchPolicies(): Promise<PolicyPage[]> {
  try {
    const snap = await getDocs(query(collection(db, 'policies'), limit(10)));
    if (snap.empty) return INITIAL_POLICIES;
    return snap.docs.map((d) => d.data() as PolicyPage);
  } catch {
    return INITIAL_POLICIES;
  }
}

export async function savePolicy(
  policy: PolicyPage,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    await setDoc(doc(db, 'policies', policy.id), {
      id: policy.id,
      title: policy.title.slice(0, 100),
      body: policy.body.slice(0, 12000),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'policy.updated',
      targetType: 'policy',
      targetId: policy.id,
      region: 'ALL',
      details: `Updated policy page: ${policy.title}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `policies/${policy.id}`);
  }
}

// ---------- Regional Payment Config ----------

export async function fetchPublicPaymentInfo(region: RegionCode): Promise<PaymentConfig> {
  try {
    const snap = await getDoc(doc(db, 'publicPaymentInfo', region));
    if (snap.exists()) {
      return snap.data() as PaymentConfig;
    }
  } catch {
    // Fallback to server API env-driven config
  }
  try {
    const resp = await fetch(`/api/payment-config/${region}`);
    if (resp.ok) {
      return (await resp.json()) as PaymentConfig;
    }
  } catch {
    // Fallback to bundled placeholder
  }
  return INITIAL_PAYMENT_CONFIGS[region];
}

export async function fetchAdminPaymentConfig(region: RegionCode): Promise<PaymentConfig> {
  try {
    const snap = await getDoc(doc(db, 'paymentConfigs', region));
    if (snap.exists()) return snap.data() as PaymentConfig;
    return INITIAL_PAYMENT_CONFIGS[region];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `paymentConfigs/${region}`);
  }
}

export async function saveRegionalPaymentConfig(
  config: PaymentConfig,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    const payload = {
      region: config.region,
      label: config.label.slice(0, 60),
      currency: config.currency,
      exchangeRate: Math.max(0.01, Math.min(100, Number(config.exchangeRate) || 1)),
      accountTitle: (config.accountTitle || '').slice(0, 100),
      paymentHandle: (config.paymentHandle || '').slice(0, 120),
      qrImageUrl: (config.qrImageUrl || '').slice(0, 500),
      instructions: config.instructions.slice(0, 800),
      referenceRequirement: config.referenceRequirement.slice(0, 240),
      updatedBy: actor.email.slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'paymentConfigs', config.region), payload);
    batch.set(doc(db, 'publicPaymentInfo', config.region), payload);
    await batch.commit();

    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'paymentConfig.updated',
      targetType: 'paymentConfig',
      targetId: config.region,
      region: config.region,
      details: `Updated ${config.region} payment settings (rate=${config.exchangeRate})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentConfigs/${config.region}`);
  }
}

// ---------- Orders ----------

export async function createOrder(
  orderData: Omit<Order, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'orderCode'>
): Promise<Order> {
  const id = makeSafeId('ord');
  const orderCode = makeOrderCode();
  const payload = {
    orderCode,
    userId: orderData.userId,
    userEmail: orderData.userEmail.slice(0, 254),
    minecraftUsername: orderData.minecraftUsername.slice(0, 24),
    platform: orderData.platform,
    region: orderData.region,
    currency: orderData.currency,
    items: orderData.items.slice(0, 25),
    subtotalInr: Math.max(0, Math.round(orderData.subtotalInr)),
    discountInr: Math.max(0, Math.round(orderData.discountInr)),
    finalInr: Math.max(0, Math.round(orderData.finalInr)),
    finalRegional: Math.max(0, Math.round(orderData.finalRegional)),
    couponCode: (orderData.couponCode || '').slice(0, 32),
    status: 'Pending Payment' as const,
    paymentRef: '',
    paymentProofUrl: '',
    deliveryStatus: 'awaiting_payment',
    celebrationShown: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'orders', id), payload);
    return { ...payload, id };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${id}`);
  }
}

export async function submitPaymentProof(
  orderId: string,
  paymentRef: string,
  paymentProofUrl: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentRef: paymentRef.trim().slice(0, 120),
      paymentProofUrl: paymentProofUrl.trim().slice(0, 500),
      status: 'Payment Submitted',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function cancelUnpaidOrder(orderId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'Cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function markCelebrationShown(orderId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      celebrationShown: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function fetchPlayerOrders(uid: string): Promise<Order[]> {
  try {
    const q = query(collection(db, 'orders'), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Order) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function fetchAdminOrders(role: AdminRole): Promise<Order[]> {
  try {
    const q =
      role === 'super_admin'
        ? query(collection(db, 'orders'), limit(100))
        : query(
            collection(db, 'orders'),
            where('region', '==', role === 'india_owner' ? 'IN' : 'PK'),
            limit(100)
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Order) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function adminUpdateOrder(
  order: Order,
  patch: {
    status: Order['status'];
    deliveryStatus?: string;
    adminNotes?: string;
    markVerified?: boolean;
    markDelivered?: boolean;
  },
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  if (!order.id) return;
  try {
    const updateData: Record<string, unknown> = {
      status: patch.status,
      updatedAt: serverTimestamp(),
    };
    if (patch.deliveryStatus !== undefined) updateData.deliveryStatus = patch.deliveryStatus.slice(0, 40);
    if (patch.adminNotes !== undefined) updateData.adminNotes = patch.adminNotes.slice(0, 500);
    if (patch.markVerified) {
      updateData.verifiedBy = actor.email.slice(0, 120);
      updateData.verificationDate = serverTimestamp();
    }
    if (patch.markDelivered) {
      updateData.deliveredAt = serverTimestamp();
      updateData.deliveryStatus = 'delivered';
    }
    await updateDoc(doc(db, 'orders', order.id), updateData);

    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `order.status.${patch.status.toLowerCase().replace(/\s+/g, '_')}`,
      targetType: 'order',
      targetId: order.orderCode,
      region: order.region,
      details: `${order.orderCode} (${order.minecraftUsername}) -> ${patch.status}${patch.adminNotes ? ` | ${patch.adminNotes}` : ''}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// ---------- Delivery Configs & Jobs ----------

export async function fetchDeliveryConfigs(): Promise<DeliveryConfig[]> {
  try {
    const snap = await getDocs(query(collection(db, 'deliveryConfigs'), limit(20)));
    if (snap.empty) return INITIAL_DELIVERY_CONFIGS;
    return snap.docs.map((d) => d.data() as DeliveryConfig);
  } catch {
    return INITIAL_DELIVERY_CONFIGS;
  }
}

export async function saveDeliveryConfig(
  config: DeliveryConfig,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    await setDoc(doc(db, 'deliveryConfigs', config.category), {
      category: config.category,
      commandTemplate: config.commandTemplate.slice(0, 300),
      notes: (config.notes || '').slice(0, 300),
      enabled: Boolean(config.enabled),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'deliveryConfig.updated',
      targetType: 'deliveryConfig',
      targetId: config.category,
      region: 'ALL',
      details: `Updated ${config.category} command template (enabled=${config.enabled})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `deliveryConfigs/${config.category}`);
  }
}

export async function createDeliveryJobsForOrder(
  order: Order,
  configs: DeliveryConfig[],
  actor: { uid: string; email: string; role: string }
): Promise<DeliveryJob[]> {
  if (!order.id) return [];
  const configMap = new Map<ProductCategory, DeliveryConfig>(configs.map((c) => [c.category, c]));
  const created: DeliveryJob[] = [];

  for (const item of order.items) {
    const idempotencyKey = `${order.orderCode}:${item.productId}`;
    const jobId = `job-${order.orderCode}-${item.productId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    const tpl = configMap.get(item.category)?.commandTemplate || '# PLACEHOLDER {player} {product} {quantity}';
    const commandPreview = tpl
      .replaceAll('{player}', order.minecraftUsername)
      .replaceAll('{quantity}', String(item.quantity))
      .replaceAll('{product}', item.name)
      .replaceAll('{order_id}', order.orderCode);

    const existingSnap = await getDoc(doc(db, 'deliveryJobs', jobId));
    if (existingSnap.exists()) {
      created.push({ id: jobId, ...(existingSnap.data() as DeliveryJob) });
      continue;
    }

    const payload = {
      idempotencyKey,
      orderId: order.id,
      orderCode: order.orderCode,
      userId: order.userId,
      region: order.region,
      playerName: order.minecraftUsername,
      category: item.category,
      productName: item.name,
      quantity: item.quantity,
      commandPreview: commandPreview.slice(0, 400),
      status: 'queued' as const,
      attempts: 0,
      lastError: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'deliveryJobs', jobId), payload);
      created.push({ id: jobId, ...payload });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `deliveryJobs/${jobId}`);
    }
  }

  await writeAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'delivery.queued',
    targetType: 'order',
    targetId: order.orderCode,
    region: order.region,
    details: `Created/checked ${created.length} idempotent delivery job(s) for ${order.orderCode}`,
  });

  return created;
}

export async function fetchDeliveryJobs(role: AdminRole): Promise<DeliveryJob[]> {
  try {
    const q =
      role === 'super_admin'
        ? query(collection(db, 'deliveryJobs'), limit(100))
        : query(
            collection(db, 'deliveryJobs'),
            where('region', '==', role === 'india_owner' ? 'IN' : 'PK'),
            limit(100)
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as DeliveryJob) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'deliveryJobs');
  }
}

export async function updateDeliveryJob(
  jobId: string,
  patch: Partial<Pick<DeliveryJob, 'status' | 'attempts' | 'lastError' | 'commandPreview'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'deliveryJobs', jobId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `deliveryJobs/${jobId}`);
  }
}

// ---------- Support Tickets ----------

export async function createSupportTicket(
  ticket: Omit<SupportTicket, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<SupportTicket> {
  const id = makeSafeId('tkt');
  const payload = {
    userId: ticket.userId,
    userEmail: ticket.userEmail.slice(0, 254),
    minecraftUsername: (ticket.minecraftUsername || '').slice(0, 24),
    orderCode: (ticket.orderCode || '').slice(0, 32),
    region: ticket.region,
    category: ticket.category.slice(0, 60),
    subject: ticket.subject.slice(0, 140),
    description: ticket.description.slice(0, 2000),
    attachmentUrl: (ticket.attachmentUrl || '').slice(0, 500),
    status: 'open' as const,
    assignedTo: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'supportTickets', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function fetchPlayerTickets(uid: string): Promise<SupportTicket[]> {
  try {
    const q = query(collection(db, 'supportTickets'), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as SupportTicket) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

export async function fetchAdminTickets(role: AdminRole): Promise<SupportTicket[]> {
  try {
    const q =
      role === 'super_admin'
        ? query(collection(db, 'supportTickets'), limit(100))
        : query(
            collection(db, 'supportTickets'),
            where('region', '==', role === 'india_owner' ? 'IN' : 'PK'),
            limit(100)
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as SupportTicket) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

export async function updateTicketStatus(
  ticketId: string,
  status: SupportTicket['status'],
  assignedTo: string,
  region: RegionCode,
  actor: { uid: string; email: string; role: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      status,
      assignedTo: assignedTo.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ticket.updated',
      targetType: 'ticket',
      targetId: ticketId,
      region,
      details: `Ticket status -> ${status} assignedTo=${assignedTo || 'unassigned'}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

export async function fetchTicketMessages(ticketId: string): Promise<TicketMessage[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'supportTickets', ticketId, 'messages'), orderBy('createdAt'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as TicketMessage) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `supportTickets/${ticketId}/messages`);
  }
}

export async function addTicketMessage(
  ticketId: string,
  msg: Omit<TicketMessage, 'id' | 'createdAt'>
): Promise<void> {
  const id = makeSafeId('msg');
  try {
    await setDoc(doc(db, 'supportTickets', ticketId, 'messages', id), {
      senderUid: msg.senderUid,
      senderName: msg.senderName.slice(0, 80),
      senderRole: msg.senderRole,
      body: msg.body.slice(0, 2000),
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${ticketId}/messages/${id}`);
  }
}

export async function fetchTicketPrivateNotes(ticketId: string): Promise<PrivateNote[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'supportTickets', ticketId, 'privateNotes'), orderBy('createdAt'), limit(50))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as PrivateNote) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `supportTickets/${ticketId}/privateNotes`);
  }
}

export async function addTicketPrivateNote(
  ticketId: string,
  note: Omit<PrivateNote, 'id' | 'createdAt'>
): Promise<void> {
  const id = makeSafeId('note');
  try {
    await setDoc(doc(db, 'supportTickets', ticketId, 'privateNotes', id), {
      authorUid: note.authorUid,
      authorEmail: note.authorEmail.slice(0, 254),
      body: note.body.slice(0, 1500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${ticketId}/privateNotes/${id}`);
  }
}

// ---------- Audit Logs ----------

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(120)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as AuditLog) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

// ---------- Explicit One-Time Seed (Super Admin Only) ----------

export async function seedStoreDatabase(actor: { uid: string; email: string; role: string }): Promise<void> {
  const batch = writeBatch(db);

  for (const product of INITIAL_PRODUCTS) {
    batch.set(doc(db, 'products', product.id), {
      ...product,
      updatedAt: serverTimestamp(),
    });
  }

  for (const coupon of INITIAL_COUPONS) {
    batch.set(doc(db, 'coupons', coupon.id), {
      ...coupon,
      updatedAt: serverTimestamp(),
    });
  }

  for (const region of ['IN', 'PK'] as const) {
    const cfg = { ...INITIAL_PAYMENT_CONFIGS[region], updatedBy: actor.email, updatedAt: serverTimestamp() };
    batch.set(doc(db, 'paymentConfigs', region), cfg);
    batch.set(doc(db, 'publicPaymentInfo', region), cfg);
  }

  for (const dCfg of INITIAL_DELIVERY_CONFIGS) {
    batch.set(doc(db, 'deliveryConfigs', dCfg.category), {
      ...dCfg,
      updatedAt: serverTimestamp(),
    });
  }

  for (const policy of INITIAL_POLICIES) {
    batch.set(doc(db, 'policies', policy.id), {
      ...policy,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'meta', 'seedState'), {
    seeded: true,
    seededBy: actor.email,
    seededAt: serverTimestamp(),
  });

  await batch.commit();

  await writeAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'database.seeded',
    targetType: 'system',
    targetId: 'seedState',
    region: 'ALL',
    details: 'Initialized catalog, coupons, regional payment placeholders, delivery templates, and policy pages.',
  });
}

// ---------- Timestamp Formatting ----------

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function formatDate(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
