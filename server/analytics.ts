import { db } from './store';
import { generateJson, isGeminiConfigured, screenClaims, Type } from './gemini';

function monthKey(ts: string | null | undefined): string | null {
  if (!ts) return null;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function computeDashboard(businessId: string, days = 90) {
  const cutoffMs = days > 0 ? Date.now() - days * 86400_000 : 0;
  const allOrders = db.orders.filter((o) => o.business_id === businessId);
  const ordersInWindow = days > 0
    ? allOrders.filter((o) => {
        const t = new Date(o.placed_at).getTime();
        return Number.isNaN(t) || t >= cutoffMs;
      })
    : allOrders;

  const nonCancelled = ordersInWindow.filter((o) => o.status !== 'Cancelled');
  const orderIds = new Set(nonCancelled.map((o) => o.id));
  const items = db.order_items.filter((i) => orderIds.has(i.order_id));
  const products = db.products.filter((p) => p.business_id === businessId);
  const customers = db.customers.filter((c) => c.business_id === businessId);

  const totalRevenue = nonCancelled.reduce((s, o) => s + Number(o.total || 0), 0);
  const totalOrders = nonCancelled.length;
  const totalCustomers = customers.length;
  const aov = totalOrders ? Math.round((totalRevenue / totalOrders) * 100) / 100 : 0;

  const byProd = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const it of items) {
    const key = it.product_name || it.product_id;
    const cur = byProd.get(key) || { name: key, qty: 0, revenue: 0 };
    cur.qty += Number(it.quantity || 0);
    cur.revenue += Number(it.line_total || 0);
    byProd.set(key, cur);
  }
  const productPerf = [...byProd.values()]
    .map((p) => ({
      name: p.name,
      qty: p.qty,
      quantity: p.qty,
      revenue: Math.round(p.revenue * 100) / 100,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const bestSellers = productPerf.slice(0, 5);
  const lowPerforming = productPerf.length > 5 ? productPerf.slice(-5).reverse() : [];

  const custOrderCounts = new Map<string, number>();
  for (const o of nonCancelled) {
    if (o.customer_id) {
      custOrderCounts.set(o.customer_id, (custOrderCounts.get(o.customer_id) || 0) + 1);
    }
  }
  const uniqCust = custOrderCounts.size;
  const repeatCust = [...custOrderCounts.values()].filter((c) => c > 1).length;
  const repeatRate = uniqCust ? Math.round((repeatCust / uniqCust) * 1000) / 10 : 0;

  const monthlyMap = new Map<string, { month: string; revenue: number; orders: number }>();
  for (const o of nonCancelled) {
    const mk = monthKey(o.placed_at);
    if (!mk) continue;
    const cur = monthlyMap.get(mk) || { month: mk, revenue: 0, orders: 0 };
    cur.revenue += Number(o.total || 0);
    cur.orders += 1;
    monthlyMap.set(mk, cur);
  }
  const monthlySales = [...monthlyMap.values()]
    .map((m) => ({ ...m, revenue: Math.round(m.revenue * 100) / 100 }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const orderStatuses: Record<string, number> = {};
  for (const o of ordersInWindow) {
    const st = o.status || 'Pending';
    orderStatuses[st] = (orderStatuses[st] || 0) + 1;
  }

  const lowStock: Array<{ id: string; name: string; stock: number; threshold: number }> = [];
  const outOfStock: Array<{ id: string; name: string; stock: number; threshold: number }> = [];
  for (const p of products) {
    const stock = Number(p.stock || 0);
    const thr = Number(p.low_stock_threshold ?? 5);
    if (stock === 0) outOfStock.push({ id: p.id, name: p.name, stock, threshold: thr });
    else if (stock <= thr) lowStock.push({ id: p.id, name: p.name, stock, threshold: thr });
  }

  const grossProfit = items.reduce(
    (sum, it) => sum + (Number(it.line_total || 0) - Number(it.quantity || 0) * Number(it.unit_cost || 0)),
    0
  );

  const growthMap = new Map<string, number>();
  for (const c of customers) {
    const mk = monthKey(c.first_order_at);
    if (!mk) continue;
    growthMap.set(mk, (growthMap.get(mk) || 0) + 1);
  }
  const customerGrowth = [...growthMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, count]) => ({ month, customers: count }));

  return {
    summary: {
      total_revenue: Math.round(totalRevenue * 100) / 100,
      total_orders: totalOrders,
      total_customers: totalCustomers,
      average_order_value: aov,
      repeat_purchase_rate: repeatRate,
      estimated_gross_profit: Math.round(grossProfit * 100) / 100,
      currency: 'INR',
    },
    best_sellers: bestSellers,
    low_performing: lowPerforming,
    monthly_sales: monthlySales,
    order_statuses: orderStatuses,
    low_stock: lowStock,
    out_of_stock: outOfStock,
    customer_growth: customerGrowth,
    period_days: days,
    generated_at: new Date().toISOString(),
    source: 'actual_sales_data',
  };
}

export function frequentPairs(businessId: string, limit = 5): Array<[string, string]> {
  const orderIds = new Set(db.orders.filter((o) => o.business_id === businessId).map((o) => o.id));
  const byOrder = new Map<string, Set<string>>();
  for (const it of db.order_items) {
    if (!orderIds.has(it.order_id)) continue;
    const set = byOrder.get(it.order_id) || new Set<string>();
    if (it.product_name) set.add(it.product_name);
    byOrder.set(it.order_id, set);
  }
  const counts = new Map<string, { pair: [string, string]; count: number }>();
  for (const namesSet of byOrder.values()) {
    const names = [...namesSet].sort();
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const key = `${names[i]}|||${names[j]}`;
        const cur = counts.get(key) || { pair: [names[i], names[j]], count: 0 };
        cur.count += 1;
        counts.set(key, cur);
      }
    }
  }
  return [...counts.values()]
    .filter((v) => v.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((v) => v.pair);
}

export function generateInsights(businessId: string) {
  const data = computeDashboard(businessId, 180);
  const s = data.summary;
  const insights: Array<{ type: string; priority: string; title: string; body: string }> = [];

  if (data.best_sellers.length >= 2) {
    const top = data.best_sellers[0];
    const second = data.best_sellers[1];
    if (top.revenue > second.revenue * 1.2) {
      insights.push({
        type: 'product',
        priority: 'medium',
        title: `${top.name} is your strongest revenue product`,
        body: `${top.name} earned ₹${Math.round(top.revenue).toLocaleString('en-IN')} versus ₹${Math.round(second.revenue).toLocaleString('en-IN')} for ${second.name}. Consider featuring it first in your marketing.`,
      });
    }
  }

  if (s.repeat_purchase_rate >= 30) {
    insights.push({
      type: 'customers',
      priority: 'high',
      title: 'Repeat customers drive a large share of revenue',
      body: `${s.repeat_purchase_rate}% of your customers have ordered more than once. A loyalty offer to this group is likely to pay off.`,
    });
  }

  if (data.low_stock.length || data.out_of_stock.length) {
    const names = [...data.out_of_stock, ...data.low_stock].map((p) => p.name);
    insights.push({
      type: 'inventory',
      priority: 'high',
      title: 'Stock needs attention',
      body: `Below or at low-stock threshold: ${names.slice(0, 4).join(', ')}. Restock before running promotions on these items.`,
    });
  }

  const pairs = frequentPairs(businessId);
  if (pairs.length) {
    const [a, b] = pairs[0];
    insights.push({
      type: 'bundle',
      priority: 'medium',
      title: 'Customers often buy these together',
      body: `${a} and ${b} appear in the same orders frequently. A combo pack could raise your average order value.`,
    });
  }

  if (!insights.length) {
    insights.push({
      type: 'general',
      priority: 'low',
      title: 'Not enough data yet',
      body: 'More orders are needed before reliable insights can be generated. Keep recording orders and this will fill in automatically.',
    });
  }

  return insights;
}

export function calculatePricing(input: {
  production_cost: number;
  packaging_cost?: number;
  delivery_cost?: number;
  platform_fee_percent?: number;
  desired_margin_percent?: number;
  competitor_price?: number | null;
  current_price?: number | null;
  discount_percent?: number;
}) {
  const production = Number(input.production_cost || 0);
  const packaging = Number(input.packaging_cost || 0);
  const delivery = Number(input.delivery_cost || 0);
  const feePct = Number(input.platform_fee_percent || 0);
  const marginPct = Number(input.desired_margin_percent ?? 30);
  const discountPct = Number(input.discount_percent || 0);

  const totalCost = Math.round((production + packaging + delivery) * 100) / 100;
  let denom = 1 - feePct / 100;
  if (denom <= 0) denom = 0.01;
  const breakEven = totalCost ? Math.round((totalCost / denom) * 100) / 100 : 0;

  const marginFrac = Math.min(Math.max(marginPct, 0), 99) / 100;
  const feeFrac = feePct / 100;
  let targetDenom = 1 - feeFrac - marginFrac;
  if (targetDenom <= 0.01) targetDenom = 0.01;
  const suggested = totalCost ? Math.round((totalCost / targetDenom) * 100) / 100 : 0;
  const discounted = Math.round(suggested * (1 - discountPct / 100) * 100) / 100;

  const calcMargin = (price: number) => {
    if (price <= 0) return 0;
    const fee = price * (feePct / 100);
    const profit = price - totalCost - fee;
    return Math.round((profit / price) * 10000) / 100;
  };
  const calcProfit = (price: number) => {
    const fee = price * (feePct / 100);
    return Math.round((price - totalCost - fee) * 100) / 100;
  };

  const current =
    input.current_price !== undefined && input.current_price !== null && Number(input.current_price) !== 0
      ? Number(input.current_price)
      : null;

  const result: Record<string, any> = {
    total_cost: totalCost,
    break_even_price: breakEven,
    suggested_price: suggested,
    discounted_price: discounted,
    profit_at_suggested: calcProfit(suggested),
    profit_at_discounted: calcProfit(discounted),
    margin_at_suggested: calcMargin(suggested),
    margin_at_discounted: calcMargin(discounted),
    break_even_margin: calcMargin(breakEven),
    currency: 'INR',
    inputs: {
      production_cost: production,
      packaging_cost: packaging,
      delivery_cost: delivery,
      platform_fee_percent: feePct,
      desired_margin_percent: marginPct,
      discount_percent: discountPct,
      competitor_price: input.competitor_price ?? null,
      current_price: input.current_price ?? null,
    },
    warnings: [] as string[],
    notes: [
      'Suggested price is calculated only from the costs you entered. Your existing product price is never changed automatically.',
    ],
  };

  if (discountPct > 0 && result.profit_at_discounted <= 0) {
    result.warnings.push(
      `A ${discountPct}% discount would produce a loss of ₹${Math.abs(result.profit_at_discounted).toFixed(2)} per unit. Do not apply this discount as-is.`
    );
  }
  if (current !== null) {
    result.current_price = current;
    result.current_margin = calcMargin(current);
    result.current_profit = calcProfit(current);
    if (current < breakEven) {
      result.warnings.push(
        `Your current price ₹${current.toFixed(2)} is below the break-even price ₹${breakEven.toFixed(2)} for the costs entered.`
      );
    }
    const delta = Math.round((suggested - current) * 100) / 100;
    result.price_gap = delta;
    if (delta > 0) {
      result.notes.push(`Your listed price is ₹${delta.toFixed(2)} below the suggested price.`);
    } else if (delta < 0) {
      result.notes.push(
        `Your listed price is ₹${Math.abs(delta).toFixed(2)} above the suggested price — the market may still support it.`
      );
    }
  }
  if (input.competitor_price) {
    const cp = Number(input.competitor_price);
    result.competitor_price = cp;
    if (suggested > cp) {
      result.notes.push(
        `Suggested price ₹${suggested.toFixed(2)} is above the competitor price ₹${cp.toFixed(2)}. Emphasise handmade quality to justify the difference.`
      );
    } else {
      result.notes.push(
        `Suggested price ₹${suggested.toFixed(2)} is at or below the competitor price ₹${cp.toFixed(2)}.`
      );
    }
  }
  if (result.warnings.length === 0) {
    result.warnings.push('No loss-making discount detected for these inputs.');
  }
  return result;
}

const BUNDLE_DEFS: Array<[string, string, number]> = [
  ['family', 'Family Combo Pack', 0.1],
  ['festival', 'Festival Gift Box', 0.12],
  ['bestseller', 'Best-Seller Combo', 0.08],
  ['budget', 'Budget-Friendly Pack', 0.06],
  ['premium', 'Premium Bundle', 0.15],
  ['bogo', 'Buy 2 Get 1 Offer', 0.2],
  ['subscription', 'Monthly Subscription Pack', 0.1],
];

export async function generateBundles(
  businessId: string,
  bundleType?: string,
  maxDiscountPercent = 20
) {
  const products = db.products.filter((p) => p.business_id === businessId && p.is_available);
  if (products.length < 2) {
    return {
      bundles: [],
      note: 'At least two available products are needed to build bundles.',
    };
  }

  const orderIds = new Set(db.orders.filter((o) => o.business_id === businessId).map((o) => o.id));
  const perf = new Map<string, { qty: number; revenue: number; orders: number }>();
  for (const it of db.order_items) {
    if (!orderIds.has(it.order_id) || !it.product_id) continue;
    const cur = perf.get(it.product_id) || { qty: 0, revenue: 0, orders: 0 };
    cur.qty += Number(it.quantity || 0);
    cur.revenue += Number(it.line_total || 0);
    cur.orders += 1;
    perf.set(it.product_id, cur);
  }

  const costOf = (p: Record<string, any>) =>
    Number(p.production_cost || 0) + Number(p.packaging_cost || 0);
  const marginOf = (p: Record<string, any>) => Number(p.price || 0) - costOf(p);

  const ranked = [...products].sort((a, b) => {
    const qa = perf.get(a.id)?.qty || 0;
    const qb = perf.get(b.id)?.qty || 0;
    if (qb !== qa) return qb - qa;
    return marginOf(b) - marginOf(a);
  });
  let inStock = ranked.filter((p) => Number(p.stock || 0) > 0);
  if (inStock.length < 2) inStock = ranked;

  const pickCombo = (btype: string) => {
    const bySales = [...inStock].sort(
      (a, b) => (perf.get(b.id)?.qty || 0) - (perf.get(a.id)?.qty || 0)
    );
    const byPrice = [...inStock].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    if (btype === 'budget') return byPrice.slice(0, 3);
    if (btype === 'premium') return byPrice.length >= 3 ? byPrice.slice(-3) : byPrice;
    if (btype === 'family' || btype === 'festival' || btype === 'subscription') {
      const picked: Array<Record<string, any>> = [];
      const seen = new Set<string>();
      for (const p of bySales) {
        if (!seen.has(p.id)) {
          picked.push(p);
          seen.add(p.id);
        }
        if (picked.length >= 4) break;
      }
      return picked.length >= 2 ? picked : bySales.slice(0, 3);
    }
    return bySales.slice(0, 3);
  };

  const suggested: Array<Record<string, any>> = [];
  const seenSigs = new Set<string>();

  for (const [btype, label, baseDiscount] of BUNDLE_DEFS) {
    if (bundleType && btype !== bundleType) continue;
    const combo = pickCombo(btype);
    if (combo.length < 2) continue;
    const sig = combo.map((p) => p.id).sort().join(',');
    if (seenSigs.has(sig)) continue;
    seenSigs.add(sig);

    const original = Math.round(combo.reduce((s, p) => s + Number(p.price || 0), 0) * 100) / 100;
    const totalCost = Math.round(combo.reduce((s, p) => s + costOf(p), 0) * 100) / 100;

    const maxByDisc = Math.min(baseDiscount, Number(maxDiscountPercent) / 100);
    const floorPrice = totalCost * 1.05;
    let bundlePrice = Math.round(original * (1 - maxByDisc) * 100) / 100;
    if (bundlePrice < floorPrice) bundlePrice = Math.round(floorPrice * 100) / 100;

    const discountPct = original ? Math.round(((original - bundlePrice) / original) * 10000) / 100 : 0;
    const profit = Math.round((bundlePrice - totalCost) * 100) / 100;
    const margin = bundlePrice ? Math.round((profit / bundlePrice) * 10000) / 100 : 0;
    if (profit <= 0) continue;

    suggested.push({
      bundle_type: btype,
      name: label,
      product_ids: combo.map((p) => p.id),
      products: combo.map((p) => ({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        cost: Math.round(costOf(p) * 100) / 100,
      })),
      original_price: original,
      bundle_price: bundlePrice,
      total_cost: totalCost,
      discount_percent: discountPct,
      estimated_profit: profit,
      profit_margin_percent: margin,
      customer_saving: Math.round((original - bundlePrice) * 100) / 100,
      units_sold_together: Math.max(...combo.map((p) => perf.get(p.id)?.orders || 0), 0),
      loss_risk: false,
    });
  }

  if (suggested.length && isGeminiConfigured()) {
    try {
      const enriched = await generateJson<{ taglines?: string[] }>(
        'Suggest a catchy marketing tagline (max 10 words) for each bundle. Return JSON {"taglines": ["..."]} matching this order:\n' +
          suggested
            .map((b, i) => `${i + 1}. ${b.name}: ${b.products.map((p: any) => p.name).join(', ')}`)
            .join('\n'),
        {
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              taglines: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['taglines'],
          },
        }
      );
      const lines = enriched.taglines || [];
      suggested.forEach((b, i) => {
        if (typeof lines[i] === 'string' && lines[i].trim()) {
          b.tagline = lines[i].trim();
        }
      });
    } catch {
      // taglines are optional enrichment
    }
  }

  return {
    bundles: suggested,
    note: 'Bundle prices are calculated from your actual product costs and prices. Every suggestion keeps a positive profit. Estimated results are not guaranteed.',
  };
}

export function computeSegments(businessId: string) {
  const customers = db.customers.filter((c) => c.business_id === businessId);
  if (!customers.length) return { segments: [] };

  const now = Date.now();
  const buckets: Record<string, Array<Record<string, any>>> = {
    new: [],
    repeat: [],
    high_value: [],
    inactive: [],
    frequent: [],
    promo_responsive: [],
    category_interested: [],
  };

  for (const c of customers) {
    const orders = Number(c.total_orders || 0);
    const spent = Number(c.total_spent || 0);
    let idleDays: number | null = null;
    if (c.last_order_at) {
      const dt = new Date(c.last_order_at).getTime();
      if (!Number.isNaN(dt)) idleDays = Math.floor((now - dt) / 86400_000);
    }
    if (orders <= 1) buckets.new.push(c);
    if (orders >= 2) buckets.repeat.push(c);
    if (orders >= 4 || spent >= 3000) buckets.high_value.push(c);
    if (idleDays !== null && idleDays >= 60) buckets.inactive.push(c);
    if (orders >= 3) buckets.frequent.push(c);
    const tags = (c.tags || []).map((t: string) => String(t).toLowerCase());
    if (tags.some((t: string) => ['promo', 'offer', 'coupon', 'deal'].includes(t))) {
      buckets.promo_responsive.push(c);
    }
    if (tags.some((t: string) => ['pickle-lover', 'spice', 'sweets', 'snack'].includes(t))) {
      buckets.category_interested.push(c);
    }
  }

  const meta: Record<string, [string, string, string]> = {
    new: ['New Customers', 'Ordered once or never reordered', 'Welcome them with a first-order thank-you and a small repeat discount.'],
    repeat: ['Repeat Customers', 'Have ordered more than once', 'Reward loyalty early — offer a bundle or early access to new launches.'],
    high_value: ['High-Value Customers', '4+ orders or high lifetime spend', 'Give VIP treatment: exclusive festive gift boxes and priority delivery.'],
    inactive: ['Inactive Customers', 'No order in 60+ days', 'Send a win-back message with a limited comeback coupon.'],
    frequent: ['Frequent Buyers', '3+ orders', 'Invite them to a monthly subscription pack for predictable revenue.'],
    promo_responsive: ['Promotion Responders', 'Tagged as offer-responsive', 'They convert well on deals — time offers around festivals.'],
    category_interested: ['Category Specialists', 'Strong interest in one category', 'Cross-sell complementary items from that category.'],
  };

  const out = Object.entries(buckets)
    .filter(([, members]) => members.length > 0)
    .map(([key, members]) => {
      const [name, description, suggestion] = meta[key];
      return {
        segment_type: key,
        name,
        description,
        customer_count: members.length,
        customer_ids: members.map((m) => m.id),
        customers: members.map((m) => ({
          id: m.id,
          name: m.name,
          total_orders: m.total_orders,
          total_spent: m.total_spent,
          marketing_consent: m.marketing_consent,
        })),
        suggestion,
        consented_count: members.filter((m) => m.marketing_consent).length,
      };
    });

  return {
    segments: out,
    privacy_note:
      'Marketing suggestions only apply to customers who gave marketing consent. Non-consenting customers are excluded from outreach lists.',
  };
}

export function analyzeReviews(businessId: string, productId?: string) {
  const reviews = db.product_reviews.filter(
    (r) =>
      r.business_id === businessId &&
      r.status === 'Approved' &&
      (!productId || r.product_id === productId)
  );
  if (!reviews.length) {
    return { total: 0, message: 'No approved reviews to analyse yet.' };
  }

  const ratings = reviews.map((r) => Number(r.rating));
  const avg = Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 100) / 100;
  const positive = reviews.filter((r) => Number(r.rating) >= 4);
  const negative = reviews.filter((r) => Number(r.rating) <= 2);
  const neutral = reviews.filter((r) => Number(r.rating) === 3);

  const buckets: Record<string, any[]> = {
    packaging: [],
    delivery: [],
    taste: [],
    price: [],
    freshness: [],
  };
  const kwMap: Array<[string, string]> = [
    ['pack', 'packaging'],
    ['deliver', 'delivery'],
    ['ship', 'delivery'],
    ['taste', 'taste'],
    ['flavour', 'taste'],
    ['flavor', 'taste'],
    ['price', 'price'],
    ['cost', 'price'],
    ['fresh', 'freshness'],
  ];
  for (const r of reviews) {
    const text = `${r.title || ''} ${r.comment || ''}`.toLowerCase();
    for (const [kw, b] of kwMap) {
      if (text.includes(kw)) {
        buckets[b].push(r);
      }
    }
  }
  const labels: Record<string, string> = {
    packaging: 'Packaging',
    delivery: 'Delivery',
    taste: 'Taste & quality',
    price: 'Price',
    freshness: 'Freshness',
  };
  const themes = Object.entries(buckets)
    .filter(([, rows]) => rows.length > 0)
    .map(([k, rows]) => ({ theme: labels[k], mentions: rows.length }))
    .sort((a, b) => b.mentions - a.mentions);

  const complaints = negative.slice(0, 10).map((r) => ({
    rating: r.rating,
    comment: r.comment || r.title || '',
    product_id: r.product_id,
  }));

  const requested = reviews
    .filter((r) => {
      const text = `${r.title || ''} ${r.comment || ''}`.toLowerCase();
      return ['small pack', 'smaller', '50g', '250', 'request', 'please add', 'more variety'].some(
        (w) => text.includes(w)
      );
    })
    .slice(0, 10)
    .map((r) => r.comment || r.title);

  const dist: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  for (const r of ratings) dist[String(r)] = (dist[String(r)] || 0) + 1;

  return {
    total: reviews.length,
    average_rating: avg,
    rating_distribution: dist,
    positive_count: positive.length,
    negative_count: negative.length,
    neutral_count: neutral.length,
    themes,
    complaints,
    requested_products: requested,
    source: 'actual_approved_reviews',
    note: 'Only approved customer reviews are analysed. No reviews are invented.',
  };
}

