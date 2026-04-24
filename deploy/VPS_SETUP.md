# VPS Production Setup

Bu yo'l eng mukammal variant: VPS + Docker + PostgreSQL + nginx + HTTPS.

## Siz menga keyin beradigan ma'lumotlar

1. VPS IP
2. SSH user
3. Domain yoki subdomain
4. Domain qaysi hostga qaraganini

Masalan:

```text
IP: 203.0.113.10
SSH user: root
API domain: api.sizningdomeningiz.uz
```

## Server tayyorlash

Ubuntu 22.04 yoki 24.04 tavsiya qilinadi.

Kerak bo'ladigan paketlar:

```bash
apt update
apt install -y docker.io docker-compose-plugin nginx certbot python3-certbot-nginx
systemctl enable --now docker
systemctl enable --now nginx
```

## Loyiha fayllari

Production uchun asosiy fayllar:

- `backend/.env.production.example`
- `docker-compose.prod.yml`
- `deploy/nginx/b2b-zakaz.conf`

## Production env

`backend/.env.production` yaratiladi:

```text
API_HOST=0.0.0.0
API_PORT=4300
PUBLIC_BASE_URL=https://api.example.com
CORS_ORIGIN=https://app.example.com,https://admin.example.com
TOKEN_SECRET=replace-with-long-random-secret
TOKEN_TTL_HOURS=336
DATABASE_URL=postgresql://b2b_user:strong_password@postgres:5432/b2b_zakaz
PG_SSL=false
PGLITE=false
PGLITE_DATA_DIR=/data/pglite
```

## Docker compose

Serverda:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

API container faqat lokal `127.0.0.1:4300` ga ochiladi. Tashqi trafikni nginx oladi.

## nginx

`deploy/nginx/b2b-zakaz.conf` ichida:

- `api.example.com` ni sizning real domeningizga almashtirasiz

Keyin serverda:

```bash
cp deploy/nginx/b2b-zakaz.conf /etc/nginx/sites-available/b2b-zakaz
ln -s /etc/nginx/sites-available/b2b-zakaz /etc/nginx/sites-enabled/b2b-zakaz
nginx -t
systemctl reload nginx
```

## HTTPS

Domain DNS VPS IP ga qaraganidan keyin:

```bash
certbot --nginx -d api.example.com
```

## Tekshirish

```text
https://api.example.com/api/health
```

## App ulash

Public server tayyor bo'lgach:

- `config.js` ichida `publicApiUrl`
- yoki app ichida API settings

ga real domain yoziladi:

```text
https://api.example.com
```

