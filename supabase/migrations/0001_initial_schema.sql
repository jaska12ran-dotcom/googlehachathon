-- ============================================================
-- MarketMate AI - Initial Database Schema
-- Supabase PostgreSQL
-- ============================================================

-- Extension
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ============================================================
-- 1. PROFILES (linked to Supabase Auth users)
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  phone text,
  preferred_language text default 'English',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================
-- 2. BUSINESSES
-- ============================================================
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text,
  category text,
  location text,
  contact_number text,
  email text,
  logo_url text,
  website text,
  social_instagram text,
  social_facebook text,
  social_whatsapp text,
  target_customer_group text,
  marketing_language text default 'English',
  currency text default 'INR',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_businesses_owner on public.businesses(owner_id);

-- ============================================================
-- 3. PRODUCT CATEGORIES
-- ============================================================
create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, name)
);

create index if not exists idx_categories_business on public.product_categories(business_id);

-- ============================================================
-- 4. PRODUCTS
-- ============================================================
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category_id uuid references public.product_categories(id) on delete set null,
  name text not null,
  description text,
  short_description text,
  price numeric(12,2) not null check (price >= 0),
  production_cost numeric(12,2) not null default 0 check (production_cost >= 0),
  packaging_cost numeric(12,2) not null default 0 check (packaging_cost >= 0),
  delivery_cost numeric(12,2) not null default 0 check (delivery_cost >= 0),
  stock integer not null default 0 check (stock >= 0),
  low_stock_threshold integer not null default 5,
  image_url text,
  images jsonb default '[]'::jsonb,
  ingredients text,
  additional_info text,
  manufacturing_date date,
  expiry_date date,
  weight text,
  is_available boolean not null default true,
  is_published boolean not null default false,
  tags text[] default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_business on public.products(business_id);
create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_available on public.products(is_available);

-- ============================================================
-- 5. CUSTOMERS
-- ============================================================
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text,
  phone text,
  address text,
  city text,
  notes text,
  tags text[] default '{}',
  marketing_consent boolean not null default false,
  loyalty_points integer not null default 0,
  loyalty_level text not null default 'Bronze',
  total_spent numeric(12,2) not null default 0,
  total_orders integer not null default 0,
  first_order_at timestamptz,
  last_order_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_business on public.customers(business_id);
create index if not exists idx_customers_auth on public.customers(auth_user_id);
create index if not exists idx_customers_email on public.customers(business_id, email);
create index if not exists idx_customers_phone on public.customers(business_id, phone);

-- ============================================================
-- 6. ORDERS
-- ============================================================
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  status text not null default 'Pending'
    check (status in ('Pending','Confirmed','Preparing','Shipped','Delivered','Cancelled')),
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  delivery_fee numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  points_earned integer not null default 0,
  points_redeemed integer not null default 0,
  payment_method text default 'COD',
  payment_status text not null default 'Pending'
    check (payment_status in ('Pending','Paid','Refunded','Failed')),
  payment_reference text,
  delivery_address text,
  delivery_city text,
  delivery_phone text,
  customer_name text,
  customer_email text,
  notes text,
  cancelled_reason text,
  placed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_business on public.orders(business_id);
create index if not exists idx_orders_customer on public.orders(customer_id);
create index if not exists idx_orders_status on public.orders(business_id, status);
create index if not exists idx_orders_placed on public.orders(placed_at);

-- ============================================================
-- 7. ORDER ITEMS
-- ============================================================
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost numeric(12,2) not null default 0,
  line_total numeric(12,2) not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_order_items_product on public.order_items(product_id);

-- ============================================================
-- 8. CAMPAIGNS
-- ============================================================
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  objective text,
  target_audience text,
  budget numeric(12,2),
  duration_days integer,
  channel text,
  status text not null default 'Draft'
    check (status in ('Draft','Active','Paused','Completed','Cancelled')),
  start_date date,
  end_date date,
  schedule jsonb default '{}'::jsonb,
  strategy jsonb default '{}'::jsonb,
  content jsonb default '{}'::jsonb,
  metrics jsonb default '{}'::jsonb,
  ai_generated boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_campaigns_business on public.campaigns(business_id);
create index if not exists idx_campaigns_status on public.campaigns(business_id, status);

-- ============================================================
-- 9. CAMPAIGN PERFORMANCE
-- ============================================================
create table if not exists public.campaign_performance (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  date date not null default current_date,
  impressions integer default 0,
  reach integer default 0,
  clicks integer default 0,
  conversions integer default 0,
  revenue numeric(12,2) default 0,
  spend numeric(12,2) default 0,
  created_at timestamptz not null default now(),
  unique (campaign_id, date)
);

create index if not exists idx_campaign_perf_campaign on public.campaign_performance(campaign_id);
create index if not exists idx_campaign_perf_business on public.campaign_performance(business_id, date);

-- ============================================================
-- 10. MARKETING CONTENTS
-- ============================================================
create table if not exists public.marketing_contents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  content_type text not null,
  tone text,
  title text,
  content jsonb not null default '{}'::jsonb,
  source text default 'ai',
  is_approved boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_marketing_business on public.marketing_contents(business_id);
