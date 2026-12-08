import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import {
  db,
  uuid,
  signToken,
  verifyToken,
  hashPassword,
  verifyPassword,
  getRulesFor,
  levelFor,
  serializeProduct,
  serializeBusiness,
  orderSummary,
  persistStore,
  DEFAULT_LOYALTY_RULES,
} from './store';
import {
  computeDashboard,
  generateInsights,
  calculatePricing,
  generateBundles,
  computeSegments,
  reviewRecommendations,
} from './analytics';
import {
  isGeminiConfigured,
  generateJson,
  screenClaims,
  enforceSchema,
  SAFE_CLAIM_NOTE,
  Type,
} from './gemini';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function detectImageMime(buf: Buffer): string | null {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a') {
    return 'image/gif';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

function sanitizeExternalUrl(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const raw = String(val).trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    /* reject malformed or unsafe scheme */
  }
  return null;
}

function sanitizeImageUrl(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const raw = String(val).trim();
  if (!raw) return null;
  if (raw.startsWith('/src/assets/images/') && !raw.includes('..')) return raw;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(raw)) return raw;
  return sanitizeExternalUrl(raw);
}

function phoneDigitsMatch(a: unknown, b: unknown): boolean {
  const da = String(a || '').replace(/\D/g, '');
  const dbNum = String(b || '').replace(/\D/g, '');
  if (!da || !dbNum) return false;
  if (da === dbNum) return true;
  if (da.length >= 10 && dbNum.length >= 10) {
    return da.slice(-10) === dbNum.slice(-10);
  }
  return false;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      const err = new Error('Only JPEG, PNG, WebP or GIF images are allowed') as Error & {
        status?: number;
        code?: string;
      };
      err.status = 400;
      err.code = 'validation_error';
      cb(err);
    }
  },
});

function ok(res: Response, data?: any, message?: string, status = 200, meta?: any) {
  const body: Record<string, any> = { success: true };
  if (message) body.message = message;
  if (data !== undefined) body.data = data;
  if (meta) body.meta = meta;
  return res.status(status).json(body);
}

function fail(res: Response, message: string, status = 400, code = 'error', details?: any) {
  const body: Record<string, any> = {
    success: false,
    error: { code, message },
  };
  if (details) body.error.details = details;
  return res.status(status).json(body);
}

function paginated(
  res: Response,
  items: any[],
  total: number,
  page: number,
  perPage: number,
  extra?: Record<string, any>
) {
  const meta: Record<string, any> = {
    total,
    page,
    per_page: perPage,
    pages: perPage ? Math.max(1, Math.ceil(total / perPage)) : 1,
    ...(extra || {}),
  };
  return ok(res, items, undefined, 200, meta);
}

interface AuthedRequest extends Request {
  user?: { id: string; email: string };
}

function getBearerUser(req: Request): { id: string; email: string } | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const decoded = verifyToken(token);
  if (!decoded) return null;
  const exists = db.users.find((u) => u.id === decoded.id && u.email === decoded.email);
  return exists ? { id: exists.id, email: exists.email } : null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = getBearerUser(req);
  if (!user) {
    return fail(res, 'Authentication required. Please sign in.', 401, 'unauthorized');
  }
  req.user = user;
  next();
}

function fetchOwnedBusiness(businessId: string, userId: string, res: Response) {
  const biz = db.businesses.find((b) => b.id === businessId);
  if (!biz) {
    fail(res, 'Business not found', 404, 'not_found');
    return null;
  }
  if (biz.owner_id !== userId) {
    fail(res, 'You do not have access to this business', 403, 'forbidden');
    return null;
  }
  return biz;
}

function resolveBusinessId(req: AuthedRequest, res: Response): string | null {
  const bid = (req.query.business_id as string) || req.body?.business_id;
  if (!bid) {
    const first = db.businesses.find((b) => b.owner_id === req.user!.id);
    if (!first) {
      fail(
        res,
        'Create a business profile first — analytics need your sales data.',
        400,
        'validation_error'
      );
      return null;
    }
    return first.id;
  }
  const biz = fetchOwnedBusiness(bid, req.user!.id, res);
  return biz ? biz.id : null;
}

const TONE_PRESETS: Record<string, string> = {
  professional: 'Professional, trustworthy and polished brand tone.',
  friendly: 'Warm, friendly and conversational — like a neighbour recommending it.',
  emotional: 'Emotional and nostalgic, evoking home, family and tradition.',
  festival: 'Festive, celebratory and joyful, suited to an Indian festival occasion.',
  offer: 'Urgency-driven limited-time offer tone, exciting but never deceptive.',
  premium: 'Premium, elegant and understated luxury tone.',
};

const POSTER_TYPES: Record<string, string> = {
  social_post: 'A social media post promoting this product',
  discount_banner: 'A discount / offer banner',
  festival_campaign: 'A festival campaign creative',
  product_launch: 'A new product launch creative',
  whatsapp_status: 'A WhatsApp status image concept',
  facebook_ad: 'A Facebook advertisement creative',
};

const SHARE_KINDS: Record<string, string> = {
  whatsapp_promo: 'A short WhatsApp promotional message for a product',
  share_link_message: 'A message to share a product link',
  festival_greeting: 'A festival greeting that softly promotes the product range',
  follow_up: 'A polite follow-up message to a customer who bought recently',
  repeat_reminder: 'A gentle repeat-purchase reminder',
  launch_announcement: 'A product launch announcement',
  customer_thanks: 'A thank-you message after an order',
};

const FESTIVALS_2026 = [
  { name: 'Makar Sankranti / Pongal', date: '2026-01-14', region: 'All India', days: 3, themes: ['Til-gul gifts', 'Sweet boxes', 'Harvest specials'] },
  { name: 'Vasant Panchami', date: '2026-02-03', region: 'North India', days: 2, themes: ['Yellow-themed gift packs'] },
  { name: 'Maha Shivratri', date: '2026-02-15', region: 'All India', days: 2, themes: ['Fasting snacks', 'Dry-fruit sweets'] },
  { name: 'Ramadan begins', date: '2026-02-18', region: 'All India', days: 30, themes: ['Iftar snack boxes', 'Date & dry-fruit combos'] },
  { name: 'Holi', date: '2026-03-04', region: 'All India', days: 4, themes: ['Gujiya', 'Thandai mixes', 'Snack hampers'] },
  { name: 'Ugadi', date: '2026-03-20', region: 'South India', days: 3, themes: ['Ugadi pachadi ingredients', 'Festival sweets'] },
  { name: 'Eid al-Fitr', date: '2026-03-20', region: 'All India', days: 4, themes: ['Sheer khurma kits', 'Gift boxes'] },
  { name: 'Akshaya Tritiya', date: '2026-04-20', region: 'All India', days: 2, themes: ['Premium gift boxes'] },
  { name: 'Buddha Purnima', date: '2026-05-01', region: 'All India', days: 1, themes: ['Light sweets'] },
  { name: 'Independence Day', date: '2026-08-15', region: 'All India', days: 2, themes: ['Tricolour themed snacks'] },
  { name: 'Onam', date: '2026-08-26', region: 'Kerala', days: 5, themes: ['Sadya ingredients', 'Banana chips'] },
  { name: 'Raksha Bandhan', date: '2026-08-27', region: 'All India', days: 4, themes: ['Sister-brother gift combos', 'Sweet boxes'] },
  { name: 'Ganesh Chaturthi', date: '2026-08-27', region: 'West India', days: 5, themes: ['Modak', 'Prasad boxes'] },
  { name: 'Navratri begins', date: '2026-09-21', region: 'All India', days: 9, themes: ['Fasting food range', 'Garba night snacks'] },
  { name: 'Dussehra', date: '2026-10-01', region: 'All India', days: 3, themes: ['Festive gift hampers'] },
  { name: 'Diwali', date: '2026-10-20', region: 'All India', days: 7, themes: ['Sweets boxes', 'Dry-fruit hampers', 'Gift combos', 'Family snack packs'] },
  { name: 'Chhath Puja', date: '2026-10-26', region: 'Bihar / UP', days: 3, themes: ['Thekua', 'Fruit offerings'] },
  { name: 'Christmas', date: '2026-12-25', region: 'All India', days: 5, themes: ['Plum cakes', 'Gift jars', 'Cookie boxes'] },
];

