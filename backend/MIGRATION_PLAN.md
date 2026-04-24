# JSON dan PostgreSQL ga o'tish rejasi

## 1-bosqich

- Hozirgi endpointlarni saqlab qolish
- `db.json` o'rniga repository qatlam kiritish
- Har endpoint repository orqali o'qisin

## 2-bosqich

- Auth:
  - plain passwordni hashga o'tkazish
  - access token
  - refresh token

## 3-bosqich

- Orders:
  - `orders`
  - `order_items`
  - transaction
  - stock update atomik bo'lishi

## 4-bosqich

- Bonus engine:
  - `bonus_rules`
  - `store_bonus_events`
  - weekly leaderboard query

## 5-bosqich

- Notifications:
  - push token table
  - per-store read tracking
  - background delivery worker

## 6-bosqich

- Geo:
  - store latitude/longitude
  - courier assignment
  - route optimization
