# Public Deploy

Bu backendni endi public serverga chiqarish mumkin. Shunda telefonlarda kompyuter IP yozmasdan ishlatamiz.

## Variantlar

1. VPS + Docker
2. Render / Railway / Fly.io kabi platforma
3. Keyinroq PostgreSQL alohida ulash

## Production-ready fayllar

- `backend/.env.production.example`
- `docker-compose.prod.yml`
- `deploy/nginx/b2b-zakaz.conf`
- `deploy/VPS_SETUP.md`

## Minimal production env

`.env` yoki platforma environment variables ichiga:

```text
API_HOST=0.0.0.0
API_PORT=4300
PUBLIC_BASE_URL=https://api.example.com
CORS_ORIGIN=https://app.example.com,https://admin.example.com
TOKEN_SECRET=strong-random-secret
TOKEN_TTL_HOURS=336
PGLITE=true
PGLITE_DATA_DIR=/data/pglite
```

Hozir production uchun eng osoni `PGLITE` bilan boshlash. Keyin `DATABASE_URL` berib haqiqiy PostgreSQL ga o'tamiz.

Mukammal VPS variantida `PGLITE` emas, `PostgreSQL` ishlatamiz.

## Docker build

Repo root ichida:

```bash
docker build -f backend/Dockerfile -t b2b-zakaz-api .
```

## Docker run

```bash
docker run -d ^
  --name b2b-zakaz-api ^
  -p 4300:4300 ^
  -e PUBLIC_BASE_URL=https://api.example.com ^
  -e CORS_ORIGIN=https://app.example.com ^
  -e TOKEN_SECRET=strong-random-secret ^
  -v b2b_zakaz_data:/data ^
  b2b-zakaz-api
```

Windows PowerShell bir qatorda:

```powershell
docker run -d --name b2b-zakaz-api -p 4300:4300 -e PUBLIC_BASE_URL=https://api.example.com -e CORS_ORIGIN=https://app.example.com -e TOKEN_SECRET=strong-random-secret -v b2b_zakaz_data:/data b2b-zakaz-api
```

## Docker Compose

Repo root ichida tayyor fayl bor:

```text
docker-compose.yml
```

Ishga tushirish:

```bash
docker compose up -d --build
```

## Render

Repo root ichida tayyor fayl bor:

```text
render.yaml
```

Render'da repo ulansa shu fayl asosida web service ochish oson bo'ladi.

## VPS

VPS uchun alohida step-by-step:

```text
deploy/VPS_SETUP.md
```

## Tekshirish

Public server ishga tushgach:

```text
https://api.example.com/api/health
```

Javobda `status: ok` va `storage` ko'rinadi.

## Android / Flutter ulash

App ichidagi API manzilini:

```text
https://api.example.com
```

ga almashtirasiz.

## Keyingi production qadamlar

1. Domain ulash
2. HTTPS sertifikat
3. Reverse proxy (`nginx` yoki platforma built-in TLS)
4. Albatta backup
5. Keyin `DATABASE_URL` bilan PostgreSQL