export function createApiRouter(): Router {
  const api = Router();

  api.use((req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      res.on('finish', () => {
        if (res.statusCode < 400) persistStore();
      });
    }
    next();
  });

  // ------------------------------------------------------------------ Health
  api.get('/health', (_req, res) => {
    res.json({
      success: true,
      service: 'marketmate-ai-backend',
      supabase_configured: true,
      gemini_configured: isGeminiConfigured(),
      razorpay_configured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      environment: process.env.NODE_ENV || 'development',
    });
  });

  // ------------------------------------------------------------------ Auth
  api.post('/auth/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.full_name || '').trim();

    if (!email || !email.includes('@')) {
      return fail(res, 'A valid email address is required', 400, 'validation_error');
    }
    if (password.length < 8) {
      return fail(res, 'Password must be at least 8 characters long', 400, 'validation_error');
    }
    if (!fullName) {
      return fail(res, 'Your name is required', 400, 'validation_error');
    }
    if (db.users.some((u) => u.email === email)) {
      return fail(res, 'An account with this email already exists', 409, 'conflict');
    }

    const id = uuid();
    const user = { id, email, password_hash: hashPassword(password), full_name: fullName };
    db.users.push(user);
    db.profiles.push({
      id,
      full_name: fullName,
      phone: null,
      avatar_url: null,
      preferred_language: 'English',
    });

    const access_token = signToken({ id, email });
    return ok(
      res,
      {
        user: { id, email, full_name: fullName },
        access_token,
        refresh_token: access_token,
        expires_in: 604800,
        expires_at: Math.floor(Date.now() / 1000) + 604800,
      },
      'Account created successfully',
      201
    );
  });

  api.post('/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      return fail(res, 'Email and password are required', 400, 'validation_error');
    }
    const user = db.users.find((u) => u.email === email);
    const pwCheck = user ? verifyPassword(password, user.password_hash) : { ok: false, needsRehash: false };
    if (!user || !pwCheck.ok) {
      return fail(res, 'Incorrect email or password', 401, 'unauthorized');
    }
    if (pwCheck.needsRehash) {
      user.password_hash = hashPassword(password);
    }
    const access_token = signToken({ id: user.id, email: user.email });
    return ok(
      res,
      {
        access_token,
        refresh_token: access_token,
        expires_in: 604800,
        expires_at: Math.floor(Date.now() / 1000) + 604800,
        user: { id: user.id, email: user.email },
      },
      'Signed in successfully'
    );
  });

  api.post('/auth/refresh', (req, res) => {
    const token = req.body?.refresh_token;
    const decoded = verifyToken(token);
    if (!decoded) return fail(res, 'Session expired, please sign in again', 401, 'unauthorized');
    const user = db.users.find((u) => u.id === decoded.id && u.email === decoded.email);
    if (!user) return fail(res, 'Session expired, please sign in again', 401, 'unauthorized');
    const access_token = signToken({ id: user.id, email: user.email });
    return ok(res, { access_token, refresh_token: access_token, expires_in: 604800 });
  });

  api.post('/auth/logout', requireAuth, (_req, res) => ok(res, undefined, 'Signed out'));

  api.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.user!.id;
    const profile = db.profiles.find((p) => p.id === uid) || null;
    const businesses = db.businesses.filter((b) => b.owner_id === uid).map(serializeBusiness);
    return ok(res, {
      user: { id: uid, email: req.user!.email },
      profile,
      businesses,
    });
  });

  api.post('/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.user!.id;
    let profile = db.profiles.find((p) => p.id === uid);
    const updates: Record<string, any> = {};
    for (const k of ['full_name', 'phone', 'avatar_url', 'preferred_language']) {
      if (req.body?.[k] !== undefined && req.body?.[k] !== null) {
        updates[k] = req.body[k];
      }
    }
    if (profile) {
      Object.assign(profile, updates);
    } else {
      profile = { id: uid, ...updates };
      db.profiles.push(profile);
    }
    return ok(res, profile, 'Profile saved');
  });

  // ------------------------------------------------------------------ Business
  api.get('/business', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.businesses.filter((b) => b.owner_id === req.user!.id).map(serializeBusiness);
    return ok(res, rows);
  });

  api.post('/business', requireAuth, (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    if (name.length < 2) {
      return fail(res, 'Business name is required (at least 2 characters)', 400, 'validation_error');
    }
    const now = new Date().toISOString();
    const row = {
      id: uuid(),
      owner_id: req.user!.id,
      name,
      description: req.body?.description ?? null,
      category: req.body?.category ?? null,
      location: req.body?.location ?? null,
      contact_number: req.body?.contact_number ?? null,
      email: req.body?.email ?? null,
      logo_url: sanitizeImageUrl(req.body?.logo_url),
      website: sanitizeExternalUrl(req.body?.website),
      social_instagram: sanitizeExternalUrl(req.body?.social_instagram),
      social_facebook: sanitizeExternalUrl(req.body?.social_facebook),
      social_whatsapp: sanitizeExternalUrl(req.body?.social_whatsapp),
      target_customer_group: req.body?.target_customer_group ?? null,
      marketing_language: req.body?.marketing_language || 'English',
      currency: req.body?.currency || 'INR',
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    db.businesses.push(row);
    return ok(res, serializeBusiness(row), 'Business created', 201);
  });

  api.get('/business/:businessId', requireAuth, (req: AuthedRequest, res) => {
    const biz = fetchOwnedBusiness(String(req.params.businessId), req.user!.id, res);
    if (!biz) return;
    return ok(res, serializeBusiness(biz));
  });

  const updateBusinessHandler = (req: AuthedRequest, res: Response) => {
    const biz = fetchOwnedBusiness(String(req.params.businessId), req.user!.id, res);
    if (!biz) return;
    const allowed = [
      'name', 'description', 'category', 'location', 'contact_number', 'email',
      'logo_url', 'website', 'social_instagram', 'social_facebook', 'social_whatsapp',
      'target_customer_group', 'marketing_language', 'currency',
    ];
    const urlFields = new Set(['website', 'social_instagram', 'social_facebook', 'social_whatsapp']);
    let changed = false;
    for (const k of allowed) {
      if (req.body?.[k] !== undefined) {
        if (urlFields.has(k)) {
          const raw = String(req.body[k] ?? '').trim();
          const cleaned = sanitizeExternalUrl(raw);
          if (raw && !cleaned) {
            return fail(res, `${k} must start with http:// or https://`, 400, 'validation_error');
          }
          biz[k] = cleaned;
        } else if (k === 'logo_url') {
          biz[k] = sanitizeImageUrl(req.body[k]);
        } else {
          biz[k] = req.body[k];
        }
        changed = true;
      }
    }
    if (!changed) return fail(res, 'No fields to update', 400, 'validation_error');
    biz.updated_at = new Date().toISOString();
    return ok(res, serializeBusiness(biz), 'Business updated');
  };
  api.put('/business/:businessId', requireAuth, updateBusinessHandler);
  api.patch('/business/:businessId', requireAuth, updateBusinessHandler);

  api.delete('/business/:businessId', requireAuth, (req: AuthedRequest, res) => {
    const bizId = String(req.params.businessId);
    const biz = fetchOwnedBusiness(bizId, req.user!.id, res);
    if (!biz) return;
    db.businesses = db.businesses.filter((b) => b.id !== bizId);
    db.products = db.products.filter((p) => p.business_id !== bizId);
    db.customers = db.customers.filter((c) => c.business_id !== bizId);
    db.orders = db.orders.filter((o) => o.business_id !== bizId);
    db.campaigns = db.campaigns.filter((c) => c.business_id !== bizId);
    return ok(res, undefined, 'Business deleted');
  });

  api.post('/business/:businessId/logo', requireAuth, upload.single('file'), (req: AuthedRequest, res) => {
    const biz = fetchOwnedBusiness(String(req.params.businessId), req.user!.id, res);
    if (!biz) return;
    if (!req.file) return fail(res, "Attach the logo as a 'file' field", 400, 'validation_error');
    const mime = detectImageMime(req.file.buffer);
    if (!mime) return fail(res, 'Invalid or unsupported image file', 400, 'validation_error');
    const dataUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;
    biz.logo_url = dataUrl;
    biz.updated_at = new Date().toISOString();
    return ok(res, { logo_url: dataUrl }, 'Logo uploaded');
  });

  // ------------------------------------------------------------------ Products
  api.get('/products/categories', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string | undefined;
    let rows;
    if (bid) {
      if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
      rows = db.product_categories.filter((c) => c.business_id === bid);
    } else {
      const owned = new Set(db.businesses.filter((b) => b.owner_id === req.user!.id).map((b) => b.id));
      rows = db.product_categories.filter((c) => owned.has(c.business_id));
    }
    rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
    return ok(res, rows);
  });

  api.post('/products/categories', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    const name = String(req.body?.name || '').trim();
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!name) return fail(res, 'Category name is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    if (db.product_categories.some((c) => c.business_id === bid && c.name.toLowerCase() === name.toLowerCase())) {
      return fail(res, 'A category with this name already exists', 400, 'validation_error');
    }
    const row = { id: uuid(), business_id: bid, name, description: req.body?.description ?? null };
    db.product_categories.push(row);
    return ok(res, row, 'Category created', 201);
  });

  api.delete('/products/categories/:categoryId', requireAuth, (req: AuthedRequest, res) => {
    const cid = String(req.params.categoryId);
    const cat = db.product_categories.find((c) => c.id === cid);
    if (!cat) return fail(res, 'Category not found', 404, 'not_found');
    if (!fetchOwnedBusiness(cat.business_id, req.user!.id, res)) return;
    db.product_categories = db.product_categories.filter((c) => c.id !== cid);
    return ok(res, undefined, 'Category deleted');
  });

  api.get('/products/alerts/low-stock', requireAuth, (req: AuthedRequest, res) => {
    const owned = new Set(db.businesses.filter((b) => b.owner_id === req.user!.id).map((b) => b.id));
    const serialized = db.products.filter((p) => owned.has(p.business_id)).map((p) => serializeProduct(p));
    return ok(res, {
      low_stock: serialized.filter((p) => p.low_stock),
      out_of_stock: serialized.filter((p) => p.out_of_stock),
    });
  });

  api.get('/products/analytics/popular', requireAuth, (req: AuthedRequest, res) => {
    const bid = resolveBusinessId(req, res);
    if (!bid) return;
    const data = computeDashboard(bid);
    return ok(res, data.best_sellers);
  });

  api.get('/products', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string | undefined;
    const search = String(req.query.q || '').trim().toLowerCase();
    const categoryId = req.query.category_id as string | undefined;
    const lowStockOnly = req.query.low_stock === '1';
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(100, Math.max(1, Number(req.query.per_page || 50)));

    let rows: Array<Record<string, any>>;
    if (bid) {
      if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
      rows = db.products.filter((p) => p.business_id === bid);
    } else {
      const owned = new Set(db.businesses.filter((b) => b.owner_id === req.user!.id).map((b) => b.id));
      rows = db.products.filter((p) => owned.has(p.business_id));
    }

    if (categoryId) rows = rows.filter((p) => p.category_id === categoryId);
    if (search) {
      rows = rows.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(search) ||
          (p.description || '').toLowerCase().includes(search) ||
          (p.short_description || '').toLowerCase().includes(search)
      );
    }

    rows = [...rows].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    let serialized = rows.map((p) => serializeProduct(p));
    if (lowStockOnly) serialized = serialized.filter((p) => p.low_stock || p.out_of_stock);

    const total = serialized.length;
    const start = (page - 1) * perPage;
    const pageRows = serialized.slice(start, start + perPage);
    return paginated(res, pageRows, total, page, perPage, {
      low_stock_count: serialized.filter((p) => p.low_stock).length,
      out_of_stock_count: serialized.filter((p) => p.out_of_stock).length,
    });
  });

  api.post('/products', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    const name = String(req.body?.name || '').trim();
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (name.length < 2) return fail(res, 'Product name must be at least 2 characters', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;

    const row = {
      id: uuid(),
      business_id: bid,
      category_id: req.body?.category_id || null,
      name,
      description: req.body?.description ?? null,
      short_description: req.body?.short_description ?? null,
      price: Math.max(0, Number(req.body?.price ?? 0) || 0),
      production_cost: Math.max(0, Number(req.body?.production_cost ?? 0) || 0),
      packaging_cost: Math.max(0, Number(req.body?.packaging_cost ?? 0) || 0),
      delivery_cost: Math.max(0, Number(req.body?.delivery_cost ?? 0) || 0),
      stock: Math.max(0, Math.round(Number(req.body?.stock ?? 0) || 0)),
      low_stock_threshold: Math.max(0, Math.round(Number(req.body?.low_stock_threshold ?? 5) || 0)),
      image_url: sanitizeImageUrl(req.body?.image_url),
      ingredients: req.body?.ingredients ?? null,
      additional_info: req.body?.additional_info ?? null,
      manufacturing_date: req.body?.manufacturing_date ?? null,
      expiry_date: req.body?.expiry_date ?? null,
      weight: req.body?.weight ?? null,
      is_available: req.body?.is_available !== undefined ? Boolean(req.body.is_available) : true,
      is_published: req.body?.is_published !== undefined ? Boolean(req.body.is_published) : false,
      tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
      created_at: new Date().toISOString(),
    };
    db.products.push(row);
    if (row.stock > 0) {
      db.inventory_transactions.push({
        id: uuid(),
        business_id: bid,
        product_id: row.id,
        change: row.stock,
        type: 'restock',
        stock_after: row.stock,
        notes: 'Opening stock',
        created_at: new Date().toISOString(),
      });
    }
    return ok(res, serializeProduct(row), 'Product created', 201);
  });

  api.get('/products/:productId', requireAuth, (req: AuthedRequest, res) => {
    const p = db.products.find((x) => x.id === String(req.params.productId));
    if (!p) return fail(res, 'Product not found', 404, 'not_found');
    if (!fetchOwnedBusiness(p.business_id, req.user!.id, res)) return;
    return ok(res, serializeProduct(p));
  });

  const updateProductHandler = (req: AuthedRequest, res: Response) => {
    const p = db.products.find((x) => x.id === String(req.params.productId));
    if (!p) return fail(res, 'Product not found', 404, 'not_found');
    if (!fetchOwnedBusiness(p.business_id, req.user!.id, res)) return;

    const oldStock = Number(p.stock || 0);
    const fields = [
      'name', 'description', 'short_description', 'category_id', 'price',
      'production_cost', 'packaging_cost', 'delivery_cost', 'stock',
      'low_stock_threshold', 'image_url', 'ingredients', 'additional_info',
      'manufacturing_date', 'expiry_date', 'weight', 'is_available', 'is_published', 'tags',
    ];
    const nonNegNums = new Set(['price', 'production_cost', 'packaging_cost', 'delivery_cost', 'stock', 'low_stock_threshold']);
    let changed = false;
    for (const k of fields) {
      if (req.body?.[k] !== undefined) {
        if (k === 'image_url') {
          p[k] = sanitizeImageUrl(req.body[k]);
        } else if (nonNegNums.has(k)) {
          const val = Number(req.body[k]);
          if (!Number.isFinite(val) || val < 0) {
            return fail(res, `${k} must be a non-negative number`, 400, 'validation_error');
          }
          p[k] = k === 'stock' || k === 'low_stock_threshold' ? Math.round(val) : val;
        } else {
          p[k] = req.body[k];
        }
        changed = true;
      }
    }
    if (!changed) return fail(res, 'No fields to update', 400, 'validation_error');
    const newStock = Number(p.stock ?? oldStock);
    if (newStock !== oldStock) {
      db.inventory_transactions.push({
        id: uuid(),
        business_id: p.business_id,
        product_id: p.id,
        change: newStock - oldStock,
        type: 'adjustment',
        stock_after: newStock,
        notes: 'Manual stock update',
        created_at: new Date().toISOString(),
      });
    }
    return ok(res, serializeProduct(p), 'Product updated');
  };
  api.put('/products/:productId', requireAuth, updateProductHandler);
  api.patch('/products/:productId', requireAuth, updateProductHandler);

  api.delete('/products/:productId', requireAuth, (req: AuthedRequest, res) => {
    const pid = String(req.params.productId);
    const p = db.products.find((x) => x.id === pid);
    if (!p) return fail(res, 'Product not found', 404, 'not_found');
    if (!fetchOwnedBusiness(p.business_id, req.user!.id, res)) return;
    db.products = db.products.filter((x) => x.id !== pid);
    return ok(res, undefined, 'Product deleted');
  });

  api.post('/products/:productId/image', requireAuth, upload.single('file'), (req: AuthedRequest, res) => {
    const p = db.products.find((x) => x.id === String(req.params.productId));
    if (!p) return fail(res, 'Product not found', 404, 'not_found');
    if (!fetchOwnedBusiness(p.business_id, req.user!.id, res)) return;
    if (!req.file) return fail(res, "Attach the image as a 'file' field", 400, 'validation_error');
    const mime = detectImageMime(req.file.buffer);
    if (!mime) return fail(res, 'Invalid or unsupported image file', 400, 'validation_error');
    const dataUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;
    p.image_url = dataUrl;
    return ok(res, { image_url: dataUrl, product: serializeProduct(p) }, 'Image uploaded');
  });

  // ------------------------------------------------------------------ Orders
  function priceOrderItems(businessId: string, items: Array<{ product_id: string; quantity: number }>) {
    const errors: Array<{ product_id: string; message: string }> = [];
    const lines: Array<Record<string, any>> = [];
    let subtotal = 0;

    for (const it of items) {
      const qty = Number(it?.quantity);
      if (!Number.isInteger(qty) || qty <= 0 || qty > 500) {
        errors.push({
          product_id: String(it?.product_id || ''),
          message: 'Quantity must be a positive whole number (1–500)',
        });
        continue;
      }
      const product = db.products.find((p) => p.id === it.product_id && p.business_id === businessId);
      if (!product) {
        errors.push({ product_id: it.product_id, message: 'Product not found' });
        continue;
      }
      if (!product.is_available) {
        errors.push({ product_id: it.product_id, message: `${product.name} is currently unavailable` });
        continue;
      }
      const stock = Number(product.stock || 0);
      if (stock < qty) {
        errors.push({ product_id: it.product_id, message: `Only ${stock} left of ${product.name}` });
        continue;
      }
      const price = Number(product.price || 0);
      const lineTotal = Math.round(price * qty * 100) / 100;
      const unitCost =
        Math.round((Number(product.production_cost || 0) + Number(product.packaging_cost || 0)) * 100) / 100;
      lines.push({
        product_id: product.id,
        product_name: product.name,
        quantity: qty,
        unit_price: price,
        unit_cost: unitCost,
        line_total: lineTotal,
        stock,
      });
      subtotal += lineTotal;
    }
    return { subtotal: Math.round(subtotal * 100) / 100, lines, errors };
  }

  function redeemDiscount(points: number, rules: typeof DEFAULT_LOYALTY_RULES, subtotal: number) {
    if (points <= 0 || points < rules.min_redeem_points) return 0;
    const val = points * rules.rupee_per_point;
    const cap = subtotal * (rules.max_redeem_percent / 100);
    return Math.round(Math.min(val, cap) * 100) / 100;
  }

  api.post('/orders/quote', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!bid || !fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const { subtotal, lines, errors } = priceOrderItems(bid, items);
    if (errors.length) return fail(res, 'Some items could not be priced', 400, 'validation_error', errors);
    const rules = getRulesFor(bid);
    const discount = redeemDiscount(Number(req.body?.redeem_points || 0), rules, subtotal);
    const deliveryFee = subtotal < 500 ? 40 : 0;
    const total = Math.round((subtotal - discount + deliveryFee) * 100) / 100;
    const maxCap = subtotal * (rules.max_redeem_percent / 100);
    return ok(res, {
      lines,
      subtotal,
      discount,
      delivery_fee: deliveryFee,
      total,
      points_to_earn: Math.floor(total * rules.points_per_rupee),
      max_redeemable_points: Math.floor(maxCap / Math.max(rules.rupee_per_point, 0.01)),
    });
  });

  // Supports both authenticated owner order creation and public storefront checkout
  api.post('/orders', (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    const biz = db.businesses.find((b) => b.id === bid);
    if (!biz) return fail(res, 'Business not found', 404, 'not_found');

    const user = getBearerUser(req);
    if (user && biz.owner_id !== user.id) {
      return fail(res, 'You do not have access to this business', 403, 'forbidden');
    }

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!items.length) return fail(res, 'The cart is empty', 400, 'validation_error');

    const { subtotal, lines, errors } = priceOrderItems(bid, items);
    if (errors.length) return fail(res, 'Order could not be placed', 400, 'validation_error', errors);

    const rules = getRulesFor(bid);
    const customerEmail = req.body?.customer_email ? String(req.body.customer_email).trim().toLowerCase() : null;
    const customerName = String(req.body?.customer_name || '').trim() || 'Guest Customer';
    const deliveryPhone = req.body?.delivery_phone ? String(req.body.delivery_phone).trim() : null;

    let customer = customerEmail
      ? db.customers.find(
          (c) => c.business_id === bid && String(c.email || '').trim().toLowerCase() === customerEmail
        )
      : undefined;

    const requestedRedeem = Math.max(0, Math.floor(Number(req.body?.redeem_points || 0) || 0));
    const isOwner = Boolean(user && biz.owner_id === user.id);
    if (requestedRedeem > 0 && !isOwner) {
      if (!customer || !phoneDigitsMatch(customer.phone, deliveryPhone)) {
        return fail(
          res,
          'Matching customer email and phone are required to redeem loyalty points',
          400,
          'validation_error'
        );
      }
    }

    const existingPoints = Number(customer?.loyalty_points || 0);
    const redeemPts = Math.min(requestedRedeem, existingPoints);
    const discount = redeemDiscount(redeemPts, rules, subtotal);
    const deliveryFee = subtotal < 500 ? 40 : 0;
    const total = Math.round((subtotal - discount + deliveryFee) * 100) / 100;
    const pointsEarned = Math.floor(total * rules.points_per_rupee);

    const now = new Date().toISOString();
    if (!customer) {
      customer = {
        id: uuid(),
        business_id: bid,
        name: customerName,
        email: customerEmail,
        phone: deliveryPhone,
        address: req.body?.delivery_address ?? null,
        city: req.body?.delivery_city ?? null,
        marketing_consent: false,
        loyalty_points: 0,
        loyalty_level: 'Bronze',
        total_spent: 0,
        total_orders: 0,
        first_order_at: now,
        last_order_at: now,
        tags: [],
      };
      db.customers.push(customer);
    }

    const orderNum = `MM-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const allowedPayments = new Set(['COD', 'UPI', 'Bank Transfer', 'Razorpay', 'Card']);
    const rawMethod = String(req.body?.payment_method || 'COD').trim();
    const paymentMethod = allowedPayments.has(rawMethod) ? rawMethod : 'COD';

    const order = {
      id: uuid(),
      order_number: orderNum,
      business_id: bid,
      customer_id: customer.id,
      status: 'Pending',
      subtotal,
      discount,
      delivery_fee: deliveryFee,
      total,
      points_earned: pointsEarned,
      points_redeemed: redeemPts,
      payment_method: paymentMethod,
      payment_status: 'Pending',
      delivery_address: req.body?.delivery_address ?? null,
      delivery_city: req.body?.delivery_city ?? null,
      delivery_phone: deliveryPhone,
      customer_name: customerName,
      customer_email: customerEmail,
      notes: req.body?.notes ?? null,
      placed_at: now,
    };
    db.orders.push(order);

    const createdItems: Array<Record<string, any>> = [];
    for (const line of lines) {
      const oi = {
        id: uuid(),
        order_id: order.id,
        product_id: line.product_id,
        product_name: line.product_name,
        quantity: line.quantity,
        unit_price: line.unit_price,
        unit_cost: line.unit_cost,
        line_total: line.line_total,
      };
      db.order_items.push(oi);
      createdItems.push(oi);

      const prod = db.products.find((p) => p.id === line.product_id);
      if (prod) {
        prod.stock = Math.max(0, Number(prod.stock || 0) - line.quantity);
        db.inventory_transactions.push({
          id: uuid(),
          business_id: bid,
          product_id: line.product_id,
          change: -line.quantity,
          type: 'sale',
          stock_after: prod.stock,
          notes: `Order ${orderNum}`,
          created_at: now,
        });
      }
    }

    const balance = existingPoints - redeemPts + pointsEarned;
    if (redeemPts > 0) {
      db.loyalty_transactions.push({
        id: uuid(),
        business_id: bid,
        customer_id: customer.id,
        order_id: order.id,
        points: -redeemPts,
        type: 'redeemed',
        balance_after: existingPoints - redeemPts,
        description: `Redeemed on order ${orderNum}`,
        created_at: now,
      });
    }
    if (pointsEarned > 0) {
      db.loyalty_transactions.push({
        id: uuid(),
        business_id: bid,
        customer_id: customer.id,
        order_id: order.id,
        points: pointsEarned,
        type: 'earned',
        balance_after: balance,
        description: `Points for order ${orderNum}`,
        created_at: now,
      });
    }
    customer.loyalty_points = balance;
    customer.loyalty_level = levelFor(balance, rules);
    customer.total_orders = Number(customer.total_orders || 0) + 1;
    customer.total_spent = Math.round((Number(customer.total_spent || 0) + total) * 100) / 100;
    customer.last_order_at = now;
    if (!customer.first_order_at) customer.first_order_at = now;

    if (req.body?.referral_code) {
      const code = String(req.body.referral_code).trim().toUpperCase();
      const ref = db.referrals.find(
        (r) => r.business_id === bid && r.code === code && r.status === 'Pending' && !r.referred_customer_id
      );
      if (ref) {
        ref.referred_customer_id = customer.id;
        ref.status = 'Completed';
      }
    }

    return ok(res, orderSummary(order, createdItems), 'Order placed successfully', 201);
  });

  api.get('/orders', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;

    const status = req.query.status as string | undefined;
    const q = String(req.query.q || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(100, Math.max(1, Number(req.query.per_page || 50)));

    let rows = db.orders.filter((o) => o.business_id === bid);
    const counts: Record<string, number> = {
      Pending: 0,
      Confirmed: 0,
      Preparing: 0,
      Shipped: 0,
      Delivered: 0,
      Cancelled: 0,
    };
    for (const o of rows) counts[o.status] = (counts[o.status] || 0) + 1;

    if (status) rows = rows.filter((o) => o.status === status);
    if (q) {
      rows = rows.filter(
        (o) =>
          (o.order_number || '').toLowerCase().includes(q) ||
          (o.customer_name || '').toLowerCase().includes(q) ||
          (o.customer_email || '').toLowerCase().includes(q) ||
          (o.delivery_phone || '').toLowerCase().includes(q)
      );
    }

    rows = [...rows].sort((a, b) => String(b.placed_at).localeCompare(String(a.placed_at)));
    const total = rows.length;
    const start = (page - 1) * perPage;
    const pageRows = rows.slice(start, start + perPage).map((o) => {
      const items = db.order_items.filter((i) => i.order_id === o.id);
      return orderSummary(o, items);
    });

    return paginated(res, pageRows, total, page, perPage, { status_counts: counts });
  });

  api.get('/orders/:orderId', requireAuth, (req: AuthedRequest, res) => {
    const order = db.orders.find((o) => o.id === String(req.params.orderId));
    if (!order) return fail(res, 'Order not found', 404, 'not_found');
    if (!fetchOwnedBusiness(order.business_id, req.user!.id, res)) return;
    const items = db.order_items.filter((i) => i.order_id === order.id);
    return ok(res, orderSummary(order, items));
  });

  const orderStatusHandler = (req: AuthedRequest, res: Response) => {
    const order = db.orders.find((o) => o.id === String(req.params.orderId));
    if (!order) return fail(res, 'Order not found', 404, 'not_found');
    if (!fetchOwnedBusiness(order.business_id, req.user!.id, res)) return;

    const valid = ['Pending', 'Confirmed', 'Preparing', 'Shipped', 'Delivered', 'Cancelled'];
    const status = req.body?.status;
    if (!valid.includes(status)) {
      return fail(res, `status must be one of ${valid.join(', ')}`, 400, 'validation_error');
    }

    const prevStatus = order.status;
    order.status = status;
    order.updated_at = new Date().toISOString();
    if (status === 'Cancelled') {
      order.cancelled_reason = String(req.body?.reason || 'Cancelled by owner').slice(0, 500);
      if (order.payment_status === 'Paid') order.payment_status = 'Refunded';
      if (prevStatus !== 'Cancelled') {
        const items = db.order_items.filter((i) => i.order_id === order.id);
        for (const it of items) {
          const prod = db.products.find((p) => p.id === it.product_id);
          if (prod) {
            prod.stock = Number(prod.stock || 0) + Number(it.quantity || 0);
          }
        }
      }
    }
    if (status === 'Delivered' && req.body?.mark_paid !== false) {
      order.payment_status = 'Paid';
    }
    return ok(res, orderSummary(order), `Order marked ${status}`);
  };
  api.patch('/orders/:orderId/status', requireAuth, orderStatusHandler);
  api.post('/orders/:orderId/status', requireAuth, orderStatusHandler);

  api.patch('/orders/:orderId', requireAuth, (req: AuthedRequest, res) => {
    const order = db.orders.find((o) => o.id === String(req.params.orderId));
    if (!order) return fail(res, 'Order not found', 404, 'not_found');
    if (!fetchOwnedBusiness(order.business_id, req.user!.id, res)) return;
    const allowed = [
      'delivery_address', 'delivery_city', 'delivery_phone', 'notes',
      'customer_name', 'customer_email', 'payment_method', 'payment_status', 'payment_reference',
    ];
    let changed = false;
    for (const k of allowed) {
      if (req.body?.[k] !== undefined && req.body?.[k] !== null) {
        if (k === 'payment_reference') {
          const raw = String(req.body[k]).trim();
          const cleaned = sanitizeExternalUrl(raw);
          if (raw && !cleaned) {
            return fail(res, 'payment_reference must be a valid http(s) URL', 400, 'validation_error');
          }
          order[k] = cleaned;
        } else {
          order[k] = req.body[k];
        }
        changed = true;
      }
    }
    if (!changed) return fail(res, 'No updatable fields provided', 400, 'validation_error');
    return ok(res, orderSummary(order), 'Order updated');
  });

  api.delete('/orders/:orderId', requireAuth, (req: AuthedRequest, res) => {
    const oid = String(req.params.orderId);
    const order = db.orders.find((o) => o.id === oid);
    if (!order) return fail(res, 'Order not found', 404, 'not_found');
    if (!fetchOwnedBusiness(order.business_id, req.user!.id, res)) return;
    if (!['Pending', 'Cancelled'].includes(order.status)) {
      return fail(res, 'Only pending or cancelled orders can be deleted', 409, 'conflict');
    }
    db.orders = db.orders.filter((o) => o.id !== oid);
    db.order_items = db.order_items.filter((i) => i.order_id !== oid);
    return ok(res, undefined, 'Order deleted');
  });

  api.post('/orders/:orderId/payment/link', requireAuth, (req: AuthedRequest, res) => {
    const order = db.orders.find((o) => o.id === String(req.params.orderId));
    if (!order) return fail(res, 'Order not found', 404, 'not_found');
    if (!fetchOwnedBusiness(order.business_id, req.user!.id, res)) return;
    return ok(res, {
      configured: false,
      message:
        'Payment gateway is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to enable online payments. Until then, orders use Cash on Delivery.',
      payment_method: order.payment_method,
    });
  });

  // ------------------------------------------------------------------ Customers & Reviews
  api.get('/customers/segments', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    return ok(res, computeSegments(bid));
  });

  api.post('/customers/segments', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    return ok(res, computeSegments(bid));
  });

  api.post('/customers/reviews/analyze', requireAuth, async (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const result = await reviewRecommendations(bid, req.body?.product_id);
    return ok(res, result);
  });

  api.get('/customers/reviews', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const status = req.query.status as string | undefined;
    const productId = req.query.product_id as string | undefined;
    const rows = db.product_reviews
      .filter(
        (r) =>
          r.business_id === bid &&
          (!status || r.status === status) &&
          (!productId || r.product_id === productId)
      )
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return ok(res, rows);
  });

  api.post('/customers/reviews', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const prod = db.products.find((p) => p.id === req.body?.product_id && p.business_id === bid);
    if (!prod) return fail(res, 'Invalid product for this business', 400, 'validation_error');
    const row = {
      id: uuid(),
      business_id: bid,
      product_id: prod.id,
      customer_id: req.body?.customer_id || null,
      order_id: req.body?.order_id || null,
      rating: Number(req.body?.rating || 5),
      title: req.body?.title || null,
      comment: req.body?.comment || null,
      status: 'Approved',
      is_verified_purchase: true,
      created_at: new Date().toISOString(),
    };
    db.product_reviews.push(row);
    return ok(res, row, 'Review added', 201);
  });

  api.patch('/customers/reviews/:reviewId', requireAuth, (req: AuthedRequest, res) => {
    const row = db.product_reviews.find((r) => r.id === String(req.params.reviewId));
    if (!row) return fail(res, 'Review not found', 404, 'not_found');
    if (!fetchOwnedBusiness(row.business_id, req.user!.id, res)) return;
    const status = req.body?.status;
    if (!['Pending', 'Approved', 'Rejected'].includes(status)) {
      return fail(res, 'status must be Pending, Approved or Rejected', 400, 'validation_error');
    }
    row.status = status;
    return ok(res, row, 'Review updated');
  });

  api.delete('/customers/reviews/:reviewId', requireAuth, (req: AuthedRequest, res) => {
    const rid = String(req.params.reviewId);
    const row = db.product_reviews.find((r) => r.id === rid);
    if (!row) return fail(res, 'Review not found', 404, 'not_found');
    if (!fetchOwnedBusiness(row.business_id, req.user!.id, res)) return;
    db.product_reviews = db.product_reviews.filter((r) => r.id !== rid);
    return ok(res, undefined, 'Review deleted');
  });

  api.get('/customers', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const q = String(req.query.q || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(100, Math.max(1, Number(req.query.per_page || 50)));
    let rows = db.customers.filter((c) => c.business_id === bid);
    if (q) {
      rows = rows.filter(
        (c) =>
          (c.name || '').toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q)
      );
    }
    rows = [...rows].sort((a, b) => Number(b.total_spent || 0) - Number(a.total_spent || 0));
    const total = rows.length;
    const start = (page - 1) * perPage;
    return paginated(res, rows.slice(start, start + perPage), total, page, perPage);
  });

  api.post('/customers', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    const name = String(req.body?.name || '').trim();
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!name) return fail(res, 'Customer name is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const row = {
      id: uuid(),
      business_id: bid,
      name,
      email: req.body?.email ?? null,
      phone: req.body?.phone ?? null,
      address: req.body?.address ?? null,
      city: req.body?.city ?? null,
      notes: req.body?.notes ?? null,
      tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
      marketing_consent: Boolean(req.body?.marketing_consent),
      loyalty_points: 0,
      loyalty_level: 'Bronze',
      total_spent: 0,
      total_orders: 0,
      first_order_at: null,
      last_order_at: null,
    };
    db.customers.push(row);
    return ok(res, row, 'Customer added', 201);
  });

  api.get('/customers/:customerId', requireAuth, (req: AuthedRequest, res) => {
    const cid = String(req.params.customerId);
    const row = db.customers.find((c) => c.id === cid);
    if (!row) return fail(res, 'Customer not found', 404, 'not_found');
    if (!fetchOwnedBusiness(row.business_id, req.user!.id, res)) return;
    const orders = db.orders
      .filter((o) => o.customer_id === cid)
      .sort((a, b) => String(b.placed_at).localeCompare(String(a.placed_at)));
    const loyalty = db.loyalty_transactions
      .filter((t) => t.customer_id === cid)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const referrals = db.referrals.filter((r) => r.referrer_customer_id === cid);
    return ok(res, {
      customer: row,
      orders,
      loyalty_transactions: loyalty,
      referrals,
    });
  });

  const updateCustomerHandler = (req: AuthedRequest, res: Response) => {
    const row = db.customers.find((c) => c.id === String(req.params.customerId));
    if (!row) return fail(res, 'Customer not found', 404, 'not_found');
    if (!fetchOwnedBusiness(row.business_id, req.user!.id, res)) return;
    const allowed = ['name', 'email', 'phone', 'address', 'city', 'notes', 'tags', 'marketing_consent'];
    let changed = false;
    for (const k of allowed) {
      if (req.body?.[k] !== undefined) {
        row[k] = req.body[k];
        changed = true;
      }
    }
    if (!changed) return fail(res, 'No fields to update', 400, 'validation_error');
    return ok(res, row, 'Customer updated');
  };
  api.put('/customers/:customerId', requireAuth, updateCustomerHandler);
  api.patch('/customers/:customerId', requireAuth, updateCustomerHandler);

  api.delete('/customers/:customerId', requireAuth, (req: AuthedRequest, res) => {
    const cid = String(req.params.customerId);
    const row = db.customers.find((c) => c.id === cid);
    if (!row) return fail(res, 'Customer not found', 404, 'not_found');
    if (!fetchOwnedBusiness(row.business_id, req.user!.id, res)) return;
    db.customers = db.customers.filter((c) => c.id !== cid);
    return ok(res, undefined, 'Customer deleted');
  });

  // ------------------------------------------------------------------ Analytics
  api.get('/analytics/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const bid = resolveBusinessId(req, res);
    if (!bid) return;
    const days = Number(req.query.days || 90);
    return ok(res, computeDashboard(bid, days));
  });

  api.get('/analytics/insights', requireAuth, (req: AuthedRequest, res) => {
    const bid = resolveBusinessId(req, res);
    if (!bid) return;
    return ok(res, generateInsights(bid));
  });

  api.get('/analytics/monthly', requireAuth, (req: AuthedRequest, res) => {
    const bid = resolveBusinessId(req, res);
    if (!bid) return;
    return ok(res, computeDashboard(bid).monthly_sales);
  });

  api.get('/analytics/inventory', requireAuth, (req: AuthedRequest, res) => {
    const bid = resolveBusinessId(req, res);
    if (!bid) return;
    const d = computeDashboard(bid);
    return ok(res, { low_stock: d.low_stock, out_of_stock: d.out_of_stock });
  });

  api.get('/analytics/campaign-performance', requireAuth, (req: AuthedRequest, res) => {
    const bid = resolveBusinessId(req, res);
    if (!bid) return;
    const campaigns = db.campaigns.filter((c) => c.business_id === bid);
    const perf = db.campaign_performance.filter((p) => p.business_id === bid);
    const rows = campaigns.map((c) => {
      const agg = perf
        .filter((p) => p.campaign_id === c.id)
        .reduce(
          (a, p) => {
            a.impressions += Number(p.impressions || 0);
            a.reach += Number(p.reach || 0);
            a.clicks += Number(p.clicks || 0);
            a.conversions += Number(p.conversions || 0);
            a.revenue += Number(p.revenue || 0);
            a.spend += Number(p.spend || 0);
            return a;
          },
          { impressions: 0, reach: 0, clicks: 0, conversions: 0, revenue: 0, spend: 0 }
        );
      const ctr_percent = agg.impressions ? Math.round((agg.clicks / agg.impressions) * 10000) / 100 : 0;
      const roas = agg.spend ? Math.round((agg.revenue / agg.spend) * 100) / 100 : 0;
      return {
        id: c.id,
        name: c.name,
        status: c.status,
        channel: c.channel,
        budget: c.budget,
        ...agg,
        ctr_percent,
        roas,
      };
    });
    return ok(res, rows);
  });

  api.get('/analytics/customer-growth', requireAuth, (req: AuthedRequest, res) => {
    const bid = resolveBusinessId(req, res);
    if (!bid) return;
    return ok(res, computeDashboard(bid).customer_growth);
  });

  // ------------------------------------------------------------------ Campaigns
  api.get('/campaigns', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const status = req.query.status as string | undefined;
    const rows = db.campaigns
      .filter((c) => c.business_id === bid && (!status || c.status === status))
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return ok(res, rows);
  });

  api.post('/campaigns', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    const name = String(req.body?.name || '').trim();
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (name.length < 2) return fail(res, 'Campaign name is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const row = {
      id: uuid(),
      business_id: bid,
      product_id: req.body?.product_id ?? null,
      name,
      objective: req.body?.objective ?? null,
      target_audience: req.body?.target_audience ?? null,
      budget: req.body?.budget ?? null,
      duration_days: req.body?.duration_days ?? null,
      channel: req.body?.channel ?? null,
      status: req.body?.status || 'Draft',
      start_date: req.body?.start_date ?? null,
      end_date: req.body?.end_date ?? null,
      schedule: req.body?.schedule || {},
      strategy: req.body?.strategy || {},
      content: req.body?.content || {},
      metrics: req.body?.metrics || {},
      ai_generated: Boolean(req.body?.ai_generated),
      created_at: new Date().toISOString(),
    };
    db.campaigns.push(row);
    return ok(res, row, 'Campaign created', 201);
  });

  api.post('/campaigns/plan', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const bid = req.body?.business_id;
      if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
      if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;

      const budget = Number(req.body?.budget || 0);
      const durationDays = Number(req.body?.duration_days || 14);
      const channel = req.body?.channel || 'Instagram';
      const objective = req.body?.objective || 'Sales';
      const language = req.body?.language || 'English';
      const productName = req.body?.product_name || 'overall product range';
      const targetAudience = req.body?.target_audience || 'local homemade-product buyers';

      const prompt = [
        'Create a marketing campaign plan for a small homemade-product business in India.',
        `Product: ${productName}`,
        `Target audience: ${targetAudience}`,
        `Objective: ${objective}`,
        `Budget: ₹${budget}`,
        `Duration: ${durationDays} days`,
        `Primary channel: ${channel}`,
        `Language: ${language}`,
        '',
        'Return JSON with keys:',
        '- campaign_name (max 12 words)',
        '- objective_restated',
        '- target_customers (string)',
        '- promotional_strategy (string, 2-3 sentences)',
        '- recommended_offers (array of 2-3 strings)',
        '- advertising_content (object: {headline, body, cta})',
        '- posting_schedule (array of {day_offset, channel, content_type, note}) sized to duration',
        '- budget_allocation (array of {channel, percent}) summing to 100',
        '- metrics_to_track (array of 4-6 strings)',
        '- expected_range_note (a sentence stating these are estimates, not guarantees)',
        'Never promise guaranteed results. Only use the budget given.',
      ].join('\n');

      const raw = await generateJson(prompt, {
        systemInstruction: `You are a pragmatic small-business marketing strategist. ${SAFE_CLAIM_NOTE}`,
      });
      const { cleaned, flaggedCount } = screenClaims(raw);
      const defaults = {
        campaign_name: 'New Campaign',
        objective_restated: objective,
        target_customers: targetAudience,
        promotional_strategy: '',
        recommended_offers: [] as string[],
        advertising_content: { headline: '', body: '', cta: 'Order now' },
        posting_schedule: [] as any[],
        budget_allocation: [
          { channel, percent: 60 },
          { channel: 'WhatsApp', percent: 25 },
          { channel: 'Organic posts', percent: 15 },
        ],
        metrics_to_track: ['Reach', 'Clicks', 'Orders', 'Revenue'],
        expected_range_note: 'These are estimates only and not guaranteed results.',
      };
      const plan = enforceSchema(cleaned, defaults);
      if (!String(plan.expected_range_note).toLowerCase().includes('guaranteed')) {
        plan.expected_range_note += ' Results are estimates, not guarantees.';
      }
      return ok(res, { plan, flagged_claims_removed: flaggedCount, generated_by: 'gemini' }, 'Campaign plan generated');
    } catch (err) {
      next(err);
    }
  });

  api.get('/campaigns/:campaignId', requireAuth, (req: AuthedRequest, res) => {
    const c = db.campaigns.find((x) => x.id === String(req.params.campaignId));
    if (!c) return fail(res, 'Campaign not found', 404, 'not_found');
    if (!fetchOwnedBusiness(c.business_id, req.user!.id, res)) return;
    const perf = db.campaign_performance
      .filter((p) => p.campaign_id === c.id)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return ok(res, { campaign: c, performance: perf });
  });

  const updateCampaignHandler = (req: AuthedRequest, res: Response) => {
    const c = db.campaigns.find((x) => x.id === String(req.params.campaignId));
    if (!c) return fail(res, 'Campaign not found', 404, 'not_found');
    if (!fetchOwnedBusiness(c.business_id, req.user!.id, res)) return;
    const fields = ['name', 'product_id', 'objective', 'target_audience', 'budget', 'duration_days', 'channel', 'status', 'start_date', 'end_date', 'schedule', 'strategy', 'content', 'metrics'];
    for (const k of fields) {
      if (req.body?.[k] !== undefined) c[k] = req.body[k];
    }
    return ok(res, c, 'Campaign updated');
  };
  api.put('/campaigns/:campaignId', requireAuth, updateCampaignHandler);
  api.patch('/campaigns/:campaignId', requireAuth, updateCampaignHandler);

  api.post('/campaigns/:campaignId/status', requireAuth, (req: AuthedRequest, res) => {
    const c = db.campaigns.find((x) => x.id === String(req.params.campaignId));
    if (!c) return fail(res, 'Campaign not found', 404, 'not_found');
    if (!fetchOwnedBusiness(c.business_id, req.user!.id, res)) return;
    const status = req.body?.status;
    if (!['Draft', 'Active', 'Paused', 'Completed', 'Cancelled'].includes(status)) {
      return fail(res, 'Invalid campaign status', 400, 'validation_error');
    }
    c.status = status;
    return ok(res, c, `Campaign ${status.toLowerCase()}`);
  });

  api.delete('/campaigns/:campaignId', requireAuth, (req: AuthedRequest, res) => {
    const cid = String(req.params.campaignId);
    const c = db.campaigns.find((x) => x.id === cid);
    if (!c) return fail(res, 'Campaign not found', 404, 'not_found');
    if (!fetchOwnedBusiness(c.business_id, req.user!.id, res)) return;
    db.campaigns = db.campaigns.filter((x) => x.id !== cid);
    return ok(res, undefined, 'Campaign deleted');
  });

  api.post('/campaigns/:campaignId/performance', requireAuth, (req: AuthedRequest, res) => {
    const cid = String(req.params.campaignId);
    const c = db.campaigns.find((x) => x.id === cid);
    if (!c) return fail(res, 'Campaign not found', 404, 'not_found');
    if (!fetchOwnedBusiness(c.business_id, req.user!.id, res)) return;
    const dt = req.body?.date || new Date().toISOString().slice(0, 10);
    const payload = {
      campaign_id: cid,
      business_id: c.business_id,
      date: dt,
      impressions: Number(req.body?.impressions || 0),
      reach: Number(req.body?.reach || 0),
      clicks: Number(req.body?.clicks || 0),
      conversions: Number(req.body?.conversions || 0),
      revenue: Number(req.body?.revenue || 0),
      spend: Number(req.body?.spend || 0),
    };
    const existing = db.campaign_performance.find((p) => p.campaign_id === cid && p.date === dt);
    if (existing) {
      Object.assign(existing, payload);
      return ok(res, existing, 'Performance recorded', 201);
    }
    const row = { id: uuid(), ...payload };
    db.campaign_performance.push(row);
    return ok(res, row, 'Performance recorded', 201);
  });

  api.get('/campaigns/:campaignId/calendar', requireAuth, (req: AuthedRequest, res) => {
    const cid = String(req.params.campaignId);
    const c = db.campaigns.find((x) => x.id === cid);
    if (!c) return fail(res, 'Campaign not found', 404, 'not_found');
    if (!fetchOwnedBusiness(c.business_id, req.user!.id, res)) return;

    const schedule = c.schedule || {};
    const posts = schedule.posts || schedule.posting_schedule || [];
    const perf = db.campaign_performance
      .filter((p) => p.campaign_id === cid)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    const entries: Array<Record<string, any>> = [];
    if (Array.isArray(posts)) {
      for (const p of posts) {
        if (p && typeof p === 'object') {
          entries.push({
            date: p.date || p.day_offset,
            channel: p.channel,
            type: p.type || p.content_type,
            note: p.note,
            kind: 'planned',
          });
        }
      }
    }
    for (const p of perf) {
      entries.push({
        date: p.date,
        conversions: p.conversions,
        revenue: p.revenue,
        spend: p.spend,
        kind: 'actual',
      });
    }
    return ok(res, { campaign: c, entries, start_date: c.start_date, end_date: c.end_date });
  });

  // ------------------------------------------------------------------ Marketing
  api.post('/marketing/generate', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const bid = req.body?.business_id;
      const productName = String(req.body?.product_name || '').trim();
      if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
      if (!productName) return fail(res, 'product_name is required', 400, 'validation_error');
      if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;

      const tone = req.body?.tone || 'professional';
      const language = req.body?.language || 'English';
      const details = req.body?.product_details;
      const prompt = [
        'You are a marketing copywriter for small homemade-product businesses in India.',
        `Product name: ${productName}.`,
        details
          ? `Facts supplied by the owner about the product:\n${details}`
          : 'No extra details were supplied. Write generic but honest copy based only on the product name, and keep claims minimal.',
        `Preferred language: ${language}.`,
        `Tone: ${TONE_PRESETS[tone] || TONE_PRESETS.professional}`,
        '',
        'Produce marketing copy with keys: title, short_description, product_description, unique_selling_points, customer_benefits, instagram_caption, facebook_post, whatsapp_message, hashtags, ad_headlines, call_to_action.',
        'Guidelines:',
        "- Write in the same language as 'Preferred language'.",
        '- Never invent health, nutritional, organic or certification claims.',
        '- Hashtags: 8-12 tags.',
        '- Ad headlines: 5 short options under 60 characters.',
        '- unique_selling_points and customer_benefits: 4-5 short bullet strings each.',
        SAFE_CLAIM_NOTE,
      ].join('\n');

      const raw = await generateJson(prompt, {
        systemInstruction: `You create accurate, compelling marketing copy for homemade products. ${SAFE_CLAIM_NOTE}`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            short_description: { type: Type.STRING },
            product_description: { type: Type.STRING },
            unique_selling_points: { type: Type.ARRAY, items: { type: Type.STRING } },
            customer_benefits: { type: Type.ARRAY, items: { type: Type.STRING } },
            instagram_caption: { type: Type.STRING },
            facebook_post: { type: Type.STRING },
            whatsapp_message: { type: Type.STRING },
            hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
            ad_headlines: { type: Type.ARRAY, items: { type: Type.STRING } },
            call_to_action: { type: Type.STRING },
          },
          required: ['title', 'product_description', 'instagram_caption'],
        },
      });

      const { cleaned, flaggedCount } = screenClaims(raw);
      const result = enforceSchema(cleaned, {
        title: productName,
        short_description: 'Homemade with care',
        product_description: `${productName} crafted in small batches.`,
        unique_selling_points: ['Small-batch preparation'],
        customer_benefits: ['Fresh homemade taste'],
        instagram_caption: `Try our ${productName}!`,
        facebook_post: `Discover ${productName}.`,
        whatsapp_message: `Hello! Check out our fresh ${productName}.`,
        hashtags: ['#homemade', '#smallbusiness'],
        ad_headlines: [productName],
        call_to_action: 'Order now',
      });
      if (Array.isArray(result.hashtags)) {
        result.hashtags = result.hashtags
          .map((h: string) => (String(h).startsWith('#') ? h : `#${String(h).trim().replace(/\s+/g, '')}`))
          .slice(0, 15);
      }
      return ok(
        res,
        {
          content: result,
          content_type: 'full',
          tone,
          language,
          flagged_claims_removed: flaggedCount,
          generated_by: 'gemini',
        },
        'Content generated'
      );
    } catch (err) {
      next(err);
    }
  });

  api.post('/marketing/save', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const content = req.body?.content;
    if (!content || typeof content !== 'object') {
      return fail(res, 'content must be a non-empty object', 400, 'validation_error');
    }
    const row = {
      id: uuid(),
      business_id: bid,
      product_id: req.body?.product_id ?? null,
      content_type: req.body?.content_type || 'full',
      tone: req.body?.tone ?? null,
      title: String(content.title || req.body?.title || 'Untitled').slice(0, 300),
      content,
      source: req.body?.source || 'ai',
      is_approved: Boolean(req.body?.is_approved),
      created_at: new Date().toISOString(),
    };
    db.marketing_contents.push(row);
    return ok(res, row, 'Content saved', 201);
  });

  api.get('/marketing/saved', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const pid = req.query.product_id as string | undefined;
    const rows = db.marketing_contents
      .filter((r) => r.business_id === bid && (!pid || r.product_id === pid))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return ok(res, rows);
  });

  api.delete('/marketing/saved/:contentId', requireAuth, (req: AuthedRequest, res) => {
    const cid = String(req.params.contentId);
    const row = db.marketing_contents.find((r) => r.id === cid);
    if (!row) return fail(res, 'Saved content not found', 404, 'not_found');
    if (!fetchOwnedBusiness(row.business_id, req.user!.id, res)) return;
    db.marketing_contents = db.marketing_contents.filter((r) => r.id !== cid);
    return ok(res, undefined, 'Content deleted');
  });

  api.post('/marketing/poster', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const bid = req.body?.business_id;
      const productName = String(req.body?.product_name || '').trim();
      if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
      if (!productName) return fail(res, 'product_name is required', 400, 'validation_error');
      if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;

      const campaignType = req.body?.campaign_type || 'social_post';
      const tone = req.body?.tone || 'friendly';
      const language = req.body?.language || 'English';
      const template = req.body?.template || 'instagram_square';

      const prompt = [
        `Design copy for ${POSTER_TYPES[campaignType] || POSTER_TYPES.social_post} for a homemade product business.`,
        `Product: ${productName}.`,
        `Details supplied by owner: ${req.body?.product_details || 'none supplied'}`,
        `Tone: ${TONE_PRESETS[tone] || TONE_PRESETS.friendly}`,
        `Language: ${language}`,
        `Template: ${template}`,
        'Return JSON with keys: headline (max 8 words), subheadline (max 16 words), offer, cta (max 4 words), badge (max 4 words), background_style (cream|green|warm|festive|minimal), accent_color (hex), layout (image_top|image_center|image_left|image_right), footer (max 12 words), hashtags (6 strings).',
        SAFE_CLAIM_NOTE,
      ].join('\n');

      const raw = await generateJson(prompt, {
        systemInstruction: `You are a marketing creative director. ${SAFE_CLAIM_NOTE}`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            subheadline: { type: Type.STRING },
            offer: { type: Type.STRING },
            cta: { type: Type.STRING },
            badge: { type: Type.STRING },
            background_style: { type: Type.STRING },
            accent_color: { type: Type.STRING },
            layout: { type: Type.STRING },
            footer: { type: Type.STRING },
            hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['headline', 'cta', 'layout'],
        },
      });
      const { cleaned, flaggedCount } = screenClaims(raw);
      const concept = enforceSchema(cleaned, {
        headline: productName,
        subheadline: 'Homemade with care',
        offer: '',
        cta: 'Order now',
        badge: 'Homemade',
        background_style: 'cream',
        accent_color: '#2E7D32',
        layout: 'image_center',
        footer: 'Made fresh in small batches',
        hashtags: ['#homemade', '#indian', '#smallbusiness'],
        image_note: '',
      });
      concept.image_note =
        'This creative uses your uploaded product photo as the product image. No AI-generated product image is shown.';
      return ok(
        res,
        {
          concept,
          template,
          campaign_type: campaignType,
          flagged_claims_removed: flaggedCount,
          generated_by: 'gemini',
        },
        'Poster concept generated'
      );
    } catch (err) {
      next(err);
    }
  });

  api.post('/marketing/share', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const bid = req.body?.business_id;
      if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
      const biz = fetchOwnedBusiness(bid, req.user!.id, res);
      if (!biz) return;

      const shareKind = req.body?.share_kind;
      if (!SHARE_KINDS[shareKind]) {
        return fail(res, `Unknown share kind. Choose one of: ${Object.keys(SHARE_KINDS).join(', ')}`, 400, 'validation_error');
      }
      const prompt = [
        `Write ${SHARE_KINDS[shareKind]} for a homemade product business.`,
        `Business: ${req.body?.business_name || biz.name}.`,
        `Product: ${req.body?.product_name || 'our product range'}.`,
        `Extra context: ${req.body?.context || 'none'}`,
        `Language: ${req.body?.language || 'English'}`,
        `Tone: ${TONE_PRESETS[req.body?.tone || 'friendly'] || TONE_PRESETS.friendly}`,
        'Return JSON keys: message (plain text, under 700 chars), cta_line, suggested_time.',
        SAFE_CLAIM_NOTE,
      ].join('\n');

      const raw = await generateJson(prompt, {
        systemInstruction: `You write concise, respectful marketing messages. ${SAFE_CLAIM_NOTE}`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            message: { type: Type.STRING },
            cta_line: { type: Type.STRING },
            suggested_time: { type: Type.STRING },
          },
          required: ['message'],
        },
      });
      const { cleaned } = screenClaims(raw);
      const result = enforceSchema(cleaned, {
        message: '',
        cta_line: 'Order now',
        suggested_time: '11:00 AM',
      });
      return ok(res, { share_kind: shareKind, ...result, generated_by: 'gemini' }, 'Message generated');
    } catch (err) {
      next(err);
    }
  });

  api.post('/marketing/whatsapp-link', requireAuth, (req, res) => {
    let digits = String(req.body?.phone || '').replace(/\D/g, '');
    if (digits.length === 10) digits = `91${digits}`;
    let url = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
    const msg = req.body?.message || '';
    if (msg) url += `?text=${encodeURIComponent(msg)}`;
    return ok(res, { url });
  });

  // ------------------------------------------------------------------ Loyalty
  api.get('/loyalty/rules', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    return ok(res, getRulesFor(bid));
  });

  api.put('/loyalty/rules', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const current = getRulesFor(bid);
    const keys = ['points_per_rupee', 'rupee_per_point', 'min_redeem_points', 'max_redeem_percent', 'signup_bonus', 'referral_points'] as const;
    for (const k of keys) {
      if (req.body?.[k] !== undefined && req.body?.[k] !== null) {
        (current as any)[k] = Number(req.body[k]);
      }
    }
    db.loyalty_rules.set(bid, current);
    return ok(res, current, 'Reward rules saved');
  });

  api.get('/loyalty/transactions', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const cid = req.query.customer_id as string | undefined;
    const rows = db.loyalty_transactions
      .filter((t) => t.business_id === bid && (!cid || t.customer_id === cid))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return ok(res, rows);
  });

  api.post('/loyalty/adjust', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    const cid = req.body?.customer_id;
    const points = Number(req.body?.points || 0);
    const reason = String(req.body?.reason || '').trim();
    const idemp = req.body?.idempotency_key;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    if (!cid || !Number.isInteger(points) || points === 0 || Math.abs(points) > 100000 || !reason) {
      return fail(res, 'customer_id, non-zero whole points, and reason are required', 400, 'validation_error');
    }
    const cust = db.customers.find((c) => c.id === cid && c.business_id === bid);
    if (!cust) return fail(res, 'Customer not found', 404, 'not_found');

    const desc = idemp ? `${reason} [${idemp}]` : reason;
    if (idemp && db.loyalty_transactions.some((t) => t.customer_id === cid && t.description === desc)) {
      return fail(res, 'This reward has already been claimed', 409, 'conflict');
    }
    const balance = Number(cust.loyalty_points || 0) + points;
    if (balance < 0) return fail(res, 'Adjustment would make points negative', 400, 'validation_error');
    const rules = getRulesFor(bid);
    const level = levelFor(balance, rules);
    const row = {
      id: uuid(),
      business_id: bid,
      customer_id: cid,
      points,
      type: points > 0 ? 'adjustment' : 'redeemed',
      balance_after: balance,
      description: desc.slice(0, 500),
      created_at: new Date().toISOString(),
    };
    db.loyalty_transactions.push(row);
    cust.loyalty_points = balance;
    cust.loyalty_level = level;
    return ok(res, { transaction: row, balance, level }, 'Points updated', 201);
  });

  api.get('/loyalty/referrals', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const rows = db.referrals
      .filter((r) => r.business_id === bid)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return ok(res, rows);
  });

  api.post('/loyalty/referrals', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    const refCid = req.body?.referrer_customer_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const referrer = db.customers.find((c) => c.id === refCid && c.business_id === bid);
    if (!referrer) return fail(res, 'Customer not found', 404, 'not_found');

    const rules = getRulesFor(bid);
    let code = String(req.body?.code || '').trim().toUpperCase();
    if (!code) {
      const base = (referrer.name || 'REF').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
      code = `${base}${String(Math.floor(Date.now() / 1000) % 10000).padStart(4, '0')}`;
    }
    if (db.referrals.some((r) => r.business_id === bid && r.code === code)) {
      return fail(res, 'That referral code already exists', 409, 'conflict');
    }
    const row = {
      id: uuid(),
      business_id: bid,
      code,
      referrer_customer_id: refCid,
      referred_customer_id: null,
      status: 'Pending',
      reward_points: rules.referral_points,
      reward_amount: rules.referral_points * rules.rupee_per_point,
      created_at: new Date().toISOString(),
    };
    db.referrals.push(row);
    return ok(res, row, 'Referral code created', 201);
  });

  api.post('/loyalty/referrals/redeem', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const code = String(req.body?.code || '').trim().toUpperCase();
    const ref = db.referrals.find((r) => r.business_id === bid && r.code === code);
    if (!ref) return fail(res, 'Referral code not found', 404, 'not_found');
    if (ref.status === 'Completed' || ref.referred_customer_id) {
      return fail(res, 'This referral code has already been used', 409, 'conflict');
    }

    const email = req.body?.referred_email ? String(req.body.referred_email).trim() : null;
    if (email) {
      const dup = db.customers.find((c) => c.business_id === bid && c.email === email);
      if (dup && dup.id === ref.referrer_customer_id) {
        return fail(res, 'You cannot refer yourself', 409, 'conflict');
      }
      if (dup) {
        return fail(res, 'This customer already exists in your records', 409, 'conflict');
      }
    }

    const rules = getRulesFor(bid);
    const customer = {
      id: uuid(),
      business_id: bid,
      name: String(req.body?.referred_name || '').trim() || 'Referred Customer',
      email,
      phone: req.body?.referred_phone ?? null,
      marketing_consent: true,
      loyalty_points: rules.signup_bonus,
      loyalty_level: levelFor(rules.signup_bonus, rules),
      total_spent: 0,
      total_orders: 0,
      tags: [],
    };
    db.customers.push(customer);

    ref.referred_customer_id = customer.id;
    ref.status = 'Completed';

    const referrer = db.customers.find((c) => c.id === ref.referrer_customer_id);
    if (referrer) {
      const bonus = Number(ref.reward_points || rules.referral_points);
      const balance = Number(referrer.loyalty_points || 0) + bonus;
      db.loyalty_transactions.push({
        id: uuid(),
        business_id: bid,
        customer_id: referrer.id,
        points: bonus,
        type: 'referral',
        balance_after: balance,
        description: `Referral reward for code ${code}`,
        created_at: new Date().toISOString(),
      });
      referrer.loyalty_points = balance;
      referrer.loyalty_level = levelFor(balance, rules);
    }
    return ok(res, { referral: ref, customer }, 'Referral applied — reward points awarded', 201);
  });

  api.get('/loyalty/summary', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;

    const customers = db.customers.filter((c) => c.business_id === bid);
    const rules = getRulesFor(bid);
    const referrals = db.referrals.filter((r) => r.business_id === bid);
    const txns = db.loyalty_transactions.filter((t) => t.business_id === bid);

    const earned = txns
      .filter((t) => ['earned', 'bonus', 'referral'].includes(t.type))
      .reduce((s, t) => s + Number(t.points || 0), 0);
    const redeemed = txns
      .filter((t) => t.type === 'redeemed')
      .reduce((s, t) => s + Math.abs(Number(t.points || 0)), 0);

    const levels_distribution: Record<string, number> = {};
    for (const c of customers) {
      const lvl = c.loyalty_level || 'Bronze';
      levels_distribution[lvl] = (levels_distribution[lvl] || 0) + 1;
    }

    return ok(res, {
      rules,
      total_customers: customers.length,
      total_points_issued: earned,
      total_points_redeemed: redeemed,
      outstanding_points: earned - redeemed,
      levels_distribution,
      referrals: {
        total: referrals.length,
        completed: referrals.filter((r) => r.status === 'Completed').length,
        pending: referrals.filter((r) => r.status === 'Pending').length,
      },
      top_members: [...customers]
        .sort((a, b) => Number(b.loyalty_points || 0) - Number(a.loyalty_points || 0))
        .slice(0, 10)
        .map((c) => ({
          id: c.id,
          name: c.name,
          points: c.loyalty_points || 0,
          level: c.loyalty_level,
        })),
    });
  });

  // ------------------------------------------------------------------ Recommendations
  api.get('/recommendations', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const rows = db.ai_recommendations
      .filter((r) => r.business_id === bid && r.type !== 'loyalty_rules' && r.type !== 'business_date')
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return ok(res, rows);
  });

  api.patch('/recommendations/:recoId', requireAuth, (req: AuthedRequest, res) => {
    const row = db.ai_recommendations.find((r) => r.id === String(req.params.recoId));
    if (!row) return fail(res, 'Recommendation not found', 404, 'not_found');
    if (!fetchOwnedBusiness(row.business_id, req.user!.id, res)) return;
    const status = req.body?.status;
    if (!['new', 'accepted', 'dismissed'].includes(status)) {
      return fail(res, 'status must be new, accepted or dismissed', 400, 'validation_error');
    }
    row.status = status;
    return ok(res, row, 'Recommendation updated');
  });

  api.post('/recommendations/bundles', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const bid = req.body?.business_id;
      if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
      if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
      const result = await generateBundles(
        bid,
        req.body?.bundle_type,
        Number(req.body?.max_discount_percent ?? 20)
      );
      return ok(res, result);
    } catch (err) {
      next(err);
    }
  });

  api.post('/recommendations/bundles/save', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;

    const pids: string[] = Array.isArray(req.body?.product_ids)
      ? [...new Set(req.body.product_ids.map((id: any) => String(id)))]
      : [];
    if (pids.length < 2) return fail(res, 'A bundle needs at least two unique products', 400, 'validation_error');
    const products = db.products.filter((p) => p.business_id === bid && pids.includes(p.id));
    if (products.length !== pids.length) {
      return fail(res, 'One or more products do not belong to this business', 400, 'validation_error');
    }

    const original = Math.round(products.reduce((s, p) => s + Number(p.price || 0), 0) * 100) / 100;
    const cost =
      Math.round(
        products.reduce((s, p) => s + Number(p.production_cost || 0) + Number(p.packaging_cost || 0), 0) * 100
      ) / 100;
    const reqPrice = Number(req.body?.bundle_price || 0);
    const bundlePrice = reqPrice > 0 ? Math.round(reqPrice * 100) / 100 : original;
    const profit = Math.round((bundlePrice - cost) * 100) / 100;
    if (profit <= 0) {
      return fail(
        res,
        `This bundle would lose money. Cost is ₹${cost.toFixed(2)}; a bundle price of ₹${bundlePrice.toFixed(2)} leaves ₹${profit.toFixed(2)} profit.`,
        400,
        'validation_error',
        { total_cost: cost, requested_price: bundlePrice }
      );
    }

    const bundle = {
      id: uuid(),
      business_id: bid,
      name: String(req.body?.name || 'Custom bundle').slice(0, 200),
      description: String(req.body?.description || '').slice(0, 2000),
      bundle_type: req.body?.bundle_type || 'custom',
      original_price: original,
      bundle_price: bundlePrice,
      total_cost: cost,
      discount_percent: original ? Math.round(((original - bundlePrice) / original) * 10000) / 100 : 0,
      estimated_profit: profit,
      profit_margin_percent: Math.round((profit / bundlePrice) * 10000) / 100,
      status: req.body?.status || 'Approved',
      ai_generated: Boolean(req.body?.ai_generated),
      created_at: new Date().toISOString(),
    };
    db.product_bundles.push(bundle);
    for (const pid of pids) {
      db.bundle_items.push({ id: uuid(), bundle_id: bundle.id, product_id: pid, quantity: 1 });
    }
    return ok(res, bundle, 'Bundle saved', 201);
  });

  api.get('/recommendations/bundles', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const rows = db.product_bundles
      .filter((b) => b.business_id === bid)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .map((b) => {
        const pids = new Set(db.bundle_items.filter((i) => i.bundle_id === b.id).map((i) => i.product_id));
        const items = db.products.filter((p) => pids.has(p.id));
        return { ...b, items };
      });
    return ok(res, rows);
  });

  const updateBundleHandler = (req: AuthedRequest, res: Response) => {
    const b = db.product_bundles.find((x) => x.id === String(req.params.bundleId));
    if (!b) return fail(res, 'Bundle not found', 404, 'not_found');
    if (!fetchOwnedBusiness(b.business_id, req.user!.id, res)) return;
    for (const k of ['name', 'description', 'status']) {
      if (req.body?.[k] !== undefined) b[k] = req.body[k];
    }
    return ok(res, b, 'Bundle updated');
  };
  api.patch('/recommendations/bundles/:bundleId', requireAuth, updateBundleHandler);
  api.put('/recommendations/bundles/:bundleId', requireAuth, updateBundleHandler);

  api.delete('/recommendations/bundles/:bundleId', requireAuth, (req: AuthedRequest, res) => {
    const id = String(req.params.bundleId);
    const b = db.product_bundles.find((x) => x.id === id);
    if (!b) return fail(res, 'Bundle not found', 404, 'not_found');
    if (!fetchOwnedBusiness(b.business_id, req.user!.id, res)) return;
    db.product_bundles = db.product_bundles.filter((x) => x.id !== id);
    db.bundle_items = db.bundle_items.filter((x) => x.bundle_id !== id);
    return ok(res, undefined, 'Bundle deleted');
  });

  api.post('/recommendations/pricing', requireAuth, (req, res) => {
    return ok(res, calculatePricing(req.body || {}));
  });

  api.get('/recommendations/festivals', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.query.business_id as string | undefined;
    const year = Number(req.query.year || new Date().getFullYear());
    if (bid && !fetchOwnedBusiness(bid, req.user!.id, res)) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
    const items = FESTIVALS_2026.filter((f) => f.date.startsWith(String(year))).map((f) => {
      const targetMs = new Date(`${f.date}T00:00:00Z`).getTime();
      const days_until = Math.round((targetMs - todayMs) / 86400_000);
      return { ...f, days_until, is_upcoming: days_until >= 0, source: 'built_in' };
    });

    const own = bid
      ? db.ai_recommendations
          .filter((r) => r.business_id === bid && r.type === 'business_date')
          .map((r) => ({
            id: r.id,
            name: r.title,
            date: r.data?.date,
            notes: r.body,
            source: 'owner',
          }))
      : [];

    return ok(res, {
      year,
      festivals: items.sort((a, b) => a.date.localeCompare(b.date)),
      custom_dates: own,
    });
  });

  api.post('/recommendations/festivals', requireAuth, (req: AuthedRequest, res) => {
    const bid = req.body?.business_id;
    if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
    if (!fetchOwnedBusiness(bid, req.user!.id, res)) return;
    const name = String(req.body?.name || '').trim();
    const dt = String(req.body?.date || '').trim();
    if (!name || !dt) return fail(res, 'Both name and date are required', 400, 'validation_error');
    const row = {
      id: uuid(),
      business_id: bid,
      type: 'business_date',
      title: name.slice(0, 200),
      body: String(req.body?.notes || '').slice(0, 1000),
      data: { date: dt },
      priority: 'low',
      status: 'accepted',
      created_at: new Date().toISOString(),
    };
    db.ai_recommendations.push(row);
    return ok(res, row, 'Date added', 201);
  });

  api.delete('/recommendations/festivals/:dateId', requireAuth, (req: AuthedRequest, res) => {
    const id = String(req.params.dateId);
    const row = db.ai_recommendations.find((r) => r.id === id);
    if (!row) return fail(res, 'Date not found', 404, 'not_found');
    if (!fetchOwnedBusiness(row.business_id, req.user!.id, res)) return;
    db.ai_recommendations = db.ai_recommendations.filter((r) => r.id !== id);
    return ok(res, undefined, 'Date deleted');
  });

  api.post('/recommendations/festivals/plan', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const bid = req.body?.business_id;
      if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
      const biz = fetchOwnedBusiness(bid, req.user!.id, res);
      if (!biz) return;
      const festival = String(req.body?.festival || '').trim();
      if (!festival) return fail(res, 'festival is required', 400, 'validation_error');

      if (!isGeminiConfigured()) {
        const match = FESTIVALS_2026.find((f) => f.name.toLowerCase() === festival.toLowerCase());
        const themes = match ? match.themes : ['Festive gift packs'];
        return ok(res, {
          generated_by: 'rules',
          note: 'Gemini is not configured — showing a rule-based plan. Add GEMINI_API_KEY for a tailored AI plan.',
          plan: {
            campaign_name: `${festival} special — ${biz.name}`,
            theme: themes[0],
            recommended_products: themes,
            posting_schedule: [
              { when: 'T-14 days', action: 'Teaser post announcing your festive range' },
              { when: 'T-7 days', action: 'Product showcase with offer details' },
              { when: 'T-3 days', action: 'WhatsApp broadcast to past customers' },
              { when: 'Festival day', action: 'Last-chance reminder with countdown' },
            ],
            offer_ideas: [
              'Bundle 2-3 items into a festive gift box',
              'Free delivery above a threshold',
              'Extra loyalty points on festive orders',
            ],
          },
        });
      }

      const products = db.products.filter((p) => p.business_id === bid && p.is_available).slice(0, 20);
      const plan = await generateJson(
        `Create a festive marketing plan for a small homemade-product business.\nBusiness: ${biz.name} (${biz.category || 'homemade products'})\nFestival: ${festival}\nAvailable products: ${products.map((p) => p.name).join(', ') || 'assorted range'}\nReturn JSON keys: campaign_name, theme, recommended_products (array), posting_schedule (array of {when, action}), offer_ideas (array), content_ideas (array of 3), budget_tip (string). Never promise guaranteed sales results.`,
        {
          systemInstruction: `You are an Indian festive-marketing strategist for small brands. ${SAFE_CLAIM_NOTE}`,
        }
      );
      const { cleaned } = screenClaims(plan);
      return ok(res, { generated_by: 'gemini', plan: cleaned });
    } catch (err) {
      next(err);
    }
  });

  api.post('/recommendations/competitor-analysis', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const bid = req.body?.business_id;
      if (!bid) return fail(res, 'business_id is required', 400, 'validation_error');
      const biz = fetchOwnedBusiness(bid, req.user!.id, res);
      if (!biz) return;

      const competitors: Array<Record<string, any>> = Array.isArray(req.body?.competitors)
        ? req.body.competitors
        : [];
      const products = db.products.filter((p) => p.business_id === bid);
      const ownPrices = products.map((p) => Number(p.price || 0)).filter((n) => n > 0);
      const compPrices = competitors.map((c) => Number(c.price || 0)).filter((n) => n > 0);

      const baseline: Record<string, any> = {
        own_avg_price: ownPrices.length
          ? Math.round((ownPrices.reduce((a, b) => a + b, 0) / ownPrices.length) * 100) / 100
          : 0,
        competitor_avg_price: compPrices.length
          ? Math.round((compPrices.reduce((a, b) => a + b, 0) / compPrices.length) * 100) / 100
          : 0,
        competitor_count: competitors.length,
      };
      if (baseline.own_avg_price && baseline.competitor_avg_price) {
        const diff = Math.round((baseline.own_avg_price - baseline.competitor_avg_price) * 100) / 100;
        baseline.price_position = diff > 0 ? 'above market' : diff < 0 ? 'below market' : 'at market';
        baseline.price_gap = diff;
      }

      const fallbackSwot = {
        strengths: [
          'Homemade, small-batch production with direct customer contact',
          `${products.length} products listed with transparent pricing`,
        ],
        weaknesses: [
          'Limited marketing budget compared with established brands',
          'Single-owner operations may constrain fulfilment capacity',
        ],
        opportunities: [
          'Festive gifting and combo bundles',
          'WhatsApp and Instagram community building',
        ],
        threats: [
          'Price competition from larger packaged brands',
          'Platform fee and delivery cost pressure',
        ],
        note: 'Based on your supplied information only. No private competitor data is accessed and nothing is invented about competitors.',
      };

      if (!isGeminiConfigured()) {
        return ok(res, {
          generated_by: 'rules',
          baseline,
          swot: fallbackSwot,
          note: 'Gemini is not configured — showing a rule-based SWOT. Add GEMINI_API_KEY for an analysis of your competitor notes.',
        });
      }

      const prompt = [
        'You are a small-business strategy consultant. Produce a SWOT analysis using ONLY the information given. Do not invent competitor facts, prices, reviews or market share that were not provided.',
        `Business: ${biz.name} — ${biz.description || ''}`,
        `Category: ${biz.category || 'homemade products'}`,
        `Our products: ${products.slice(0, 15).map((p) => `${p.name} @ ₹${p.price}`).join('; ')}`,
        'Competitor information supplied by the owner:',
        ...competitors.map(
          (c) => `- ${c.name} | category=${c.category} | price=${c.price} | offers=${c.offers} | description=${c.description} | reviews=${c.reviews}`
        ),
        'Return JSON: strengths, weaknesses, opportunities, threats (each an array of 3-4 short strings), plus positioning_advice (string) and recommended_actions (array of 3).',
      ].join('\n');

      const raw = await generateJson(prompt, {
        systemInstruction: `You analyse only the data you are given. ${SAFE_CLAIM_NOTE}`,
      });
      const { cleaned } = screenClaims(raw);
      cleaned.note = cleaned.note || fallbackSwot.note;
      return ok(res, { generated_by: 'gemini', baseline, swot: cleaned });
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------ Storefront (public)
  api.get('/storefront/products', (req, res) => {
    const bid = req.query.business_id as string | undefined;
    const category = req.query.category as string | undefined;
    const q = String(req.query.q || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(60, Math.max(1, Number(req.query.per_page || 24)));

    const catMap = new Map(db.product_categories.map((c) => [c.id, c.name]));
    let rows = db.products.filter(
      (p) => p.is_published && p.is_available && (!bid || p.business_id === bid)
    );
    if (category) rows = rows.filter((p) => p.category_id === category);
    if (q) {
      rows = rows.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.short_description || '').toLowerCase().includes(q)
      );
    }
    const out = rows.map((p) => ({
      ...serializeProduct(p, false),
      category_name: catMap.get(p.category_id) || null,
    }));
    const total = out.length;
    const start = (page - 1) * perPage;
    return paginated(res, out.slice(start, start + perPage), total, page, perPage);
  });

  api.get('/storefront/products/:productId', (req, res) => {
    const p = db.products.find(
      (x) => x.id === String(req.params.productId) && x.is_published && x.is_available
    );
    if (!p) return fail(res, 'Product not found', 404, 'not_found');
    const reviews = db.product_reviews.filter((r) => r.product_id === p.id && r.status === 'Approved');
    const avg = reviews.length
      ? Math.round((reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length) * 100) / 100
      : 0;
    return ok(res, {
      product: serializeProduct(p, false),
      reviews,
      average_rating: avg,
      review_count: reviews.length,
    });
  });

  api.get('/storefront/business/:businessId', (req, res) => {
    const biz = db.businesses.find((b) => b.id === String(req.params.businessId) && b.is_active);
    if (!biz) return fail(res, 'Store not found', 404, 'not_found');
    return ok(res, {
      id: biz.id,
      name: biz.name,
      description: biz.description,
      category: biz.category,
      location: biz.location,
      logo_url: biz.logo_url,
      contact_number: biz.contact_number,
      social_instagram: biz.social_instagram,
      social_facebook: biz.social_facebook,
      social_whatsapp: biz.social_whatsapp,
    });
  });

  api.get('/storefront/business/:businessId/categories', (req, res) => {
    const bid = String(req.params.businessId);
    const rows = db.product_categories
      .filter((c) => c.business_id === bid)
      .sort((a, b) => a.name.localeCompare(b.name));
    return ok(res, rows);
  });

  api.get('/storefront/business/:businessId/bundles', (req, res) => {
    const bid = String(req.params.businessId);
    const rows = db.product_bundles
      .filter((b) => b.business_id === bid && b.status === 'Active')
      .map((b) => {
        const pids = new Set(db.bundle_items.filter((i) => i.bundle_id === b.id).map((i) => i.product_id));
        const items = db.products
          .filter((p) => pids.has(p.id) && p.is_published && p.is_available)
          .map((p) => serializeProduct(p, false));
        return {
          id: b.id,
          name: b.name,
          description: b.description,
          bundle_type: b.bundle_type,
          original_price: b.original_price,
          bundle_price: b.bundle_price,
          discount_percent: b.discount_percent,
          items,
        };
      });
    return ok(res, rows);
  });

  api.post('/storefront/reviews', (req, res) => {
    const productId = req.body?.product_id;
    const orderNum = String(req.body?.order_number || '').trim();
    const phone = String(req.body?.phone || '').replace(/\D/g, '');
    const rating = Number(req.body?.rating || 0);
    const comment = String(req.body?.comment || '').trim();
    const title = String(req.body?.title || '').trim();

    if (!productId) return fail(res, 'product_id is required', 400, 'validation_error');
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return fail(res, 'rating must be between 1 and 5', 400, 'validation_error');
    }
    if (comment.length < 3) return fail(res, 'Please write a short comment', 400, 'validation_error');

    const order = orderNum ? db.orders.find((o) => o.order_number === orderNum) : null;
    if (!order) return fail(res, 'Enter a valid order number so we can verify your purchase', 400, 'validation_error');
    if (order.delivery_phone && !phoneDigitsMatch(order.delivery_phone, phone)) {
      return fail(res, 'Phone does not match this order', 400, 'validation_error');
    }
    const product = db.products.find((p) => p.id === productId && p.business_id === order.business_id);
    if (!product) return fail(res, 'Product not found', 404, 'not_found');
    if (db.product_reviews.some((r) => r.order_id === order.id && r.product_id === productId)) {
      return fail(res, 'You have already reviewed this product for this order', 400, 'validation_error');
    }
    const row = {
      id: uuid(),
      business_id: product.business_id,
      product_id: productId,
      customer_id: order.customer_id,
      order_id: order.id,
      rating: Math.round(rating),
      title: title.slice(0, 200) || null,
      comment: comment.slice(0, 4000),
      status: 'Approved',
      is_verified_purchase: true,
      created_at: new Date().toISOString(),
    };
    db.product_reviews.push(row);
    return ok(res, row, 'Thank you for your review!', 201);
  });

  api.get('/storefront/track', (req, res) => {
    const orderNum = String(req.query.order_number || '').trim();
    const phone = String(req.query.phone || '').replace(/\D/g, '');
    if (!orderNum) return fail(res, 'order_number is required', 400, 'validation_error');
    if (!phone) return fail(res, 'phone is required to look up an order', 400, 'validation_error');
    const order = db.orders.find((o) => o.order_number === orderNum);
    if (!order || !phoneDigitsMatch(order.delivery_phone, phone)) {
      return fail(res, 'No order found matching those details', 404, 'not_found');
    }
    const items = db.order_items.filter((i) => i.order_id === order.id);
    return ok(res, orderSummary(order, items));
  });

  // Error handler for API routes
  api.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return fail(res, 'File exceeds maximum 6 MB upload limit', 400, 'validation_error');
    }
    const status = err?.status || 500;
    const code = err?.code || (status === 503 ? 'not_configured' : 'server_error');
    const message =
      status >= 500 && process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err?.message || 'Internal server error';
    return fail(res, message, status, code, status < 500 ? err?.details : undefined);
  });

  return api;
}
