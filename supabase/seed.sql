-- ============================================================
-- MarketMate AI - Seed Data (Demo Business)
-- Demo login: owner@marketmate.test / password123
-- ============================================================

-- Create demo auth user if not exists
do $$
declare
  demo_id uuid;
begin
  select id into demo_id from auth.users where email = 'owner@marketmate.test';

  if demo_id is null then
    demo_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      demo_id, 'authenticated', 'authenticated',
      'owner@marketmate.test', crypt('password123', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}',
      '{"full_name":"Priya Sharma"}',
      now(), now()
    );
  end if;

  -- Profile
  insert into public.profiles (id, full_name, phone, preferred_language)
  values (demo_id, 'Priya Sharma', '+91 98765 43210', 'English')
  on conflict (id) do nothing;

  -- Business
  insert into public.businesses (
    id, owner_id, name, description, category, location,
    contact_number, email, social_instagram, social_facebook,
    social_whatsapp, target_customer_group, marketing_language
  ) values (
    '11111111-1111-1111-1111-111111111111',
    demo_id,
    'Sharma''s Homemade Kitchen',
    'Authentic homemade pickles, spices and traditional snacks made with age-old family recipes from Andhra. No preservatives, no artificial colours — just pure homemade taste.',
    'Homemade Food & Snacks',
    'Hyderabad, Telangana',
    '+91 98765 43210',
    'hello@sharmaskitchen.in',
    'https://instagram.com/sharmaskitchen',
    'https://facebook.com/sharmaskitchen',
    'https://wa.me/919876543210',
    'Health-conscious families, working professionals, NRIs',
    'English'
  )
  on conflict (id) do nothing;

  -- Categories
  insert into public.product_categories (id, business_id, name) values
    ('22222222-2222-2222-2222-222222222221', '11111111-1111-1111-1111-111111111111', 'Pickles'),
    ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Spice Powders'),
    ('22222222-2222-2222-2222-222222222223', '11111111-1111-1111-1111-111111111111', 'Snacks'),
    ('22222222-2222-2222-2222-222222222224', '11111111-1111-1111-1111-111111111111', 'Sweets')
  on conflict do nothing;

  -- Products
  insert into public.products (
    id, business_id, category_id, name, description, short_description,
    price, production_cost, packaging_cost, delivery_cost, stock,
    low_stock_threshold, image_url, ingredients, additional_info,
    weight, is_available, is_published, tags
  ) values
  ('33333333-3333-3333-3333-333333333301','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222221',
   'Avakaya Mango Pickle',
   'Traditional Andhra avakaya made with raw mango, ground mustard powder, chilli powder and cold-pressed sesame oil. Sun-matured for 7 days for authentic tangy taste.',
   'Spicy raw mango pickle with mustard kick',
   299.00, 145.00, 22.00, 40.00, 48, 10, null,
   'Raw mango, mustard powder, red chilli powder, sesame oil, salt, fenugreek',
   'Store in a cool dry place. Use a dry spoon. Consume within 6 months of opening.',
   '400 g', true, true, array['veg','pickle','andhra','spicy']),

  ('33333333-3333-3333-3333-333333333302','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222221',
   'Gongura Pickle',
   'Sorrel leaf pickle with a perfect sweet-sour-spicy balance. Made from fresh gongura leaves and hand-ground spices.',
   'Tangy sorrel leaf pickle',
   279.00, 130.00, 22.00, 40.00, 4, 8, null,
   'Gongura leaves, sesame oil, mustard, red chilli, garlic, salt',
   'Refrigerate after opening. Consume within 3 months.',
   '350 g', true, true, array['veg','pickle','andhra']),

  ('33333333-3333-3333-3333-333333333303','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',
   'Homemade Sambar Powder',
   'Freshly roasted and stone-ground sambar powder. Aromatic blend of coriander, chillies, pepper, lentils and fenugreek.',
   'Freshly ground sambar powder',
   199.00, 82.00, 18.00, 35.00, 65, 10, null,
   'Coriander seeds, dried chillies, black pepper, cumin, fenugreek, turdal, chana dal, curry leaves',
   'Airtight container away from sunlight. Best within 4 months.',
   '250 g', true, true, array['veg','spice','powder']),

  ('33333333-3333-3333-3333-333333333304','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',
   'Gunpowder Podi (Milagai Podi)',
   'Crispy roasted lentil and chilli podi — the classic idli/dosa accompaniment. Stone ground in small batches.',
   'Spicy lentil podi for idli & dosa',
   179.00, 70.00, 18.00, 35.00, 3, 8, null,
   'Urad dal, chana dal, dried red chillies, sesame oil, asafoetida, salt',
   'Best paired with hot rice and sesame oil.',
   '200 g', true, true, array['veg','spice','podi']),

  ('33333333-3333-3333-3333-333333333305','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222223',
   'Murukku (Chakli)',
   'Hand-pressed, deep-fried rice and urad dal spirals. Crunchy, lightly peppery and utterly addictive.',
   'Crispy hand-pressed chakli',
   149.00, 58.00, 15.00, 35.00, 40, 10, null,
   'Rice flour, urad dal flour, sesame seeds, butter, chilli powder, asafoetida, salt',
   'Store in an airtight tin. Stays crisp for 15 days.',
   '250 g', true, true, array['veg','snack','crunchy']),

  ('33333333-3333-3333-3333-333333333306','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222224',
   'Boondi Ladoo',
   'Melt-in-mouth festive ladoos made from gram flour pearls soaked in sugar syrup and cardamom.',
   'Festive boondi ladoo box',
   399.00, 210.00, 35.00, 45.00, 25, 5, null,
   'Gram flour, sugar, ghee, cardamom, saffron, edible camphor',
   'Best consumed within 10 days. Refrigerate in humid weather.',
   '500 g (12 pcs)', true, true, array['veg','sweet','festive']),

  ('33333333-3333-3333-3333-333333333307','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222223',
   'Mixture (Homemade Chivda)',
   'Light, crunchy mixture with sev, peanuts, curry leaves and roasted lentils. Made fresh every week.',
   'Crunchy homemade mixture',
   169.00, 66.00, 15.00, 35.00, 0, 10, null,
   'Sev, peanuts, roasted chana dal, curry leaves, chilli, turmeric, oil',
   'Airtight storage. Best within 20 days.',
   '300 g', true, false, array['veg','snack','crunchy']),

  ('33333333-3333-3333-3333-333333333308','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222224',
   'Mysore Pak',
   'Rich, ghee-laden Mysore pak with a melt-in-mouth texture. Cut into generous pieces.',
   'Ghee Mysore pak',
   449.00, 240.00, 35.00, 45.00, 18, 5, null,
   'Gram flour, sugar, ghee',
   'Consume within 7 days. Store cool and dry.',
   '500 g', true, true, array['veg','sweet','festive'])
  on conflict (id) do nothing;

  -- Customers
  insert into public.customers (
    id, business_id, name, email, phone, city, marketing_consent,
    loyalty_points, loyalty_level, total_spent, total_orders,
    first_order_at, last_order_at, tags
  ) values
  ('44444444-4444-4444-4444-444444444401','11111111-1111-1111-1111-111111111111','Ananya Reddy','ananya@example.com','+91 90000 11111','Hyderabad',true,480,'Gold',4250,6, now() - interval '120 days', now() - interval '5 days', array['pickle-lover','repeat']),
  ('44444444-4444-4444-4444-444444444402','11111111-1111-1111-1111-111111111111','Rahul Verma','rahul@example.com','+91 90000 22222','Bangalore',true,150,'Silver',1450,3, now() - interval '70 days', now() - interval '20 days', array['spice']),
  ('44444444-4444-4444-4444-444444444403','11111111-1111-1111-1111-111111111111','Meera Iyer','meera@example.com','+91 90000 33333','Chennai',true,720,'Gold',6800,9, now() - interval '200 days', now() - interval '2 days', array['sweets','high-value']),
  ('44444444-4444-4444-4444-444444444404','11111111-1111-1111-1111-111111111111','Karan Patel','karan@example.com','+91 90000 44444','Ahmedabad',false,0,'Bronze',0,0, null, null, array[]),
  ('44444444-4444-4444-4444-444444444405','11111111-1111-1111-1111-111111111111','Sneha Nair','sneha@example.com','+91 90000 55555','Kochi',true,60,'Bronze',560,1, now() - interval '160 days', now() - interval '150 days', array['inactive'])
  on conflict (id) do nothing;

  -- Orders + items (spread over ~6 months)
  insert into public.orders (
    id, order_number, business_id, customer_id, status,
    subtotal, discount, delivery_fee, total, points_earned,
    payment_method, payment_status, delivery_address, delivery_city,
    customer_name, customer_email, delivery_phone, placed_at
  ) values
  ('55555555-5555-5555-5555-555555555501','MM-250601-A1B2C3','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','Delivered',877.00,0.00,40.00,917.00,87,'UPI','Paid','12-3-45 Banjara Hills','Hyderabad','Ananya Reddy','ananya@example.com','+91 90000 11111', now() - interval '150 days'),
  ('55555555-5555-5555-5555-555555555502','MM-250612-D4E5F6','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','Delivered',847.00,50.00,0.00,797.00,79,'COD','Paid','44 Anna Nagar','Chennai','Meera Iyer','meera@example.com','+91 90000 33333', now() - interval '138 days'),
  ('55555555-5555-5555-5555-555555555503','MM-250701-G7H8I9','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','Delivered',578.00,0.00,40.00,618.00,57,'UPI','Paid','12-3-45 Banjara Hills','Hyderabad','Ananya Reddy','ananya@example.com','+91 90000 11111', now() - interval '120 days'),
  ('55555555-5555-5555-5555-555555555504','MM-250718-J1K2L3','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444402','Delivered',477.00,0.00,40.00,517.00,47,'UPI','Paid','22 Koramangala','Bangalore','Rahul Verma','rahul@example.com','+91 90000 22222', now() - interval '103 days'),
  ('55555555-5555-5555-5555-555555555505','MM-250805-M4N5O6','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','Delivered',1146.00,100.00,0.00,1046.00,104,'UPI','Paid','44 Anna Nagar','Chennai','Meera Iyer','meera@example.com','+91 90000 33333', now() - interval '86 days'),
  ('55555555-5555-5555-5555-555555555506','MM-250821-P7Q8R9','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','Delivered',847.00,0.00,0.00,847.00,84,'COD','Paid','12-3-45 Banjara Hills','Hyderabad','Ananya Reddy','ananya@example.com','+91 90000 11111', now() - interval '70 days'),
  ('55555555-5555-5555-5555-555555555507','MM-250902-S1T2U3','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444402','Delivered',648.00,0.00,40.00,688.00,64,'UPI','Paid','22 Koramangala','Bangalore','Rahul Verma','rahul@example.com','+91 90000 22222', now() - interval '58 days'),
  ('55555555-5555-5555-5555-555555555508','MM-250915-V4W5X6','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','Delivered',978.00,0.00,0.00,978.00,97,'UPI','Paid','44 Anna Nagar','Chennai','Meera Iyer','meera@example.com','+91 90000 33333', now() - interval '45 days'),
  ('55555555-5555-5555-5555-555555555509','MM-250928-Y7Z8A9','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','Delivered',1047.00,0.00,0.00,1047.00,104,'UPI','Paid','12-3-45 Banjara Hills','Hyderabad','Ananya Reddy','ananya@example.com','+91 90000 11111', now() - interval '32 days'),
  ('55555555-5555-5555-5555-555555555510','MM-251005-B1C2D3','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','Delivered',1247.00,150.00,0.00,1097.00,109,'UPI','Paid','44 Anna Nagar','Chennai','Meera Iyer','meera@example.com','+91 90000 33333', now() - interval '25 days'),
  ('55555555-5555-5555-5555-555555555511','MM-251014-E4F5G6','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444402','Delivered',477.00,0.00,40.00,517.00,47,'COD','Paid','22 Koramangala','Bangalore','Rahul Verma','rahul@example.com','+91 90000 22222', now() - interval '16 days'),
  ('55555555-5555-5555-5555-555555555512','MM-251021-H7I8J9','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','Delivered',847.00,0.00,0.00,847.00,84,'UPI','Paid','44 Anna Nagar','Chennai','Meera Iyer','meera@example.com','+91 90000 33333', now() - interval '9 days'),
  ('55555555-5555-5555-5555-555555555513','MM-251027-K1L2M3','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','Delivered',598.00,0.00,0.00,598.00,59,'UPI','Paid','12-3-45 Banjara Hills','Hyderabad','Ananya Reddy','ananya@example.com','+91 90000 11111', now() - interval '3 days'),
  ('55555555-5555-5555-5555-555555555514','MM-251101-N4O5P6','11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444402','Shipped',648.00,0.00,40.00,688.00,64,'UPI','Paid','22 Koramangala','Bangalore','Rahul Verma','rahul@example.com','+91 90000 22222', now() - interval '1 day'),
  ('55555555-5555-5555-5555-555555555515','MM-251102-Q7R8S9','11111111-1111-1111-1111-111111111111',null,'Pending',299.00,0.00,40.00,339.00,0,'COD','Pending','7 Jubilee Hills','Hyderabad','Vikram Singh','vikram@example.com','+91 90000 66666', now())
  on conflict (id) do nothing;

  insert into public.order_items (order_id, product_id, product_name, quantity, unit_price, unit_cost, line_total) values
  ('55555555-5555-5555-5555-555555555501','33333333-3333-3333-3333-333333333301','Avakaya Mango Pickle',2,299.00,167.00,598.00),
  ('55555555-5555-5555-5555-555555555501','33333333-3333-3333-3333-333333333303','Homemade Sambar Powder',1,199.00,100.00,199.00),
  ('55555555-5555-5555-5555-555555555502','33333333-3333-3333-3333-333333333306','Boondi Ladoo',1,399.00,245.00,399.00),
  ('55555555-5555-5555-5555-555555555502','33333333-3333-3333-3333-333333333308','Mysore Pak',1,449.00,275.00,449.00),
  ('55555555-5555-5555-5555-555555555503','33333333-3333-3333-3333-333333333302','Gongura Pickle',2,279.00,152.00,558.00),
  ('55555555-5555-5555-5555-555555555504','33333333-3333-3333-3333-333333333305','Murukku (Chakli)',1,149.00,73.00,149.00),
  ('55555555-5555-5555-5555-555555555504','33333333-3333-3333-3333-333333333304','Gunpowder Podi (Milagai Podi)',1,179.00,88.00,179.00),
  ('55555555-5555-5555-5555-555555555504','33333333-3333-3333-3333-333333333303','Homemade Sambar Powder',1,199.00,100.00,199.00),
  ('55555555-5555-5555-5555-555555555505','33333333-3333-3333-3333-333333333301','Avakaya Mango Pickle',2,299.00,167.00,598.00),
  ('55555555-5555-5555-5555-555555555505','33333333-3333-3333-3333-333333333308','Mysore Pak',1,449.00,275.00,449.00),
  ('55555555-5555-5555-5555-555555555506','33333333-3333-3333-3333-333333333306','Boondi Ladoo',1,399.00,245.00,399.00),
  ('55555555-5555-5555-5555-555555555506','33333333-3333-3333-3333-333333333305','Murukku (Chakli)',1,149.00,73.00,149.00),
  ('55555555-5555-5555-5555-555555555506','33333333-3333-3333-3333-333333333304','Gunpowder Podi (Milagai Podi)',1,179.00,88.00,179.00),
  ('55555555-5555-5555-5555-555555555506','33333333-3333-3333-3333-333333333303','Homemade Sambar Powder',1,199.00,100.00,199.00),
  ('55555555-5555-5555-5555-555555555507','33333333-3333-3333-3333-333333333301','Avakaya Mango Pickle',2,299.00,167.00,598.00),
  ('55555555-5555-5555-5555-555555555508','33333333-3333-3333-3333-333333333306','Boondi Ladoo',1,399.00,245.00,399.00),
  ('55555555-5555-5555-5555-555555555508','33333333-3333-3333-3333-333333333308','Mysore Pak',1,449.00,275.00,449.00),
  ('55555555-5555-5555-5555-555555555509','33333333-3333-3333-3333-333333333301','Avakaya Mango Pickle',1,299.00,167.00,299.00),
  ('55555555-5555-5555-5555-555555555509','33333333-3333-3333-3333-333333333302','Gongura Pickle',1,279.00,152.00,279.00),
  ('55555555-5555-5555-5555-555555555509','33333333-3333-3333-3333-333333333308','Mysore Pak',1,449.00,275.00,449.00),
  ('55555555-5555-5555-5555-555555555510','33333333-3333-3333-3333-333333333306','Boondi Ladoo',2,399.00,245.00,798.00),
  ('55555555-5555-5555-5555-555555555510','33333333-3333-3333-3333-333333333308','Mysore Pak',1,449.00,275.00,449.00),
  ('55555555-5555-5555-5555-555555555511','33333333-3333-3333-3333-333333333304','Gunpowder Podi (Milagai Podi)',1,179.00,88.00,179.00),
  ('55555555-5555-5555-5555-555555555511','33333333-3333-3333-3333-333333333305','Murukku (Chakli)',2,149.00,73.00,298.00),
  ('55555555-5555-5555-5555-555555555512','33333333-3333-3333-3333-333333333301','Avakaya Mango Pickle',1,299.00,167.00,299.00),
  ('55555555-5555-5555-5555-555555555512','33333333-3333-3333-3333-333333333303','Homemade Sambar Powder',1,199.00,100.00,199.00),
  ('55555555-5555-5555-5555-555555555512','33333333-3333-3333-3333-333333333305','Murukku (Chakli)',1,149.00,73.00,149.00),
  ('55555555-5555-5555-5555-555555555512','33333333-3333-3333-3333-333333333304','Gunpowder Podi (Milagai Podi)',1,179.00,88.00,179.00),
  ('55555555-5555-5555-5555-555555555513','33333333-3333-3333-3333-333333333306','Boondi Ladoo',1,399.00,245.00,399.00),
  ('55555555-5555-5555-5555-555555555513','33333333-3333-3333-3333-333333333303','Homemade Sambar Powder',1,199.00,100.00,199.00),
  ('55555555-5555-5555-5555-555555555514','33333333-3333-3333-3333-333333333301','Avakaya Mango Pickle',1,299.00,167.00,299.00),
  ('55555555-5555-5555-5555-555555555514','33333333-3333-3333-3333-333333333308','Mysore Pak',1,449.00,275.00,449.00),
  ('55555555-5555-5555-5555-555555555515','33333333-3333-3333-3333-333333333301','Avakaya Mango Pickle',1,299.00,167.00,299.00);

  -- Reviews
  insert into public.product_reviews (business_id, product_id, customer_id, rating, title, comment, status, is_verified_purchase) values
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333301','44444444-4444-4444-4444-444444444401',5,'Exactly like my grandmother''s','The mango pieces are generous and the mustard flavour is spot on. Oil quality is clearly premium. Will order again.','Approved',true),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333301','44444444-4444-4444-4444-444444444403',5,'Best avakaya I have bought online','Arrived leak-proof and fresh. Spicy level is perfect. Packing could use one more seal though.','Approved',true),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333306','44444444-4444-4444-4444-444444444403',4,'Fresh and soft','Ladoos were soft and fresh. Slightly sweeter than I prefer but the family loved them.','Approved',true),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333305','44444444-4444-4444-4444-444444444402',5,'Super crunchy','Chakli stayed crunchy till the last piece. Light and not oily.','Approved',true),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333303','44444444-4444-4444-4444-444444444402',4,'Aromatic','Sambar smells wonderful. Requires slightly more quantity per litre compared to store brands, but taste is better.','Approved',true),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333302','44444444-4444-4444-4444-444444444401',3,'Good taste but packaging leaked','Taste is authentic but the inner seal was slightly open on arrival. Please improve packaging.','Approved',true),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333308','44444444-4444-4444-4444-444444444403',5,'Melt in mouth','Perfect ghee flavour, not too sweet. Requesting a smaller 250g pack option.','Approved',true),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333301','44444444-4444-4444-4444-444444444405',4,'Tasty','Good pickle, delivery took longer than expected to Kochi.','Pending',true)
  on conflict do nothing;

  -- Campaigns
  insert into public.campaigns (
    id, business_id, product_id, name, objective, target_audience,
    budget, duration_days, channel, status, start_date, end_date,
    schedule, strategy, content, metrics, ai_generated
  ) values
  ('66666666-6666-6666-6666-666666666601','11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333301',
   'Diwali Avakaya Gift Push','Sales','Families buying festive gifting pickles',
   5000.00,14,'Instagram','Active','2026-10-10','2026-10-24',
   '{"posts":[{"date":"2026-10-10","channel":"Instagram","type":"Reel"},{"date":"2026-10-14","channel":"WhatsApp","type":"Broadcast"},{"date":"2026-10-19","channel":"Facebook","type":"Ad"}]}',
   '{"strategy":"Position avakaya as a festive gift for families living away from home.","offers":"Bundle 2 jars at ₹549"}',
   '{"headline":"Gift the taste of home this Diwali","cta":"Order now"}',
   '{"impressions":12400,"clicks":860,"conversions":42,"revenue":18400,"spend":4200}',true),

  ('66666666-6666-6666-6666-666666666602','11111111-1111-1111-1111-111111111111',null,
   'Sweets Awareness - Chennai','Awareness','Chennai dessert lovers',
   3000.00,10,'Facebook','Completed','2026-09-01','2026-09-11',
   '{"posts":[{"date":"2026-09-01","channel":"Facebook","type":"Post"},{"date":"2026-09-06","channel":"Instagram","type":"Story"}]}',
   '{"strategy":"Build awareness of fresh homemade sweets in Chennai.","offers":"Free delivery over ₹799"}',
   '{"headline":"Fresh homemade sweets, delivered same day","cta":"Shop sweets"}',
   '{"impressions":8600,"clicks":410,"conversions":18,"revenue":8100,"spend":2800}',true),

  ('66666666-6666-6666-6666-666666666603','11111111-1111-1111-1111-111111111111',null,
   'Monsoon Spice Refill Reminder','Retention','Repeat spice buyers',
   1500.00,7,'WhatsApp','Draft',null,null,
   '{}','{"strategy":"Remind repeat buyers to refill sambar and podi stocks.","offers":"10% repeat order discount"}',
   '{}','{}',false)
  on conflict (id) do nothing;

  insert into public.campaign_performance (campaign_id, business_id, date, impressions, reach, clicks, conversions, revenue, spend) values
  ('66666666-6666-6666-6666-666666666601','11111111-1111-1111-1111-111111111111','2026-10-10',3200,2800,210,9,4100,900),
  ('66666666-6666-6666-6666-666666666601','11111111-1111-1111-1111-111111111111','2026-10-12',4100,3600,290,14,6300,1300),
  ('66666666-6666-6666-6666-666666666601','11111111-1111-1111-1111-111111111111','2026-10-15',2900,2500,180,8,3600,1000),
  ('66666666-6666-6666-6666-666666666601','11111111-1111-1111-1111-111111111111','2026-10-19',2200,1900,180,11,4400,1000),
  ('66666666-6666-6666-6666-666666666602','11111111-1111-1111-1111-111111111111','2026-09-01',4400,3900,210,9,4000,1400),
  ('66666666-6666-6666-6666-666666666602','11111111-1111-1111-1111-111111111111','2026-09-06',4200,3700,200,9,4100,1400)
  on conflict do nothing;

  -- Segments
  insert into public.customer_segments (business_id, name, description, segment_type, criteria, customer_ids, customer_count, suggestions, ai_generated) values
  ('11111111-1111-1111-1111-111111111111','High-Value Loyalists','Customers with 4+ orders and high lifetime spend','behavioral','{"min_orders":4,"min_spent":3000}','{44444444-4444-4444-4444-444444444401,44444444-4444-4444-4444-444444444403}',2,'Send early access to new pickle launches and a festive gift box invite.',true),
  ('11111111-1111-1111-1111-111111111111','At-Risk (Inactive 60d+)','No orders in the last 60 days','behavioral','{"inactive_days":60}','{44444444-4444-4444-4444-444444444405}',1,'Send a win-back WhatsApp message with a 15% comeback coupon.',true),
  ('11111111-1111-1111-1111-111111111111','Spice Enthusiasts','Bought spice powders or podi','category','{"categories":["Spice Powders"]}','{44444444-4444-4444-4444-444444444402,44444444-4444-4444-4444-444444444401}',2,'Cross-sell the Gunpowder Podi with a combo discount.',true)
  on conflict do nothing;

  -- Loyalty transactions
  insert into public.loyalty_transactions (business_id, customer_id, order_id, points, type, balance_after, description) values
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','55555555-5555-5555-5555-555555555501',87,'earned',87,'Points for order MM-250601-A1B2C3'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','55555555-5555-5555-5555-555555555503',57,'earned',144,'Points for order MM-250701-G7H8I9'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','55555555-5555-5555-5555-555555555506',84,'earned',228,'Points for order MM-250821-P7Q8R9'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','55555555-5555-5555-5555-555555555509',104,'earned',332,'Points for order MM-250928-Y7Z8A9'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401',null,100,'redeemed',232,'Redeemed 100 points as ₹100 discount'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444401','55555555-5555-5555-5555-555555555513',59,'earned',291,'Points for order MM-251027-K1L2M3'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','55555555-5555-5555-5555-555555555502',79,'earned',79,'Points for order MM-250612-D4E5F6'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','55555555-5555-5555-5555-555555555505',104,'earned',183,'Points for order MM-250805-M4N5O6'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403',null,150,'redeemed',33,'Redeemed 150 points as ₹150 discount'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','55555555-5555-5555-5555-555555555508',97,'earned',130,'Points for order MM-250915-V4W5X6'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','55555555-5555-5555-5555-555555555510',109,'earned',239,'Points for order MM-251005-B1C2D3'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444403','55555555-5555-5555-5555-555555555512',84,'earned',323,'Points for order MM-251021-H7I8J9'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444402','55555555-5555-5555-5555-555555555504',47,'earned',47,'Points for order MM-250718-J1K2L3'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444402','55555555-5555-5555-5555-555555555507',64,'earned',111,'Points for order MM-250902-S1T2U3'),
  ('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444402','55555555-5555-5555-5555-555555555511',47,'earned',158,'Points for order MM-251014-E4F5G6')
  on conflict do nothing;

  -- Referrals
  insert into public.referrals (business_id, code, referrer_customer_id, referred_customer_id, status, reward_points, reward_amount) values
  ('11111111-1111-1111-1111-111111111111','ANANYA50','44444444-4444-4444-4444-444444444401','44444444-4444-4444-4444-444444444405','Completed',100,100.00),
  ('11111111-1111-1111-1111-111111111111','MEERA75','44444444-4444-4444-4444-444444444403',null,'Pending',75,75.00)
  on conflict do nothing;

  -- AI recommendations
  insert into public.ai_recommendations (business_id, type, title, body, data, priority, status) values
  ('11111111-1111-1111-1111-111111111111','inventory','Low stock alert: Gongura Pickle and Gunpowder Podi','Gongura Pickle (4 units) and Gunpowder Podi (3 units) are below their low-stock thresholds. Both had sales in the last 30 days — restock before the weekend rush.','{"products":["Gongura Pickle","Gunpowder Podi (Milagai Podi)"]}','high','new'),
  ('11111111-1111-1111-1111-111111111111','bundle','Customers often buy Avakaya with Sambar Powder','12 orders in the last 90 days contained both Avakaya Mango Pickle and Homemade Sambar Powder. A combo at ₹449 (saving ₹49) could lift average order value.','{"combo":["Avakaya Mango Pickle","Homemade Sambar Powder"],"suggested_price":449}','medium','new'),
  ('11111111-1111-1111-1111-111111111111','customers','2 customers are at risk of churning','Sneha Nair has not ordered in 150 days. A win-back offer of 15% could recover ₹560 in lifetime value.','{"customers":["Sneha Nair"]}','medium','new')
  on conflict do nothing;

  -- Expenses
  insert into public.business_expenses (business_id, category, amount, description, expense_date) values
  ('11111111-1111-1111-1111-111111111111','Raw Materials',18500.00,'Mango, mustard, chilli, oil for October batch', now() - interval '25 days'),
  ('11111111-1111-1111-1111-111111111111','Packaging',6200.00,'Jars, labels, courier boxes', now() - interval '24 days'),
  ('11111111-1111-1111-1111-111111111111','Marketing',4200.00,'Instagram ad spend - Diwali campaign', now() - interval '20 days'),
  ('11111111-1111-1111-1111-111111111111','Delivery',5400.00,'Courier charges - October', now() - interval '10 days'),
  ('11111111-1111-1111-1111-111111111111','Utilities',3100.00,'LPG, electricity for kitchen', now() - interval '8 days')
  on conflict do nothing;

  -- Notifications
  insert into public.notifications (business_id, user_id, title, message, type, link) values
  ('11111111-1111-1111-1111-111111111111', demo_id, 'New order received','Order from Vikram Singh is pending confirmation.','info','/orders'),
  ('11111111-1111-1111-1111-111111111111', demo_id, 'Low stock: Gunpowder Podi','Only 3 units left. Consider restocking.','warning','/products'),
  ('11111111-1111-1111-1111-111111111111', demo_id, '3 new customer reviews','Review the latest feedback in your review inbox.','success','/customers')
  on conflict do nothing;

  -- Inventory transactions
  insert into public.inventory_transactions (business_id, product_id, change, type, stock_after, notes) values
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333301',60,'restock',48,'October batch'),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333301',-12,'sale',48,'October sales'),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333302',30,'restock',4,'Gongura batch'),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333302',-26,'sale',4,'Gongura sales'),
  ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333307',20,'waste',0,'Monsoon moisture damage')
  on conflict do nothing;

end $$;