export async function reviewRecommendations(businessId: string, productId?: string) {
  const summary = analyzeReviews(businessId, productId);
  if (!summary.total) {
    return { recommendations: [], summary };
  }

  const recs: Array<Record<string, any>> = [];
  if ((summary.average_rating ?? 5) < 4.0) {
    recs.push({
      title: 'Address recurring complaints before scaling ads',
      body: `Average rating is ${summary.average_rating}/5 across ${summary.total} reviews. Fix the top complaint theme first.`,
      priority: 'high',
    });
  }
  const packMentions = summary.themes?.find((t: any) => t.theme === 'Packaging')?.mentions || 0;
  if (packMentions) {
    recs.push({
      title: 'Improve packaging',
      body: `${packMentions} reviews mention packaging. Add a secondary seal and check jar lids before dispatch.`,
      priority: 'high',
    });
  }
  const delMentions = summary.themes?.find((t: any) => t.theme === 'Delivery')?.mentions || 0;
  if (delMentions) {
    recs.push({
      title: 'Review delivery partner performance',
      body: `${delMentions} reviews mention delivery. Share packaging handling guidelines with your courier.`,
      priority: 'medium',
    });
  }
  if ((summary.positive_count ?? 0) > (summary.negative_count ?? 0)) {
    recs.push({
      title: 'Showcase your best reviews',
      body: `${summary.positive_count} positive reviews vs ${summary.negative_count} negative. Feature 4-5 star reviews on your storefront and product pages.`,
      priority: 'medium',
    });
  }
  if (summary.requested_products?.length) {
    recs.push({
      title: 'Customers are asking for more variety',
      body: 'Recent reviews mention additional pack sizes or new items. Consider adding what they request.',
      priority: 'low',
    });
  }

  if (isGeminiConfigured()) {
    try {
      const extra = await generateJson<{ items?: Array<{ title: string; body: string }> }>(
        `Based on this review summary, suggest 2 short, concrete business improvements. Return JSON {"items":[{"title":"...","body":"..."}]}.\nSummary: ${JSON.stringify(
          {
            total: summary.total,
            average_rating: summary.average_rating,
            themes: summary.themes,
            complaints: summary.complaints,
          }
        )}`,
        {
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    body: { type: Type.STRING },
                  },
                },
              },
            },
            required: ['items'],
          },
        }
      );
      for (const it of (extra.items || []).slice(0, 2)) {
        if (it?.title) {
          const { cleaned } = screenClaims(it);
          recs.push({
            title: String(cleaned.title).slice(0, 160),
            body: String(cleaned.body || '').slice(0, 600),
            priority: 'medium',
            source: 'ai',
          });
        }
      }
    } catch {
      // Optional AI polish
    }
  }

  return { recommendations: recs, summary };
}
