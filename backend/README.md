# Backend MVP

Bu papka B2B zakaz platformaning server tomoni uchun birinchi real poydevor.

## Ishga tushirish

```bash
node backend/server.js
```

Server manzili:

```text
http://localhost:4300
```

## Muhim eslatma

- Lokal persistent storage uchun `PGLITE=true` ishlaydi
- Agar `DATABASE_URL` bo'lsa backend Postgresga ulanadi
- `PGLITE_DATA_DIR` bilan storage joyini boshqarish mumkin
- `PUBLIC_BASE_URL` va `CORS_ORIGIN` production deploy uchun tayyor

## PostgreSQL ulash

`DATABASE_URL` bersangiz backend avtomatik PostgreSQL rejimida ishlaydi.

`.env.example` namunasi:

```text
API_HOST=0.0.0.0
API_PORT=4300
PUBLIC_BASE_URL=http://localhost:4300
CORS_ORIGIN=*
TOKEN_SECRET=change-me-in-production
TOKEN_TTL_HOURS=336
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/b2b_zakaz
PG_SSL=false
PGLITE=true
PGLITE_DATA_DIR=backend/runtime/pglite
```

Bu bosqichda Postgres ichida `app_state` nomli `jsonb` jadval ishlatiladi.
Normalized schema keyingi migration bosqichi uchun `database/schema.sql` ichida turibdi.

`EMBEDDED_POSTGRES=true` bo'lsa backend user-level local Postgresni o'zi ko'taradi.

`PGLITE=true` bo'lsa backend adminsiz lokal persistent PostgreSQL-compatible storage ishlatadi.

Windows uchun amaliy qadamlar:

- `backend/WINDOWS_POSTGRES_SETUP.md`

Public deploy uchun:

- `backend/DEPLOY.md`
- `backend/Dockerfile`
- `docker-compose.yml`
- `render.yaml`

## Demo loginlar

- Admin: `admin` / `admin123`
- Magazin: `+998901112233` / `store123`
- Dostavchik: `ali` / `ali123`

## Asosiy endpointlar

- `POST /api/auth/login`
- `GET /api/dashboard`
- `GET /api/stores`
- `POST /api/stores`
- `PATCH /api/stores/:id`
- `GET /api/products`
- `POST /api/products`
- `PATCH /api/products/:id`
- `DELETE /api/products/:id`
- `GET /api/orders`
- `POST /api/orders`
- `PATCH /api/orders/:id/status`
- `GET /api/notifications`
- `POST /api/notifications`
- `POST /api/password-reset/request`
- `POST /api/password-reset/approve`
