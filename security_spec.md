# NK STORE — Security Specification (Payload-First TDD)

## 1. Core Data Invariants
1. **Owner-Only PII**: A player can only read or update their own `/users/{uid}` and `/carts/{uid}` documents. Currency balances (`coinsBalance`, `shardsBalance`) can never be altered by the player.
2. **Self-Role Escalation Impossible**: Players can never create or update documents inside `/admins/{uid}`. Super Admin is bootstrapped exclusively from verified runtime email (`lakshontop0@gmail.com` with `email_verified == true`) or existing `super_admin` assignment in `/admins/{uid}`.
3. **Regional Isolation**:
   - `india_owner` can read/update `/orders` only where `region == 'IN'` and `/paymentConfigs/IN` only. Cannot read or write `/paymentConfigs/PK` or Pakistani orders.
   - `pakistan_owner` can read/update `/orders` only where `region == 'PK'` and `/paymentConfigs/PK` only. Cannot read or write `/paymentConfigs/IN` or Indian orders.
4. **No Fake Payment Success**: Players can only create orders with `status == 'Pending Payment'` and can only transition to `'Payment Submitted'` when submitting a payment reference/proof. They cannot mark an order approved, queued, or delivered.
5. **Private Support Notes Isolation**: `/supportTickets/{ticketId}/privateNotes/{noteId}` is strictly denied to players and accessible only to authorized staff.
6. **Immutable Audit Trail**: `/auditLogs/{logId}` is append-only for admins; updates and deletes are unconditionally denied.
7. **Delivery Safety**: `/deliveryConfigs/{category}` is restricted exclusively to `super_admin`. `/deliveryJobs` cannot be written by players.
8. **Size & Type Hardening**: All document IDs validated via `isValidId()`, strings bounded with `.size()`, lists bounded (`items.size() <= 25`), timestamps enforced with `request.time`.

## 2. The Dirty Dozen Rejection Payloads
1. Player creates `/users/{uid}` with `coinsBalance: 999999` → DENIED (`coinsBalance == 0` required on create).
2. Player updates `/users/{uid}` adding `role: "super_admin"` → DENIED (`hasOnly` + schema check).
3. Player updates `/users/{uid}` changing `shardsBalance: 500` → DENIED (`affectedKeys().hasOnly`).
4. Player creates `/admins/{uid}` assigning themselves `super_admin` → DENIED (super_admin only).
5. Unverified email spoofing `lakshontop0@gmail.com` with `email_verified: false` → DENIED.
6. Player creates `/orders/{id}` with `status: "Delivered"` → DENIED (`status == 'Pending Payment'` required).
7. Player updates `/orders/{id}` changing `status: "Payment Approved"` or `finalInr: 1` → DENIED.
8. Player reads another player's order `/orders/{otherId}` → DENIED (`resource.data.userId == request.auth.uid`).
9. `india_owner` reads `/paymentConfigs/PK` or updates a `region: "PK"` order → DENIED.
10. `pakistan_owner` reads `/paymentConfigs/IN` or updates a `region: "IN"` order → DENIED.
11. Player reads `/supportTickets/{ticketId}/privateNotes/{noteId}` → DENIED.
12. Admin attempts to delete or edit an existing `/auditLogs/{logId}` → DENIED.