create index if not exists idx_marketing_product on public.marketing_contents(product_id);

-- ============================================================
-- 11. CUSTOMER SEGMENTS
-- ============================================================
create table if not exists public.customer_segments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  segment_type text,
  criteria jsonb default '{}'::jsonb,
  customer_ids uuid[] default '{}',
  customer_count integer default 0,
  suggestions text,
  ai_generated boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_segments_business on public.customer_segments(business_id);

-- ============================================================
-- 12. LOYALTY TRANSACTIONS
-- ============================================================
create table if not exists public.loyalty_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  points integer not null,
  type text not null check (type in ('earned','redeemed','bonus','referral','adjustment')),
  balance_after integer,
  description text,
  created_at timestamptz not null default now()
);

create index if not exists idx_loyalty_customer on public.loyalty_transactions(customer_id);
create index if not exists idx_loyalty_business on public.loyalty_transactions(business_id);

-- ============================================================
-- 13. REFERRALS
-- ============================================================
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null,
  referrer_customer_id uuid references public.customers(id) on delete cascade,
  referred_customer_id uuid references public.customers(id) on delete set null,
  status text not null default 'Pending'
    check (status in ('Pending','Completed','Rejected')),
  reward_points integer default 0,
  reward_amount numeric(12,2) default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, code)
);

create index if not exists idx_referrals_business on public.referrals(business_id);
create index if not exists idx_referrals_code on public.referrals(code);
create unique index if not exists idx_referrals_referred_unique
  on public.referrals(referred_customer_id) where referred_customer_id is not null;

-- ============================================================
-- 14. PRODUCT REVIEWS
-- ============================================================
create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  title text,
  comment text,
  status text not null default 'Pending'
    check (status in ('Pending','Approved','Rejected')),
  is_verified_purchase boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reviews_product on public.product_reviews(product_id);
create index if not exists idx_reviews_business on public.product_reviews(business_id);
create index if not exists idx_reviews_status on public.product_reviews(business_id, status);

-- ============================================================
-- 15. INVENTORY TRANSACTIONS
-- ============================================================
create table if not exists public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  change integer not null,
  type text not null check (type in ('purchase','sale','adjustment','return','waste','restock')),
  stock_after integer,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_product on public.inventory_transactions(product_id);
create index if not exists idx_inventory_business on public.inventory_transactions(business_id);

-- ============================================================
-- 16. PRODUCT BUNDLES
-- ============================================================
create table if not exists public.product_bundles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  bundle_type text check (bundle_type in ('family','festival','bestseller','budget','premium','bogo','subscription')),
  original_price numeric(12,2) not null default 0,
  bundle_price numeric(12,2) not null default 0,
  total_cost numeric(12,2) not null default 0,
  discount_percent numeric(5,2) not null default 0,
  estimated_profit numeric(12,2) not null default 0,
  profit_margin numeric(5,2) not null default 0,
  status text not null default 'Suggested'
    check (status in ('Suggested','Approved','Rejected','Active','Inactive')),
  ai_generated boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bundles_business on public.product_bundles(business_id);

-- ============================================================
-- 17. BUNDLE ITEMS
-- ============================================================
create table if not exists public.bundle_items (
  id uuid primary key default gen_random_uuid(),
  bundle_id uuid not null references public.product_bundles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(),
  unique (bundle_id, product_id)
);

create index if not exists idx_bundle_items_bundle on public.bundle_items(bundle_id);

-- ============================================================
-- 18. AI RECOMMENDATIONS
-- ============================================================
create table if not exists public.ai_recommendations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  data jsonb default '{}'::jsonb,
  priority text default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'new'
    check (status in ('new','accepted','dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_reco_business on public.ai_recommendations(business_id);

-- ============================================================
-- 19. BUSINESS EXPENSES
-- ============================================================
create table if not exists public.business_expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category text not null,
  amount numeric(12,2) not null check (amount >= 0),
  description text,
  expense_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_expenses_business on public.business_expenses(business_id);

-- ============================================================
-- 20. NOTIFICATIONS
-- ============================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  title text not null,
  message text,
  type text default 'info' check (type in ('info','success','warning','error')),
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_business on public.notifications(business_id);
create index if not exists idx_notifications_user on public.notifications(user_id);

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Apply trigger to tables with updated_at
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles','businesses','product_categories','products','customers','orders',
    'campaigns','marketing_contents','customer_segments','referrals','product_reviews',
    'product_bundles','ai_recommendations','business_expenses'
  ] loop
    execute format(
      'drop trigger if exists trg_%s_updated_at on public.%I;
       create trigger trg_%s_updated_at before update on public.%I
       for each row execute function public.set_updated_at();',
      t, t, t, t
    );
  end loop;
end $$;

-- ============================================================
-- ORDER NUMBER FUNCTION
-- ============================================================
create or replace function public.generate_order_number()
returns trigger as $$
begin
  if new.order_number is null or new.order_number = '' then
    new.order_number := 'MM-' || to_char(now(), 'YYMMDD') || '-' ||
                        upper(substring(md5(gen_random_uuid()::text) for 6));
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_orders_number on public.orders;
create trigger trg_orders_number before insert on public.orders
for each row execute function public.generate_order_number();
