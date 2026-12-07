-- ============================================================
-- MarketMate AI - Row Level Security Policies
-- ============================================================

-- Helper: is the current user the owner of the given business?
create or replace function public.is_business_owner(bid uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.businesses b
    where b.id = bid and b.owner_id = auth.uid()
  );
$$;
revoke all on function public.is_business_owner(uuid) from public;
grant execute on function public.is_business_owner(uuid) to authenticated;

-- Helper: does the current user own the given order (via customer link)?
create or replace function public.owns_order(oid uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1
    from public.orders o
    join public.customers c on c.id = o.customer_id
    where o.id = oid and c.auth_user_id = auth.uid()
  );
$$;
revoke all on function public.owns_order(uuid) from public;
grant execute on function public.owns_order(uuid) to authenticated;

-- ============================================================
-- PROFILES
-- ============================================================
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (id = auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (id = auth.uid());

-- ============================================================
-- BUSINESSES
-- ============================================================
alter table public.businesses enable row level security;

drop policy if exists "businesses_select_owner" on public.businesses;
create policy "businesses_select_owner" on public.businesses
  for select using (owner_id = auth.uid());

drop policy if exists "businesses_insert_owner" on public.businesses;
create policy "businesses_insert_owner" on public.businesses
  for insert with check (owner_id = auth.uid());

drop policy if exists "businesses_update_owner" on public.businesses;
create policy "businesses_update_owner" on public.businesses
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "businesses_delete_owner" on public.businesses;
create policy "businesses_delete_owner" on public.businesses
  for delete using (owner_id = auth.uid());

-- ============================================================
-- PRODUCT CATEGORIES
-- ============================================================
alter table public.product_categories enable row level security;

drop policy if exists "categories_all_owner" on public.product_categories;
create policy "categories_all_owner" on public.product_categories
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- PRODUCTS (owner only; public read via storefront view)
-- ============================================================
alter table public.products enable row level security;

drop policy if exists "products_all_owner" on public.products;
create policy "products_all_owner" on public.products
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- CUSTOMERS
-- ============================================================
alter table public.customers enable row level security;

drop policy if exists "customers_owner_all" on public.customers;
create policy "customers_owner_all" on public.customers
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

drop policy if exists "customers_select_self" on public.customers;
create policy "customers_select_self" on public.customers
  for select using (auth_user_id = auth.uid());

drop policy if exists "customers_upsert_self" on public.customers;
create policy "customers_upsert_self" on public.customers
  for insert with check (auth_user_id = auth.uid());

drop policy if exists "customers_update_self" on public.customers;
create policy "customers_update_self" on public.customers
  for update using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());

-- ============================================================
-- ORDERS
-- ============================================================
alter table public.orders enable row level security;

drop policy if exists "orders_owner_all" on public.orders;
create policy "orders_owner_all" on public.orders
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

drop policy if exists "orders_select_own" on public.orders;
create policy "orders_select_own" on public.orders
  for select using (
    exists (
      select 1 from public.customers c
      where c.id = orders.customer_id and c.auth_user_id = auth.uid()
    )
  );

-- ============================================================
-- ORDER ITEMS
-- ============================================================
alter table public.order_items enable row level security;

drop policy if exists "order_items_owner_all" on public.order_items;
create policy "order_items_owner_all" on public.order_items
  for all using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and public.is_business_owner(o.business_id)
    )
  )
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and public.is_business_owner(o.business_id)
    )
  );

drop policy if exists "order_items_select_own" on public.order_items;
create policy "order_items_select_own" on public.order_items
  for select using (public.owns_order(order_id));

-- ============================================================
-- CAMPAIGNS
-- ============================================================
alter table public.campaigns enable row level security;

drop policy if exists "campaigns_all_owner" on public.campaigns;
create policy "campaigns_all_owner" on public.campaigns
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- CAMPAIGN PERFORMANCE
-- ============================================================
alter table public.campaign_performance enable row level security;

drop policy if exists "campaign_perf_all_owner" on public.campaign_performance;
create policy "campaign_perf_all_owner" on public.campaign_performance
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- MARKETING CONTENTS
-- ============================================================
alter table public.marketing_contents enable row level security;

drop policy if exists "marketing_all_owner" on public.marketing_contents;
create policy "marketing_all_owner" on public.marketing_contents
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- CUSTOMER SEGMENTS
-- ============================================================
alter table public.customer_segments enable row level security;

drop policy if exists "segments_all_owner" on public.customer_segments;
create policy "segments_all_owner" on public.customer_segments
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- LOYALTY TRANSACTIONS
-- ============================================================
alter table public.loyalty_transactions enable row level security;

