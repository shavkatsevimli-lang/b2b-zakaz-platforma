# Arxitektura

## Rollar

1. `admin`
2. `store`
3. `courier`

## Asosiy entitylar

### users
- admin foydalanuvchilar

### stores
- magazin kartasi
- telefon login
- aktiv/blok status
- admin approve qiladigan reset flag
- skidka va ball

### couriers
- dostavchik akkauntlari

### products
- kategoriya
- narx
- stock
- reyting
- haftalik sotuv

### orders
- magazin
- itemlar
- jami summa
- status
- biriktirilgan dostavchik

### notifications
- admin yuborgan eslatmalar

## Hozirgi storage

`db.json`

## Hozirgi backend qatlamlari

- `server.js` - route va request flow
- `lib/http.js` - HTTP helperlar
- `lib/auth.js` - auth/token helperlar
- `lib/utils.js` - umumiy util funksiyalar
- `repositories/jsonRepository.js` - storage abstraction

Bu abstraction keyin PostgreSQL repository bilan almashtiriladi.

## Keyingi production bosqich

1. PostgreSQL
2. JWT access/refresh token
3. Password hash
4. RBAC middleware
5. Audit log
6. Push notification servisi
7. Geo va route planning
