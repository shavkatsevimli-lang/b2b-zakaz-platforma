-- B2B Zakaz Platforma
-- PostgreSQL production schema

create extension if not exists "pgcrypto";

create type user_role as enum ('admin', 'store', 'courier');
create type order_status as enum (
  'new',
  'seen',
  'approved',
  'preparing',
  'courier',
  'delivered',
  'canceled'
);
create type bonus_type as enum ('points', 'percent_discount', 'fixed_bonus', 'gift');
create type reset_status as enum ('none', 'requested', 'approved', 'completed');

create table admins (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  login text not null unique,
  password_hash text not null,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table stores (
  id uuid primary key default gen_random_uuid(),
  store_name text not null,
  owner_name text not null,
  phone text not null unique,
  login_enabled boolean not null default false,
  password_hash text,
  first_login_required boolean not null default true,
  reset_status reset_status not null default 'none',
  is_active boolean not null default true,
  points_balance integer not null default 0,
  discount_percent numeric(5,2) not null default 0,
  latitude numeric(10,7),
  longitude numeric(10,7),
  address_text text,
  notes text,
  created_by_admin_id uuid references admins(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table couriers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  login text not null unique,
  password_hash text not null,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id),
  sku text unique,
  product_name text not null,
  description text,
  price_uzs numeric(14,2) not null,
  stock_quantity integer not null default 0,
  weekly_sold integer not null default 0,
  rating_avg numeric(3,2) not null default 0,
  rating_count integer not null default 0,
  bonus_value numeric(14,2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  created_by_admin_id uuid references admins(id),
  send_to_all boolean not null default true,
  created_at timestamptz not null default now()
);

create table notification_reads (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references notifications(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  read_at timestamptz,
  unique (notification_id, store_id)
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id),
  courier_id uuid references couriers(id),
  status order_status not null default 'new',
  total_amount_uzs numeric(14,2) not null default 0,
  total_quantity integer not null default 0,
  notes text,
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id),
  product_name_snapshot text not null,
  unit_price_uzs numeric(14,2) not null,
  quantity integer not null check (quantity > 0),
  line_total_uzs numeric(14,2) not null
);

create table product_ratings (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment_text text,
  created_at timestamptz not null default now(),
  unique (product_id, store_id)
);

create table bonus_rules (
  id uuid primary key default gen_random_uuid(),
  rule_name text not null,
  bonus_kind bonus_type not null,
  required_orders_count integer,
  required_quantity integer,
  required_amount_uzs numeric(14,2),
  reward_points integer,
  reward_discount_percent numeric(5,2),
  reward_fixed_amount_uzs numeric(14,2),
  reward_gift_text text,
  active_from date,
  active_to date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table store_bonus_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  order_id uuid references orders(id) on delete set null,
  bonus_rule_id uuid references bonus_rules(id) on delete set null,
  event_type bonus_type not null,
  points_delta integer not null default 0,
  discount_percent numeric(5,2) not null default 0,
  bonus_amount_uzs numeric(14,2) not null default 0,
  note_text text,
  created_at timestamptz not null default now()
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_role user_role not null,
  actor_id uuid not null,
  entity_name text not null,
  entity_id uuid not null,
  action_name text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_stores_active on stores(is_active);
create index idx_stores_phone on stores(phone);
create index idx_products_category on products(category_id);
create index idx_products_active on products(is_active);
create index idx_orders_store on orders(store_id);
create index idx_orders_courier on orders(courier_id);
create index idx_orders_status on orders(status);
create index idx_notifications_created_at on notifications(created_at desc);
create index idx_store_bonus_events_store on store_bonus_events(store_id);
