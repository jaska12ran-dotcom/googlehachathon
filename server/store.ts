import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const TOKEN_SECRET =
  process.env.FLASK_SECRET_KEY ||
  process.env.SESSION_SECRET ||
  crypto.randomBytes(32).toString('hex');
const STORE_PATH = path.resolve(process.cwd(), '.data', 'store.json');

export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400_000).toISOString();
}

export function uuid(): string {
  return crypto.randomUUID();
}

export function signToken(user: { id: string; email: string }): string {
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      email: user.email,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyToken(token: string): { id: string; email: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedBuf = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest();
  let sigBuf: Buffer;
  try {
    sigBuf = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return { id: parsed.id, email: parsed.email };
  } catch {
    return null;
  }
}

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(pw: string, stored: string): { ok: boolean; needsRehash: boolean } {
  if (!stored || typeof stored !== 'string') return { ok: false, needsRehash: false };
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return { ok: false, needsRehash: false };
    const [, salt, hexHash] = parts;
    if (!salt || !hexHash) return { ok: false, needsRehash: false };
    try {
      const expected = Buffer.from(hexHash, 'hex');
      const actual = crypto.scryptSync(pw, salt, expected.length);
      return {
        ok: actual.length === expected.length && crypto.timingSafeEqual(actual, expected),
        needsRehash: false,
      };
    } catch {
      return { ok: false, needsRehash: false };
    }
  }
  // Legacy SHA-256 support so existing stored accounts migrate seamlessly on next login
  if (/^[a-f0-9]{64}$/i.test(stored)) {
    const legacy = crypto.createHash('sha256').update(pw).digest();
    const expected = Buffer.from(stored, 'hex');
    const ok = legacy.length === expected.length && crypto.timingSafeEqual(legacy, expected);
    return { ok, needsRehash: ok };
  }
  return { ok: false, needsRehash: false };
}

export const DEFAULT_LOYALTY_RULES = {
  points_per_rupee: 0.1,
  rupee_per_point: 1.0,
  min_redeem_points: 100,
  max_redeem_percent: 20,
  signup_bonus: 50,
  referral_points: 100,
  levels: [
    { name: 'Bronze', min_points: 0 },
    { name: 'Silver', min_points: 100 },
    { name: 'Gold', min_points: 400 },
    { name: 'Platinum', min_points: 1000 },
  ],
};

export function levelFor(points: number, rules = DEFAULT_LOYALTY_RULES): string {
  let level = rules.levels[0].name;
  for (const lv of rules.levels) {
    if (points >= lv.min_points) level = lv.name;
  }
  return level;
}

const DEMO_USER_ID = '00000000-0000-0000-0000-000000000001';
const DEMO_BIZ_ID = '11111111-1111-1111-1111-111111111111';

const SEEDED_PRODUCT_IMAGES: Record<string, string> = {
  '33333333-3333-3333-3333-333333333301': '/src/assets/images/product_avakaya_pickle_1796721497721.jpg',
  '33333333-3333-3333-3333-333333333302': '/src/assets/images/product_gongura_pickle_1796721498244.jpg',
  '33333333-3333-3333-3333-333333333303': '/src/assets/images/product_sambar_powder_1796721498560.jpg',
  '33333333-3333-3333-3333-333333333304': '/src/assets/images/product_gunpowder_podi_1796721498632.jpg',
  '33333333-3333-3333-3333-333333333305': '/src/assets/images/product_murukku_chakli_1796721499225.jpg',
  '33333333-3333-3333-3333-333333333306': '/src/assets/images/product_boondi_ladoo_1796721500755.jpg',
};

