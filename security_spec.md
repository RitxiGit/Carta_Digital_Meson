# Security Specification — Mesón de la Nabarrería

## 1. Data Invariants
1. `productos` documents contain public menu data (no PII). Anyone (unauthenticated guests) may read (`get`, `list`) `productos`.
2. Only verified administrators (`isAdmin()`) may create, update, or delete documents in `productos`, `admins`, or `meta`.
3. Every `productos` document must contain strictly the allowed keys (`nombreEs`, `nombreEu`, `descripcionEs`, `descripcionEu`, `categoria`, `tieneMedio`, `precioEntero`, `precioMedio`, `unidadPrecio`, `orden`, `createdAt`, `updatedAt`) with bounded string lengths, valid category enum values, non-negative finite numbers, and server timestamps (`request.time`).
4. `createdAt` is immutable after creation (`incoming().createdAt == existing().createdAt`).
5. Document IDs across all collections must match `^[a-zA-Z0-9_-]+$` and be `<= 128` characters.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated `create` on `/productos/evil1` -> `PERMISSION_DENIED`
2. Unauthenticated `update` on `/productos/prod_1` -> `PERMISSION_DENIED`
3. Unauthenticated `delete` on `/productos/prod_1` -> `PERMISSION_DENIED`
4. Authenticated non-admin `create` on `/productos/evil2` -> `PERMISSION_DENIED`
5. Spoofed email (`email == 'richitarazona@gmail.com'`, `email_verified == false`) `create` on `/productos/evil3` -> `PERMISSION_DENIED`
6. Shadow field injection (`isFeatured: true`) on `/productos/evil4` by admin -> `PERMISSION_DENIED`
7. Oversized `nombreEs` (`> 160` chars) on `/productos/evil5` by admin -> `PERMISSION_DENIED`
8. Negative `precioEntero` (`-5`) on `/productos/evil6` by admin -> `PERMISSION_DENIED`
9. Invalid `categoria` (`"HackedCat"`) on `/productos/evil7` by admin -> `PERMISSION_DENIED`
10. Client-forged `createdAt` (`!= request.time`) on `/productos/evil8` by admin -> `PERMISSION_DENIED`
11. Mutating `createdAt` during `update` on `/productos/prod_1` by admin -> `PERMISSION_DENIED`
12. Privilege escalation (`create` on `/admins/attackerUid` by non-admin) -> `PERMISSION_DENIED`