drop policy if exists "loyalty_all_owner" on public.loyalty_transactions;
create policy "loyalty_all_owner" on public.loyalty_transactions
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- REFERRALS
-- ============================================================
alter table public.referrals enable row level security;

drop policy if exists "referrals_all_owner" on public.referrals;
create policy "referrals_all_owner" on public.referrals
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- PRODUCT REVIEWS
-- ============================================================
alter table public.product_reviews enable row level security;

drop policy if exists "reviews_owner_all" on public.product_reviews;
create policy "reviews_owner_all" on public.product_reviews
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

drop policy if exists "reviews_public_approved" on public.product_reviews;
create policy "reviews_public_approved" on public.product_reviews
  for select using (status = 'Approved');

drop policy if exists "reviews_insert_customer" on public.product_reviews;
create policy "reviews_insert_customer" on public.product_reviews
  for insert with check (
    customer_id is null or exists (
      select 1 from public.customers c
      where c.id = product_reviews.customer_id and c.auth_user_id = auth.uid()
    )
  );

-- ============================================================
-- INVENTORY TRANSACTIONS
-- ============================================================
alter table public.inventory_transactions enable row level security;

drop policy if exists "inventory_all_owner" on public.inventory_transactions;
create policy "inventory_all_owner" on public.inventory_transactions
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- PRODUCT BUNDLES
-- ============================================================
alter table public.product_bundles enable row level security;

drop policy if exists "bundles_all_owner" on public.product_bundles;
create policy "bundles_all_owner" on public.product_bundles
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- BUNDLE ITEMS (owner via bundle)
-- ============================================================
alter table public.bundle_items enable row level security;

drop policy if exists "bundle_items_all_owner" on public.bundle_items;
create policy "bundle_items_all_owner" on public.bundle_items
  for all using (
    exists (
      select 1 from public.product_bundles pb
      where pb.id = bundle_items.bundle_id and public.is_business_owner(pb.business_id)
    )
  )
  with check (
    exists (
      select 1 from public.product_bundles pb
      where pb.id = bundle_items.bundle_id and public.is_business_owner(pb.business_id)
    )
  );

-- ============================================================
-- AI RECOMMENDATIONS
-- ============================================================
alter table public.ai_recommendations enable row level security;

drop policy if exists "ai_reco_all_owner" on public.ai_recommendations;
create policy "ai_reco_all_owner" on public.ai_recommendations
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- BUSINESS EXPENSES
-- ============================================================
alter table public.business_expenses enable row level security;

drop policy if exists "expenses_all_owner" on public.business_expenses;
create policy "expenses_all_owner" on public.business_expenses
  for all using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
alter table public.notifications enable row level security;

drop policy if exists "notifications_owner_all" on public.notifications;
create policy "notifications_owner_all" on public.notifications
  for all using (
    business_id is null or public.is_business_owner(business_id) or user_id = auth.uid()
  )
  with check (
    business_id is null or public.is_business_owner(business_id) or user_id = auth.uid()
  );

-- ============================================================
-- STOREFRONT VIEW (public, safe columns only)
-- ============================================================
create or replace view public.storefront_products
with (security_invoker = off) as
select
  p.id,
  p.business_id,
  b.name as business_name,
  p.category_id,
  c.name as category_name,
  p.name,
  p.short_description,
  p.description,
  p.price,
  p.stock,
  p.image_url,
  p.images,
  p.weight,
  p.tags,
  p.is_available,
  p.created_at
from public.products p
join public.businesses b on b.id = p.business_id
left join public.product_categories c on c.id = p.category_id
where p.is_available = true
  and p.is_published = true
  and b.is_active = true;

grant select on public.storefront_products to anon, authenticated;

-- Approved reviews view for storefront
create or replace view public.storefront_reviews
with (security_invoker = off) as
select
  r.id,
  r.product_id,
  r.rating,
  r.title,
  r.comment,
  r.created_at,
  coalesce(c.name, 'Customer') as customer_name
from public.product_reviews r
left join public.customers c on c.id = r.customer_id
where r.status = 'Approved';

grant select on public.storefront_reviews to anon, authenticated;

-- ============================================================
-- ENABLE REALTIME (optional, for live dashboards)
-- ============================================================
do $$
declare
  t text;
begin
  foreach t in array array['orders','notifications','products'] loop
    execute format('alter publication supabase_realtime add table public.%I;', t);
  end loop;
exception
  when duplicate_object or undefined_object then null;
end $$;
