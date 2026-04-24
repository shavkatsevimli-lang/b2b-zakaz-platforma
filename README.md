# B2B Zakaz Platforma MVP

Bu loyiha distribyutor uchun admin, magazin va dostavchik panelli birinchi ishlaydigan web MVP.

## Ishga tushirish

```bash
npm start
```

Keyin browserda oching:

```text
http://localhost:4173
```

## Demo loginlar

- Admin: `admin` / `admin123`
- Magazin: `+998901112233` / `store123`
- Magazin: `+998907778899` / `store123`
- Dostavchik: `ali` / `ali123`

## Hozir bor imkoniyatlar

- Admin panel
- Magazin qo'shish, aktiv/blok qilish
- Mahsulot qo'shish, o'zgartirish, o'chirish
- 1000+ mahsulotga tayyor katalog qidiruvi va kategoriya filtri
- Hamma magazinlarga bildirishnoma yuborish
- Zakazlarni ko'rish va status almashtirish
- Parol tiklash so'rovini admin tasdiqlashi
- Magazin panelida zakaz berish
- Mahsulot reytingi, haftalik 100+ ko'rsatkichi, bonus/skidka ko'rsatish
- Magazin lokatsiyasi saqlash
- Dostavchik panelida yetkazmalarni ko'rish va status berish

Ma'lumotlar hozircha browser `localStorage`ida saqlanadi. Keyingi bosqichda backend, PostgreSQL, haqiqiy SMS/Telegram/push bildirishnoma va xarita integratsiyasi qo'shiladi.

## Android Studio

Bu papkada endi Android Studio uchun `WebView` ilova ham bor.

### Ochish

Android Studio ichida shu papkani oching:

```text
C:\Users\EOG\Documents\Codex\2026-04-23-bismillahirohmanirohiym-men-platforma-qilmoqchiman-unda-admin
```

### Run

1. Android Studio `Gradle Sync` tugashini kuting
2. Emulator yoki telefon ulang
3. `app` konfiguratsiyasini tanlang
4. `Run` bosing

Android ilova ichida hozirgi web platforma `file:///android_asset/index.html` orqali ochiladi.

## Flutter

Android va iPhone uchun Flutter varianti:

```text
C:\Users\EOG\Documents\Codex\2026-04-23-bismillahirohmanirohiym-men-platforma-qilmoqchiman-unda-admin\flutter_app
```

Asosiy fayl:

```text
flutter_app\lib\main.dart
```

Flutter o'rnatilgandan keyin:

```bash
cd flutter_app
flutter create .
flutter pub get
flutter run
```

iPhone build uchun macOS kerak bo'ladi.

## Backend

Real server tomoni shu papkada:

```text
backend
```

Ishga tushirish:

```bash
npm run start:api
```

API manzili:

```text
http://localhost:4300
```

Telefon uchun lokal API:

```text
http://192.168.1.5:4300
```

Asosiy hujjatlar:

- `backend/README.md`
- `backend/ARCHITECTURE.md`

PostgreSQL ulash uchun:

```text
backend/.env.example
database/app_state.sql
database/schema.sql
```

`DATABASE_URL` bo'lsa backend avtomatik Postgres rejimiga o'tadi.

Windows local setup:

```text
backend/WINDOWS_POSTGRES_SETUP.md
```

Tayyor fayllar:

```text
backend/.env
scripts/init-postgres.bat
```

Public deploy uchun:

```text
backend/DEPLOY.md
backend/Dockerfile
```

Productionda backend uchun foydali envlar:

```text
API_HOST=0.0.0.0
PUBLIC_BASE_URL=https://api.example.com
CORS_ORIGIN=https://app.example.com
TOKEN_SECRET=change-me-in-production
TOKEN_TTL_HOURS=336
PGLITE=true
PGLITE_DATA_DIR=/data/pglite
```

Deploy uchun tayyor fayllar:

```text
docker-compose.yml
render.yaml
docker-compose.prod.yml
deploy/nginx/b2b-zakaz.conf
deploy/VPS_SETUP.md
```
