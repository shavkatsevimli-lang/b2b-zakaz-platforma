-- Demo seed data

insert into admins (id, full_name, login, password_hash, phone)
values
  ('00000000-0000-0000-0000-000000000001', 'Asosiy admin', 'admin', 'plain:admin123', '+998900000001')
on conflict (id) do nothing;

insert into categories (id, name, slug, sort_order)
values
  ('10000000-0000-0000-0000-000000000001', 'Ichimlik', 'ichimlik', 1),
  ('10000000-0000-0000-0000-000000000002', 'Shirinlik', 'shirinlik', 2),
  ('10000000-0000-0000-0000-000000000003', 'Gigiyena', 'gigiyena', 3),
  ('10000000-0000-0000-0000-000000000004', 'Oziq-ovqat', 'oziq-ovqat', 4),
  ('10000000-0000-0000-0000-000000000005', 'Aksiya', 'aksiya', 5)
on conflict (id) do nothing;

insert into stores (
  id,
  store_name,
  owner_name,
  phone,
  login_enabled,
  password_hash,
  first_login_required,
  reset_status,
  is_active,
  points_balance,
  discount_percent,
  address_text,
  created_by_admin_id
)
values
  (
    '20000000-0000-0000-0000-000000000001',
    'Baraka Market',
    'Jasur',
    '+998901112233',
    true,
    'plain:store123',
    false,
    'none',
    true,
    34,
    3,
    'Toshkent, Chilonzor 12',
    '00000000-0000-0000-0000-000000000001'
  ),
  (
    '20000000-0000-0000-0000-000000000002',
    'Fayz Savdo',
    'Madina',
    '+998907778899',
    true,
    'plain:store123',
    false,
    'none',
    true,
    82,
    5,
    'Samarqand, Registon kochasi',
    '00000000-0000-0000-0000-000000000001'
  )
on conflict (id) do nothing;

insert into couriers (id, full_name, login, password_hash, phone)
values
  (
    '30000000-0000-0000-0000-000000000001',
    'Ali dostavchik',
    'ali',
    'plain:ali123',
    '+998933334455'
  )
on conflict (id) do nothing;

insert into products (
  id,
  category_id,
  sku,
  product_name,
  price_uzs,
  stock_quantity,
  weekly_sold,
  rating_avg,
  rating_count,
  bonus_value,
  is_active
)
values
  (
    '40000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    'COLA15',
    'Cola 1.5L',
    12000,
    500,
    128,
    4.80,
    120,
    8,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000001',
    'FANTA15',
    'Fanta 1.5L',
    11500,
    500,
    96,
    4.70,
    98,
    6,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000003',
    '10000000-0000-0000-0000-000000000002',
    'BATON01',
    'Baton shokolad',
    4500,
    700,
    160,
    4.90,
    200,
    12,
    true
  )
on conflict (id) do nothing;

insert into notifications (id, title, body, created_by_admin_id)
values
  (
    '50000000-0000-0000-0000-000000000001',
    'Bugungi zakaz oynasi ochiq',
    'Kerakli tovarlarni belgilang, kechki dostavkaga ulguramiz.',
    '00000000-0000-0000-0000-000000000001'
  )
on conflict (id) do nothing;

insert into bonus_rules (
  id,
  rule_name,
  bonus_kind,
  required_quantity,
  reward_discount_percent,
  is_active
)
values
  (
    '60000000-0000-0000-0000-000000000001',
    '100 dona zakaz bonus skidka',
    'percent_discount',
    100,
    7,
    true
  )
on conflict (id) do nothing;