export const db = {
  users: [
    {
      id: DEMO_USER_ID,
      email: 'owner@marketmate.test',
      password_hash: hashPassword('password123'),
      full_name: 'Priya Sharma',
    },
  ] as Array<{ id: string; email: string; password_hash: string; full_name: string }>,

  profiles: [
    {
      id: DEMO_USER_ID,
      full_name: 'Priya Sharma',
      phone: '+91 98765 43210',
      avatar_url: null as string | null,
      preferred_language: 'English',
    },
  ] as Array<Record<string, any>>,

  businesses: [
    {
      id: DEMO_BIZ_ID,
      owner_id: DEMO_USER_ID,
      name: "Sharma's Homemade Kitchen",
      description:
        'Authentic homemade pickles, spices and traditional snacks made with age-old family recipes from Andhra. No preservatives, no artificial colours — just pure homemade taste.',
      category: 'Homemade Food & Snacks',
      location: 'Hyderabad, Telangana',
      contact_number: '+91 98765 43210',
      email: 'hello@sharmaskitchen.in',
      logo_url: null as string | null,
      website: null as string | null,
      social_instagram: 'https://instagram.com/sharmaskitchen',
      social_facebook: 'https://facebook.com/sharmaskitchen',
      social_whatsapp: 'https://wa.me/919876543210',
      target_customer_group: 'Health-conscious families, working professionals, NRIs',
      marketing_language: 'English',
      currency: 'INR',
      is_active: true,
      created_at: daysAgoIso(180),
      updated_at: daysAgoIso(1),
    },
  ] as Array<Record<string, any>>,

  product_categories: [
    { id: '22222222-2222-2222-2222-222222222221', business_id: DEMO_BIZ_ID, name: 'Pickles', description: 'Traditional Andhra pickles' },
    { id: '22222222-2222-2222-2222-222222222222', business_id: DEMO_BIZ_ID, name: 'Spice Powders', description: 'Stone-ground spice blends' },
    { id: '22222222-2222-2222-2222-222222222223', business_id: DEMO_BIZ_ID, name: 'Snacks', description: 'Crispy homemade snacks' },
    { id: '22222222-2222-2222-2222-222222222224', business_id: DEMO_BIZ_ID, name: 'Sweets', description: 'Festive & traditional sweets' },
  ] as Array<Record<string, any>>,

  products: [
    {
      id: '33333333-3333-3333-3333-333333333301',
      business_id: DEMO_BIZ_ID,
      category_id: '22222222-2222-2222-2222-222222222221',
      name: 'Avakaya Mango Pickle',
      description: 'Traditional Andhra avakaya made with raw mango, ground mustard powder, chilli powder and cold-pressed sesame oil. Sun-matured for 7 days for authentic tangy taste.',
      short_description: 'Spicy raw mango pickle with mustard kick',
      price: 299, production_cost: 145, packaging_cost: 22, delivery_cost: 40,
      stock: 48, low_stock_threshold: 10, image_url: SEEDED_PRODUCT_IMAGES['33333333-3333-3333-3333-333333333301'],
      ingredients: 'Raw mango, mustard powder, red chilli powder, sesame oil, salt, fenugreek',
      additional_info: 'Store in a cool dry place. Use a dry spoon. Consume within 6 months of opening.',
      weight: '400 g', is_available: true, is_published: true,
      tags: ['veg', 'pickle', 'andhra', 'spicy'],
      created_at: daysAgoIso(160),
    },
    {
      id: '33333333-3333-3333-3333-333333333302',
      business_id: DEMO_BIZ_ID,
      category_id: '22222222-2222-2222-2222-222222222221',
      name: 'Gongura Pickle',
      description: 'Sorrel leaf pickle with a perfect sweet-sour-spicy balance. Made from fresh gongura leaves and hand-ground spices.',
      short_description: 'Tangy sorrel leaf pickle',
      price: 279, production_cost: 130, packaging_cost: 22, delivery_cost: 40,
      stock: 4, low_stock_threshold: 8, image_url: SEEDED_PRODUCT_IMAGES['33333333-3333-3333-3333-333333333302'],
      ingredients: 'Gongura leaves, sesame oil, mustard, red chilli, garlic, salt',
      additional_info: 'Refrigerate after opening. Consume within 3 months.',
      weight: '350 g', is_available: true, is_published: true,
      tags: ['veg', 'pickle', 'andhra'],
      created_at: daysAgoIso(155),
    },
    {
      id: '33333333-3333-3333-3333-333333333303',
      business_id: DEMO_BIZ_ID,
      category_id: '22222222-2222-2222-2222-222222222222',
      name: 'Homemade Sambar Powder',
      description: 'Freshly roasted and stone-ground sambar powder. Aromatic blend of coriander, chillies, pepper, lentils and fenugreek.',
      short_description: 'Freshly ground sambar powder',
      price: 199, production_cost: 82, packaging_cost: 18, delivery_cost: 35,
      stock: 65, low_stock_threshold: 10, image_url: SEEDED_PRODUCT_IMAGES['33333333-3333-3333-3333-333333333303'],
      ingredients: 'Coriander seeds, dried chillies, black pepper, cumin, fenugreek, turdal, chana dal, curry leaves',
      additional_info: 'Airtight container away from sunlight. Best within 4 months.',
      weight: '250 g', is_available: true, is_published: true,
      tags: ['veg', 'spice', 'powder'],
      created_at: daysAgoIso(150),
    },
    {
      id: '33333333-3333-3333-3333-333333333304',
      business_id: DEMO_BIZ_ID,
      category_id: '22222222-2222-2222-2222-222222222222',
      name: 'Gunpowder Podi (Milagai Podi)',
      description: 'Crispy roasted lentil and chilli podi — the classic idli/dosa accompaniment. Stone ground in small batches.',
      short_description: 'Spicy lentil podi for idli & dosa',
      price: 179, production_cost: 70, packaging_cost: 18, delivery_cost: 35,
      stock: 3, low_stock_threshold: 8, image_url: SEEDED_PRODUCT_IMAGES['33333333-3333-3333-3333-333333333304'],
      ingredients: 'Urad dal, chana dal, dried red chillies, sesame oil, asafoetida, salt',
      additional_info: 'Best paired with hot rice and sesame oil.',
      weight: '200 g', is_available: true, is_published: true,
      tags: ['veg', 'spice', 'podi'],
      created_at: daysAgoIso(140),
    },
    {
      id: '33333333-3333-3333-3333-333333333305',
      business_id: DEMO_BIZ_ID,
      category_id: '22222222-2222-2222-2222-222222222223',
      name: 'Murukku (Chakli)',
      description: 'Hand-pressed, deep-fried rice and urad dal spirals. Crunchy, lightly peppery and utterly addictive.',
      short_description: 'Crispy hand-pressed chakli',
      price: 149, production_cost: 58, packaging_cost: 15, delivery_cost: 35,
      stock: 40, low_stock_threshold: 10, image_url: SEEDED_PRODUCT_IMAGES['33333333-3333-3333-3333-333333333305'],
      ingredients: 'Rice flour, urad dal flour, sesame seeds, butter, chilli powder, asafoetida, salt',
      additional_info: 'Store in an airtight tin. Stays crisp for 15 days.',
      weight: '250 g', is_available: true, is_published: true,
      tags: ['veg', 'snack', 'crunchy'],
      created_at: daysAgoIso(130),
    },
    {
      id: '33333333-3333-3333-3333-333333333306',
      business_id: DEMO_BIZ_ID,
      category_id: '22222222-2222-2222-2222-222222222224',
      name: 'Boondi Ladoo',
      description: 'Melt-in-mouth festive ladoos made from gram flour pearls soaked in sugar syrup and cardamom.',
      short_description: 'Festive boondi ladoo box',
      price: 399, production_cost: 210, packaging_cost: 35, delivery_cost: 45,
      stock: 25, low_stock_threshold: 5, image_url: SEEDED_PRODUCT_IMAGES['33333333-3333-3333-3333-333333333306'],
      ingredients: 'Gram flour, sugar, ghee, cardamom, saffron, edible camphor',
      additional_info: 'Best consumed within 10 days. Refrigerate in humid weather.',
      weight: '500 g (12 pcs)', is_available: true, is_published: true,
      tags: ['veg', 'sweet', 'festive'],
      created_at: daysAgoIso(120),
    },
    {
      id: '33333333-3333-3333-3333-333333333307',
      business_id: DEMO_BIZ_ID,
      category_id: '22222222-2222-2222-2222-222222222223',
      name: 'Mixture (Homemade Chivda)',
      description: 'Light, crunchy mixture with sev, peanuts, curry leaves and roasted lentils. Made fresh every week.',
      short_description: 'Crunchy homemade mixture',
      price: 169, production_cost: 66, packaging_cost: 15, delivery_cost: 35,
      stock: 0, low_stock_threshold: 10, image_url: null,
      ingredients: 'Sev, peanuts, roasted chana dal, curry leaves, chilli, turmeric, oil',
      additional_info: 'Airtight storage. Best within 20 days.',
      weight: '300 g', is_available: true, is_published: false,
      tags: ['veg', 'snack', 'crunchy'],
      created_at: daysAgoIso(110),
    },
    {
      id: '33333333-3333-3333-3333-333333333308',
      business_id: DEMO_BIZ_ID,
      category_id: '22222222-2222-2222-2222-222222222224',
      name: 'Mysore Pak',
      description: 'Rich, ghee-laden Mysore pak with a melt-in-mouth texture. Cut into generous pieces.',
      short_description: 'Ghee Mysore pak',
      price: 449, production_cost: 240, packaging_cost: 35, delivery_cost: 45,
      stock: 18, low_stock_threshold: 5, image_url: null,
      ingredients: 'Gram flour, sugar, ghee',
      additional_info: 'Consume within 7 days. Store cool and dry.',
      weight: '500 g', is_available: true, is_published: true,
      tags: ['veg', 'sweet', 'festive'],
      created_at: daysAgoIso(100),
    },
  ] as Array<Record<string, any>>,

  customers: [
    {
      id: '44444444-4444-4444-4444-444444444401',
      business_id: DEMO_BIZ_ID,
      name: 'Ananya Reddy',
      email: 'ananya@example.com',
      phone: '+91 90000 11111',
      city: 'Hyderabad',
      address: '12-3-45 Banjara Hills',
      marketing_consent: true,
      loyalty_points: 480,
      loyalty_level: 'Gold',
      total_spent: 4250,
      total_orders: 6,
      first_order_at: daysAgoIso(120),
      last_order_at: daysAgoIso(5),
      tags: ['pickle-lover', 'repeat'],
    },
    {
      id: '44444444-4444-4444-4444-444444444402',
      business_id: DEMO_BIZ_ID,
      name: 'Rahul Verma',
      email: 'rahul@example.com',
      phone: '+91 90000 22222',
      city: 'Bangalore',
      address: '22 Koramangala',
      marketing_consent: true,
      loyalty_points: 150,
      loyalty_level: 'Silver',
      total_spent: 1450,
      total_orders: 3,
      first_order_at: daysAgoIso(70),
      last_order_at: daysAgoIso(20),
      tags: ['spice'],
    },
    {
      id: '44444444-4444-4444-4444-444444444403',
      business_id: DEMO_BIZ_ID,
      name: 'Meera Iyer',
      email: 'meera@example.com',
      phone: '+91 90000 33333',
      city: 'Chennai',
      address: '44 Anna Nagar',
      marketing_consent: true,
      loyalty_points: 720,
      loyalty_level: 'Gold',
      total_spent: 6800,
      total_orders: 9,
      first_order_at: daysAgoIso(200),
      last_order_at: daysAgoIso(2),
      tags: ['sweets', 'high-value'],
    },
    {
      id: '44444444-4444-4444-4444-444444444404',
      business_id: DEMO_BIZ_ID,
      name: 'Karan Patel',
      email: 'karan@example.com',
      phone: '+91 90000 44444',
      city: 'Ahmedabad',
      address: '',
      marketing_consent: false,
      loyalty_points: 0,
      loyalty_level: 'Bronze',
      total_spent: 0,
      total_orders: 0,
      first_order_at: null,
      last_order_at: null,
      tags: [],
    },
    {
      id: '44444444-4444-4444-4444-444444444405',
      business_id: DEMO_BIZ_ID,
      name: 'Sneha Nair',
      email: 'sneha@example.com',
      phone: '+91 90000 55555',
      city: 'Kochi',
      address: '',
      marketing_consent: true,
      loyalty_points: 60,
      loyalty_level: 'Bronze',
      total_spent: 560,
      total_orders: 1,
      first_order_at: daysAgoIso(160),
      last_order_at: daysAgoIso(150),
      tags: ['inactive'],
    },
  ] as Array<Record<string, any>>,

  orders: [
    { id: '55555555-5555-5555-5555-555555555501', order_number: 'MM-250601-A1B2C3', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', status: 'Delivered', subtotal: 877, discount: 0, delivery_fee: 40, total: 917, points_earned: 87, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '12-3-45 Banjara Hills', delivery_city: 'Hyderabad', customer_name: 'Ananya Reddy', customer_email: 'ananya@example.com', delivery_phone: '+91 90000 11111', placed_at: daysAgoIso(150) },
    { id: '55555555-5555-5555-5555-555555555502', order_number: 'MM-250612-D4E5F6', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', status: 'Delivered', subtotal: 847, discount: 50, delivery_fee: 0, total: 797, points_earned: 79, points_redeemed: 0, payment_method: 'COD', payment_status: 'Paid', delivery_address: '44 Anna Nagar', delivery_city: 'Chennai', customer_name: 'Meera Iyer', customer_email: 'meera@example.com', delivery_phone: '+91 90000 33333', placed_at: daysAgoIso(138) },
    { id: '55555555-5555-5555-5555-555555555503', order_number: 'MM-250701-G7H8I9', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', status: 'Delivered', subtotal: 578, discount: 0, delivery_fee: 40, total: 618, points_earned: 57, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '12-3-45 Banjara Hills', delivery_city: 'Hyderabad', customer_name: 'Ananya Reddy', customer_email: 'ananya@example.com', delivery_phone: '+91 90000 11111', placed_at: daysAgoIso(120) },
    { id: '55555555-5555-5555-5555-555555555504', order_number: 'MM-250718-J1K2L3', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444402', status: 'Delivered', subtotal: 477, discount: 0, delivery_fee: 40, total: 517, points_earned: 47, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '22 Koramangala', delivery_city: 'Bangalore', customer_name: 'Rahul Verma', customer_email: 'rahul@example.com', delivery_phone: '+91 90000 22222', placed_at: daysAgoIso(103) },
    { id: '55555555-5555-5555-5555-555555555505', order_number: 'MM-250805-M4N5O6', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', status: 'Delivered', subtotal: 1146, discount: 100, delivery_fee: 0, total: 1046, points_earned: 104, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '44 Anna Nagar', delivery_city: 'Chennai', customer_name: 'Meera Iyer', customer_email: 'meera@example.com', delivery_phone: '+91 90000 33333', placed_at: daysAgoIso(86) },
    { id: '55555555-5555-5555-5555-555555555506', order_number: 'MM-250821-P7Q8R9', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', status: 'Delivered', subtotal: 847, discount: 0, delivery_fee: 0, total: 847, points_earned: 84, points_redeemed: 0, payment_method: 'COD', payment_status: 'Paid', delivery_address: '12-3-45 Banjara Hills', delivery_city: 'Hyderabad', customer_name: 'Ananya Reddy', customer_email: 'ananya@example.com', delivery_phone: '+91 90000 11111', placed_at: daysAgoIso(70) },
    { id: '55555555-5555-5555-5555-555555555507', order_number: 'MM-250902-S1T2U3', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444402', status: 'Delivered', subtotal: 648, discount: 0, delivery_fee: 40, total: 688, points_earned: 64, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '22 Koramangala', delivery_city: 'Bangalore', customer_name: 'Rahul Verma', customer_email: 'rahul@example.com', delivery_phone: '+91 90000 22222', placed_at: daysAgoIso(58) },
    { id: '55555555-5555-5555-5555-555555555508', order_number: 'MM-250915-V4W5X6', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', status: 'Delivered', subtotal: 978, discount: 0, delivery_fee: 0, total: 978, points_earned: 97, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '44 Anna Nagar', delivery_city: 'Chennai', customer_name: 'Meera Iyer', customer_email: 'meera@example.com', delivery_phone: '+91 90000 33333', placed_at: daysAgoIso(45) },
    { id: '55555555-5555-5555-5555-555555555509', order_number: 'MM-250928-Y7Z8A9', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', status: 'Delivered', subtotal: 1047, discount: 0, delivery_fee: 0, total: 1047, points_earned: 104, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '12-3-45 Banjara Hills', delivery_city: 'Hyderabad', customer_name: 'Ananya Reddy', customer_email: 'ananya@example.com', delivery_phone: '+91 90000 11111', placed_at: daysAgoIso(32) },
    { id: '55555555-5555-5555-5555-555555555510', order_number: 'MM-251005-B1C2D3', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', status: 'Delivered', subtotal: 1247, discount: 150, delivery_fee: 0, total: 1097, points_earned: 109, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '44 Anna Nagar', delivery_city: 'Chennai', customer_name: 'Meera Iyer', customer_email: 'meera@example.com', delivery_phone: '+91 90000 33333', placed_at: daysAgoIso(25) },
    { id: '55555555-5555-5555-5555-555555555511', order_number: 'MM-251014-E4F5G6', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444402', status: 'Delivered', subtotal: 477, discount: 0, delivery_fee: 40, total: 517, points_earned: 47, points_redeemed: 0, payment_method: 'COD', payment_status: 'Paid', delivery_address: '22 Koramangala', delivery_city: 'Bangalore', customer_name: 'Rahul Verma', customer_email: 'rahul@example.com', delivery_phone: '+91 90000 22222', placed_at: daysAgoIso(16) },
    { id: '55555555-5555-5555-5555-555555555512', order_number: 'MM-251021-H7I8J9', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', status: 'Delivered', subtotal: 847, discount: 0, delivery_fee: 0, total: 847, points_earned: 84, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '44 Anna Nagar', delivery_city: 'Chennai', customer_name: 'Meera Iyer', customer_email: 'meera@example.com', delivery_phone: '+91 90000 33333', placed_at: daysAgoIso(9) },
    { id: '55555555-5555-5555-5555-555555555513', order_number: 'MM-251027-K1L2M3', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', status: 'Delivered', subtotal: 598, discount: 0, delivery_fee: 0, total: 598, points_earned: 59, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '12-3-45 Banjara Hills', delivery_city: 'Hyderabad', customer_name: 'Ananya Reddy', customer_email: 'ananya@example.com', delivery_phone: '+91 90000 11111', placed_at: daysAgoIso(3) },
    { id: '55555555-5555-5555-5555-555555555514', order_number: 'MM-251101-N4O5P6', business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444402', status: 'Shipped', subtotal: 648, discount: 0, delivery_fee: 40, total: 688, points_earned: 64, points_redeemed: 0, payment_method: 'UPI', payment_status: 'Paid', delivery_address: '22 Koramangala', delivery_city: 'Bangalore', customer_name: 'Rahul Verma', customer_email: 'rahul@example.com', delivery_phone: '+91 90000 22222', placed_at: daysAgoIso(1) },
    { id: '55555555-5555-5555-5555-555555555515', order_number: 'MM-251102-Q7R8S9', business_id: DEMO_BIZ_ID, customer_id: null, status: 'Pending', subtotal: 299, discount: 0, delivery_fee: 40, total: 339, points_earned: 0, points_redeemed: 0, payment_method: 'COD', payment_status: 'Pending', delivery_address: '7 Jubilee Hills', delivery_city: 'Hyderabad', customer_name: 'Vikram Singh', customer_email: 'vikram@example.com', delivery_phone: '+91 90000 66666', placed_at: daysAgoIso(0) },
  ] as Array<Record<string, any>>,

  order_items: [
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555501', product_id: '33333333-3333-3333-3333-333333333301', product_name: 'Avakaya Mango Pickle', quantity: 2, unit_price: 299, unit_cost: 167, line_total: 598 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555501', product_id: '33333333-3333-3333-3333-333333333303', product_name: 'Homemade Sambar Powder', quantity: 1, unit_price: 199, unit_cost: 100, line_total: 199 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555502', product_id: '33333333-3333-3333-3333-333333333306', product_name: 'Boondi Ladoo', quantity: 1, unit_price: 399, unit_cost: 245, line_total: 399 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555502', product_id: '33333333-3333-3333-3333-333333333308', product_name: 'Mysore Pak', quantity: 1, unit_price: 449, unit_cost: 275, line_total: 449 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555503', product_id: '33333333-3333-3333-3333-333333333302', product_name: 'Gongura Pickle', quantity: 2, unit_price: 279, unit_cost: 152, line_total: 558 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555504', product_id: '33333333-3333-3333-3333-333333333305', product_name: 'Murukku (Chakli)', quantity: 1, unit_price: 149, unit_cost: 73, line_total: 149 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555504', product_id: '33333333-3333-3333-3333-333333333304', product_name: 'Gunpowder Podi (Milagai Podi)', quantity: 1, unit_price: 179, unit_cost: 88, line_total: 179 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555504', product_id: '33333333-3333-3333-3333-333333333303', product_name: 'Homemade Sambar Powder', quantity: 1, unit_price: 199, unit_cost: 100, line_total: 199 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555505', product_id: '33333333-3333-3333-3333-333333333301', product_name: 'Avakaya Mango Pickle', quantity: 2, unit_price: 299, unit_cost: 167, line_total: 598 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555505', product_id: '33333333-3333-3333-3333-333333333308', product_name: 'Mysore Pak', quantity: 1, unit_price: 449, unit_cost: 275, line_total: 449 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555506', product_id: '33333333-3333-3333-3333-333333333306', product_name: 'Boondi Ladoo', quantity: 1, unit_price: 399, unit_cost: 245, line_total: 399 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555506', product_id: '33333333-3333-3333-3333-333333333305', product_name: 'Murukku (Chakli)', quantity: 1, unit_price: 149, unit_cost: 73, line_total: 149 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555506', product_id: '33333333-3333-3333-3333-333333333304', product_name: 'Gunpowder Podi (Milagai Podi)', quantity: 1, unit_price: 179, unit_cost: 88, line_total: 179 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555506', product_id: '33333333-3333-3333-3333-333333333303', product_name: 'Homemade Sambar Powder', quantity: 1, unit_price: 199, unit_cost: 100, line_total: 199 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555507', product_id: '33333333-3333-3333-3333-333333333301', product_name: 'Avakaya Mango Pickle', quantity: 2, unit_price: 299, unit_cost: 167, line_total: 598 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555508', product_id: '33333333-3333-3333-3333-333333333306', product_name: 'Boondi Ladoo', quantity: 1, unit_price: 399, unit_cost: 245, line_total: 399 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555508', product_id: '33333333-3333-3333-3333-333333333308', product_name: 'Mysore Pak', quantity: 1, unit_price: 449, unit_cost: 275, line_total: 449 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555509', product_id: '33333333-3333-3333-3333-333333333301', product_name: 'Avakaya Mango Pickle', quantity: 1, unit_price: 299, unit_cost: 167, line_total: 299 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555509', product_id: '33333333-3333-3333-3333-333333333302', product_name: 'Gongura Pickle', quantity: 1, unit_price: 279, unit_cost: 152, line_total: 279 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555509', product_id: '33333333-3333-3333-3333-333333333308', product_name: 'Mysore Pak', quantity: 1, unit_price: 449, unit_cost: 275, line_total: 449 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555510', product_id: '33333333-3333-3333-3333-333333333306', product_name: 'Boondi Ladoo', quantity: 2, unit_price: 399, unit_cost: 245, line_total: 798 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555510', product_id: '33333333-3333-3333-3333-333333333308', product_name: 'Mysore Pak', quantity: 1, unit_price: 449, unit_cost: 275, line_total: 449 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555511', product_id: '33333333-3333-3333-3333-333333333304', product_name: 'Gunpowder Podi (Milagai Podi)', quantity: 1, unit_price: 179, unit_cost: 88, line_total: 179 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555511', product_id: '33333333-3333-3333-3333-333333333305', product_name: 'Murukku (Chakli)', quantity: 2, unit_price: 149, unit_cost: 73, line_total: 298 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555512', product_id: '33333333-3333-3333-3333-333333333301', product_name: 'Avakaya Mango Pickle', quantity: 1, unit_price: 299, unit_cost: 167, line_total: 299 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555512', product_id: '33333333-3333-3333-3333-333333333303', product_name: 'Homemade Sambar Powder', quantity: 1, unit_price: 199, unit_cost: 100, line_total: 199 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555512', product_id: '33333333-3333-3333-3333-333333333305', product_name: 'Murukku (Chakli)', quantity: 1, unit_price: 149, unit_cost: 73, line_total: 149 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555512', product_id: '33333333-3333-3333-3333-333333333304', product_name: 'Gunpowder Podi (Milagai Podi)', quantity: 1, unit_price: 179, unit_cost: 88, line_total: 179 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555513', product_id: '33333333-3333-3333-3333-333333333306', product_name: 'Boondi Ladoo', quantity: 1, unit_price: 399, unit_cost: 245, line_total: 399 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555513', product_id: '33333333-3333-3333-3333-333333333303', product_name: 'Homemade Sambar Powder', quantity: 1, unit_price: 199, unit_cost: 100, line_total: 199 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555514', product_id: '33333333-3333-3333-3333-333333333301', product_name: 'Avakaya Mango Pickle', quantity: 1, unit_price: 299, unit_cost: 167, line_total: 299 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555514', product_id: '33333333-3333-3333-3333-333333333308', product_name: 'Mysore Pak', quantity: 1, unit_price: 449, unit_cost: 275, line_total: 449 },
    { id: uuid(), order_id: '55555555-5555-5555-5555-555555555515', product_id: '33333333-3333-3333-3333-333333333301', product_name: 'Avakaya Mango Pickle', quantity: 1, unit_price: 299, unit_cost: 167, line_total: 299 },
  ] as Array<Record<string, any>>,

  product_reviews: [
    { id: uuid(), business_id: DEMO_BIZ_ID, product_id: '33333333-3333-3333-3333-333333333301', customer_id: '44444444-4444-4444-4444-444444444401', rating: 5, title: "Exactly like my grandmother's", comment: 'The mango pieces are generous and the mustard flavour is spot on. Oil quality is clearly premium. Will order again.', status: 'Approved', is_verified_purchase: true, created_at: daysAgoIso(30) },
    { id: uuid(), business_id: DEMO_BIZ_ID, product_id: '33333333-3333-3333-3333-333333333301', customer_id: '44444444-4444-4444-4444-444444444403', rating: 5, title: 'Best avakaya I have bought online', comment: 'Arrived leak-proof and fresh. Spicy level is perfect. Packing could use one more seal though.', status: 'Approved', is_verified_purchase: true, created_at: daysAgoIso(22) },
    { id: uuid(), business_id: DEMO_BIZ_ID, product_id: '33333333-3333-3333-3333-333333333306', customer_id: '44444444-4444-4444-4444-444444444403', rating: 4, title: 'Fresh and soft', comment: 'Ladoos were soft and fresh. Slightly sweeter than I prefer but the family loved them.', status: 'Approved', is_verified_purchase: true, created_at: daysAgoIso(18) },
    { id: uuid(), business_id: DEMO_BIZ_ID, product_id: '33333333-3333-3333-3333-333333333305', customer_id: '44444444-4444-4444-4444-444444444402', rating: 5, title: 'Super crunchy', comment: 'Chakli stayed crunchy till the last piece. Light and not oily.', status: 'Approved', is_verified_purchase: true, created_at: daysAgoIso(14) },
    { id: uuid(), business_id: DEMO_BIZ_ID, product_id: '33333333-3333-3333-3333-333333333303', customer_id: '44444444-4444-4444-4444-444444444402', rating: 4, title: 'Aromatic', comment: 'Sambar smells wonderful. Requires slightly more quantity per litre compared to store brands, but taste is better.', status: 'Approved', is_verified_purchase: true, created_at: daysAgoIso(10) },
    { id: uuid(), business_id: DEMO_BIZ_ID, product_id: '33333333-3333-3333-3333-333333333302', customer_id: '44444444-4444-4444-4444-444444444401', rating: 3, title: 'Good taste but packaging leaked', comment: 'Taste is authentic but the inner seal was slightly open on arrival. Please improve packaging.', status: 'Approved', is_verified_purchase: true, created_at: daysAgoIso(7) },
    { id: uuid(), business_id: DEMO_BIZ_ID, product_id: '33333333-3333-3333-3333-333333333308', customer_id: '44444444-4444-4444-4444-444444444403', rating: 5, title: 'Melt in mouth', comment: 'Perfect ghee flavour, not too sweet. Requesting a smaller 250g pack option.', status: 'Approved', is_verified_purchase: true, created_at: daysAgoIso(4) },
    { id: uuid(), business_id: DEMO_BIZ_ID, product_id: '33333333-3333-3333-3333-333333333301', customer_id: '44444444-4444-4444-4444-444444444405', rating: 4, title: 'Tasty', comment: 'Good pickle, delivery took longer than expected to Kochi.', status: 'Pending', is_verified_purchase: true, created_at: daysAgoIso(2) },
  ] as Array<Record<string, any>>,

  campaigns: [
    {
      id: '66666666-6666-6666-6666-666666666601',
      business_id: DEMO_BIZ_ID,
      product_id: '33333333-3333-3333-3333-333333333301',
      name: 'Diwali Avakaya Gift Push',
      objective: 'Sales',
      target_audience: 'Families buying festive gifting pickles',
      budget: 5000,
      duration_days: 14,
      channel: 'Instagram',
      status: 'Active',
      start_date: '2026-10-10',
      end_date: '2026-10-24',
      schedule: { posts: [{ date: '2026-10-10', channel: 'Instagram', type: 'Reel' }, { date: '2026-10-14', channel: 'WhatsApp', type: 'Broadcast' }, { date: '2026-10-19', channel: 'Facebook', type: 'Ad' }] },
      strategy: { strategy: 'Position avakaya as a festive gift for families living away from home.', offers: 'Bundle 2 jars at ₹549' },
      content: { headline: 'Gift the taste of home this Diwali', cta: 'Order now' },
      metrics: { impressions: 12400, clicks: 860, conversions: 42, revenue: 18400, spend: 4200 },
      ai_generated: true,
      created_at: daysAgoIso(60),
    },
    {
      id: '66666666-6666-6666-6666-666666666602',
      business_id: DEMO_BIZ_ID,
      product_id: null,
      name: 'Sweets Awareness - Chennai',
      objective: 'Awareness',
      target_audience: 'Chennai dessert lovers',
      budget: 3000,
      duration_days: 10,
      channel: 'Facebook',
      status: 'Completed',
      start_date: '2026-09-01',
      end_date: '2026-09-11',
      schedule: { posts: [{ date: '2026-09-01', channel: 'Facebook', type: 'Post' }, { date: '2026-09-06', channel: 'Instagram', type: 'Story' }] },
      strategy: { strategy: 'Build awareness of fresh homemade sweets in Chennai.', offers: 'Free delivery over ₹799' },
      content: { headline: 'Fresh homemade sweets, delivered same day', cta: 'Shop sweets' },
      metrics: { impressions: 8600, clicks: 410, conversions: 18, revenue: 8100, spend: 2800 },
      ai_generated: true,
      created_at: daysAgoIso(95),
    },
    {
      id: '66666666-6666-6666-6666-666666666603',
      business_id: DEMO_BIZ_ID,
      product_id: null,
      name: 'Monsoon Spice Refill Reminder',
      objective: 'Retention',
      target_audience: 'Repeat spice buyers',
      budget: 1500,
      duration_days: 7,
      channel: 'WhatsApp',
      status: 'Draft',
      start_date: null,
      end_date: null,
      schedule: {},
      strategy: { strategy: 'Remind repeat buyers to refill sambar and podi stocks.', offers: '10% repeat order discount' },
      content: {},
      metrics: {},
      ai_generated: false,
      created_at: daysAgoIso(15),
    },
  ] as Array<Record<string, any>>,

  campaign_performance: [
    { id: uuid(), campaign_id: '66666666-6666-6666-6666-666666666601', business_id: DEMO_BIZ_ID, date: '2026-10-10', impressions: 3200, reach: 2800, clicks: 210, conversions: 9, revenue: 4100, spend: 900 },
    { id: uuid(), campaign_id: '66666666-6666-6666-6666-666666666601', business_id: DEMO_BIZ_ID, date: '2026-10-12', impressions: 4100, reach: 3600, clicks: 290, conversions: 14, revenue: 6300, spend: 1300 },
    { id: uuid(), campaign_id: '66666666-6666-6666-6666-666666666601', business_id: DEMO_BIZ_ID, date: '2026-10-15', impressions: 2900, reach: 2500, clicks: 180, conversions: 8, revenue: 3600, spend: 1000 },
    { id: uuid(), campaign_id: '66666666-6666-6666-6666-666666666601', business_id: DEMO_BIZ_ID, date: '2026-10-19', impressions: 2200, reach: 1900, clicks: 180, conversions: 11, revenue: 4400, spend: 1000 },
    { id: uuid(), campaign_id: '66666666-6666-6666-6666-666666666602', business_id: DEMO_BIZ_ID, date: '2026-09-01', impressions: 4400, reach: 3900, clicks: 210, conversions: 9, revenue: 4000, spend: 1400 },
    { id: uuid(), campaign_id: '66666666-6666-6666-6666-666666666602', business_id: DEMO_BIZ_ID, date: '2026-09-06', impressions: 4200, reach: 3700, clicks: 200, conversions: 9, revenue: 4100, spend: 1400 },
  ] as Array<Record<string, any>>,

  customer_segments: [] as Array<Record<string, any>>,

  loyalty_rules: new Map<string, typeof DEFAULT_LOYALTY_RULES>(),

  loyalty_transactions: [
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', order_id: '55555555-5555-5555-5555-555555555501', points: 87, type: 'earned', balance_after: 87, description: 'Points for order MM-250601-A1B2C3', created_at: daysAgoIso(150) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', order_id: '55555555-5555-5555-5555-555555555503', points: 57, type: 'earned', balance_after: 144, description: 'Points for order MM-250701-G7H8I9', created_at: daysAgoIso(120) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', order_id: '55555555-5555-5555-5555-555555555506', points: 84, type: 'earned', balance_after: 228, description: 'Points for order MM-250821-P7Q8R9', created_at: daysAgoIso(70) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', order_id: '55555555-5555-5555-5555-555555555509', points: 104, type: 'earned', balance_after: 332, description: 'Points for order MM-250928-Y7Z8A9', created_at: daysAgoIso(32) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', order_id: null, points: 100, type: 'redeemed', balance_after: 232, description: 'Redeemed 100 points as ₹100 discount', created_at: daysAgoIso(20) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444401', order_id: '55555555-5555-5555-5555-555555555513', points: 59, type: 'earned', balance_after: 291, description: 'Points for order MM-251027-K1L2M3', created_at: daysAgoIso(3) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', order_id: '55555555-5555-5555-5555-555555555502', points: 79, type: 'earned', balance_after: 79, description: 'Points for order MM-250612-D4E5F6', created_at: daysAgoIso(138) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', order_id: '55555555-5555-5555-5555-555555555505', points: 104, type: 'earned', balance_after: 183, description: 'Points for order MM-250805-M4N5O6', created_at: daysAgoIso(86) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', order_id: null, points: 150, type: 'redeemed', balance_after: 33, description: 'Redeemed 150 points as ₹150 discount', created_at: daysAgoIso(50) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', order_id: '55555555-5555-5555-5555-555555555508', points: 97, type: 'earned', balance_after: 130, description: 'Points for order MM-250915-V4W5X6', created_at: daysAgoIso(45) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', order_id: '55555555-5555-5555-5555-555555555510', points: 109, type: 'earned', balance_after: 239, description: 'Points for order MM-251005-B1C2D3', created_at: daysAgoIso(25) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444403', order_id: '55555555-5555-5555-5555-555555555512', points: 84, type: 'earned', balance_after: 323, description: 'Points for order MM-251021-H7I8J9', created_at: daysAgoIso(9) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444402', order_id: '55555555-5555-5555-5555-555555555504', points: 47, type: 'earned', balance_after: 47, description: 'Points for order MM-250718-J1K2L3', created_at: daysAgoIso(103) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444402', order_id: '55555555-5555-5555-5555-555555555507', points: 64, type: 'earned', balance_after: 111, description: 'Points for order MM-250902-S1T2U3', created_at: daysAgoIso(58) },
    { id: uuid(), business_id: DEMO_BIZ_ID, customer_id: '44444444-4444-4444-4444-444444444402', order_id: '55555555-5555-5555-5555-555555555511', points: 47, type: 'earned', balance_after: 158, description: 'Points for order MM-251014-E4F5G6', created_at: daysAgoIso(16) },
  ] as Array<Record<string, any>>,

  referrals: [
    { id: uuid(), business_id: DEMO_BIZ_ID, code: 'ANANYA50', referrer_customer_id: '44444444-4444-4444-4444-444444444401', referred_customer_id: '44444444-4444-4444-4444-444444444405', status: 'Completed', reward_points: 100, reward_amount: 100, created_at: daysAgoIso(165) },
    { id: uuid(), business_id: DEMO_BIZ_ID, code: 'MEERA75', referrer_customer_id: '44444444-4444-4444-4444-444444444403', referred_customer_id: null, status: 'Pending', reward_points: 75, reward_amount: 75, created_at: daysAgoIso(12) },
  ] as Array<Record<string, any>>,

  ai_recommendations: [
    { id: uuid(), business_id: DEMO_BIZ_ID, type: 'inventory', title: 'Low stock alert: Gongura Pickle and Gunpowder Podi', body: 'Gongura Pickle (4 units) and Gunpowder Podi (3 units) are below their low-stock thresholds. Both had sales in the last 30 days — restock before the weekend rush.', data: { products: ['Gongura Pickle', 'Gunpowder Podi (Milagai Podi)'] }, priority: 'high', status: 'new', created_at: daysAgoIso(2) },
    { id: uuid(), business_id: DEMO_BIZ_ID, type: 'bundle', title: 'Customers often buy Avakaya with Sambar Powder', body: '12 orders in the last 90 days contained both Avakaya Mango Pickle and Homemade Sambar Powder. A combo at ₹449 (saving ₹49) could lift average order value.', data: { combo: ['Avakaya Mango Pickle', 'Homemade Sambar Powder'], suggested_price: 449 }, priority: 'medium', status: 'new', created_at: daysAgoIso(3) },
    { id: uuid(), business_id: DEMO_BIZ_ID, type: 'customers', title: '2 customers are at risk of churning', body: 'Sneha Nair has not ordered in 150 days. A win-back offer of 15% could recover ₹560 in lifetime value.', data: { customers: ['Sneha Nair'] }, priority: 'medium', status: 'new', created_at: daysAgoIso(4) },
  ] as Array<Record<string, any>>,

  product_bundles: [] as Array<Record<string, any>>,
  bundle_items: [] as Array<Record<string, any>>,
  marketing_contents: [] as Array<Record<string, any>>,
  inventory_transactions: [] as Array<Record<string, any>>,
  notifications: [] as Array<Record<string, any>>,
};

export function calculateProductMargin(p: Record<string, any>) {
  const price = Number(p.price || 0);
  const cost =
    Number(p.production_cost || 0) +
    Number(p.packaging_cost || 0) +
    Number(p.delivery_cost || 0);
  const profit = Math.round((price - cost) * 100) / 100;
  const margin = price ? Math.round((profit / price) * 10000) / 100 : 0;
  return {
    total_cost: Math.round(cost * 100) / 100,
    estimated_profit: profit,
    profit_margin_percent: margin,
    is_loss_making: profit < 0,
  };
}

export function serializeProduct(p: Record<string, any>, includePrivate = true) {
  const data: Record<string, any> = { ...p, ...calculateProductMargin(p) };
  const stock = Number(p.stock || 0);
  const threshold = Number(p.low_stock_threshold ?? 5);
  data.low_stock = stock > 0 && stock <= threshold;
  data.out_of_stock = stock === 0;
  if (!includePrivate) {
    for (const k of [
      'production_cost',
      'packaging_cost',
      'delivery_cost',
      'total_cost',
      'estimated_profit',
      'profit_margin_percent',
      'is_loss_making',
      'low_stock_threshold',
    ]) {
      delete data[k];
    }
  }
  return data;
}

export function serializeBusiness(b: Record<string, any>) {
  return {
    id: b.id,
    owner_id: b.owner_id,
    name: b.name,
    description: b.description ?? null,
    category: b.category ?? null,
    location: b.location ?? null,
    contact_number: b.contact_number ?? null,
    email: b.email ?? null,
    logo_url: b.logo_url ?? null,
    website: b.website ?? null,
    social_instagram: b.social_instagram ?? null,
    social_facebook: b.social_facebook ?? null,
    social_whatsapp: b.social_whatsapp ?? null,
    target_customer_group: b.target_customer_group ?? null,
    marketing_language: b.marketing_language ?? 'English',
    currency: b.currency || 'INR',
    is_active: b.is_active ?? true,
    created_at: b.created_at,
    updated_at: b.updated_at,
  };
}

export function orderSummary(order: Record<string, any>, items?: Array<Record<string, any>>) {
  const out: Record<string, any> = {
    id: order.id,
    order_number: order.order_number,
    business_id: order.business_id,
    customer_id: order.customer_id ?? null,
    status: order.status,
    subtotal: Number(order.subtotal || 0),
    discount: Number(order.discount || 0),
    delivery_fee: Number(order.delivery_fee || 0),
    total: Number(order.total || 0),
    points_earned: Number(order.points_earned || 0),
    points_redeemed: Number(order.points_redeemed || 0),
    payment_method: order.payment_method,
    payment_status: order.payment_status,
    payment_reference: order.payment_reference ?? null,
    customer_name: order.customer_name,
    customer_email: order.customer_email ?? null,
    delivery_address: order.delivery_address ?? null,
    delivery_city: order.delivery_city ?? null,
    delivery_phone: order.delivery_phone ?? null,
    notes: order.notes ?? null,
    cancelled_reason: order.cancelled_reason ?? null,
    placed_at: order.placed_at,
    updated_at: order.updated_at ?? null,
  };
  if (items) {
    out.items = items.map((i) => ({
      id: i.id,
      product_id: i.product_id,
      product_name: i.product_name,
      quantity: Number(i.quantity || 0),
      unit_price: Number(i.unit_price || 0),
      line_total: Number(i.line_total || 0),
    }));
  }
  return out;
}

export function getRulesFor(businessId: string) {
  const saved = db.loyalty_rules.get(businessId);
  return saved ? { ...DEFAULT_LOYALTY_RULES, ...saved } : { ...DEFAULT_LOYALTY_RULES };
}

function hydrateStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    for (const [k, v] of Object.entries(parsed)) {
      if (k === 'loyalty_rules' && v && typeof v === 'object') {
        db.loyalty_rules = new Map(Object.entries(v));
      } else if (Array.isArray((db as any)[k]) && Array.isArray(v)) {
        (db as any)[k] = v;
      }
    }
    for (const p of db.products) {
      if (!p.image_url && SEEDED_PRODUCT_IMAGES[p.id]) {
        p.image_url = SEEDED_PRODUCT_IMAGES[p.id];
      }
    }
  } catch {
    /* keep seeded in-memory store */
  }
}

export function persistStore() {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const snapshot: Record<string, any> = {};
    for (const [k, v] of Object.entries(db)) {
      snapshot[k] = v instanceof Map ? Object.fromEntries(v) : v;
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    /* ignore write errors in read-only environments */
  }
}

hydrateStore();
