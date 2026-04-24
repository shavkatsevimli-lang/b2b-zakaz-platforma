# Windows local PostgreSQL setup

## 1. PostgreSQL o'rnatish

Windows uchun PostgreSQL o'rnating va server ishga tushgan bo'lsin.

## 2. Database yaratish

Masalan:

```sql
create database b2b_zakaz;
```

## 3. Demo app_state jadvalini yaratish

`database/app_state.sql` faylini ishlating.

## 4. Backend env yozish

`backend/.env` fayl yarating:

```text
API_PORT=4300
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/b2b_zakaz
PG_SSL=false
```

## 5. Backendni yoqish

```bash
npm run start:api
```

## 6. Tekshirish

Browser yoki Postman:

```text
http://localhost:4300/api/health
```

Expected:

```json
{"status":"ok","storage":"postgres"}
```

## 7. Keyingi migration

`app_state` bilan tez ulaymiz, keyin `database/schema.sql` dagi normal jadvallarga o'tamiz.
