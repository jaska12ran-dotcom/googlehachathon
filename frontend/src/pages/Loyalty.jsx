import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import StatCard from '../components/StatCard';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';

const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const num = (n) => Number(n || 0).toLocaleString('en-IN');

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'rules', label: 'Reward rules' },
  { id: 'referrals', label: 'Referrals' },
  { id: 'transactions', label: 'Transactions' },
];

const RULE_FIELDS = [
  {
    name: 'points_per_rupee',
    label: 'Points per ₹1 spent',
    hint: 'How fast members earn, e.g. 1 = one point for every rupee of order value.',
  },
  {
    name: 'rupee_per_point',
    label: 'Rupee value of 1 point',
    hint: 'Redemption value, e.g. 0.25 means 100 points are worth ₹25.',
  },
  {
    name: 'min_redeem_points',
    label: 'Minimum points to redeem',
    hint: 'Members cannot cash out until their balance reaches this many points.',
  },
  {
    name: 'max_redeem_percent',
    label: 'Max % of a bill payable with points',
    hint: 'Caps point usage per order, e.g. 50 means points can cover at most half.',
  },
  {
    name: 'signup_bonus',
    label: 'Signup bonus points',
    hint: 'Awarded the moment a customer joins your loyalty programme.',
  },
  {
    name: 'referral_points',
    label: 'Referral reward points',
    hint: 'Paid to the referrer once the referred customer is recorded.',
  },
];

const RULE_LIMITS = {
  points_per_rupee: 10,
  rupee_per_point: 100,
  max_redeem_percent: 100,
};

const INT_FIELDS = ['min_redeem_points', 'signup_bonus', 'referral_points'];

const TYPE_BADGE = {
  earned: 'badge--green',
  redeemed: 'badge--amber',
  bonus: 'badge--blue',
  referral: 'badge--green',
  adjustment: 'badge--grey',
};

const REF_STATUS_BADGE = {
  Pending: 'badge--amber',
  Completed: 'badge--green',
  Rejected: 'badge--red',
};

const initials = (name) =>
  (name || '?')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const genKey = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export default function Loyalty() {
  const { activeBusiness } = useAuth();
  const toast = useToast();
  const bid = activeBusiness?.id;

  const [tab, setTab] = useState('overview');

  const summaryApi = useApi(
    bid ? '/loyalty/summary' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );
  const rulesApi = useApi(
    bid ? '/loyalty/rules' : null,
    { business_id: bid },
    { enabled: Boolean(bid) }
  );
  const txApi = useApi(
    bid && tab === 'transactions' ? '/loyalty/transactions' : null,
    { business_id: bid },
    { enabled: Boolean(bid && tab === 'transactions') }
  );
  const refApi = useApi(
    bid && tab === 'referrals' ? '/loyalty/referrals' : null,
    { business_id: bid },
    { enabled: Boolean(bid && tab === 'referrals') }
  );

  const summary = summaryApi.data;
  const rules = rulesApi.data;

  const [ruleForm, setRuleForm] = useState(null);
  const [savingRules, setSavingRules] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ referrer_customer_id: '', code: '' });
  const [createBusy, setCreateBusy] = useState(false);

  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemForm, setRedeemForm] = useState({
    code: '',
    referred_name: '',
    referred_email: '',
    referred_phone: '',
  });
  const [redeemBusy, setRedeemBusy] = useState(false);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({ customer_id: '', points: '', reason: '' });
  const [idemKey, setIdemKey] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);

  const needCustomers = Boolean(
    bid && (tab === 'referrals' || tab === 'transactions' || createOpen || adjustOpen)
  );
  const custApi = useApi(
    needCustomers ? '/customers' : null,
    { business_id: bid },
    { enabled: needCustomers }
  );
  const customers = custApi.data || [];

  useEffect(() => {
    if (!rules) return;
    setRuleForm({
      points_per_rupee: rules.points_per_rupee ?? '',
      rupee_per_point: rules.rupee_per_point ?? '',
      min_redeem_points: rules.min_redeem_points ?? '',
      max_redeem_percent: rules.max_redeem_percent ?? '',
      signup_bonus: rules.signup_bonus ?? '',
      referral_points: rules.referral_points ?? '',
    });
  }, [rules]);

  const customersById = {};
  customers.forEach((c) => {
    customersById[c.id] = c;
  });

  const levels = (rules && rules.levels) || (summary && summary.rules && summary.rules.levels) || [];
  const dist = summary?.levels_distribution || {};
  const levelCounts = levels.map((l) => Number(dist[l.name] || 0));
  const maxCount = Math.max(1, ...levelCounts);

  const levelBadge = (levelName) => {
    const idx = levels.findIndex((l) => l.name === levelName);
    if (idx <= 0) return 'badge--grey';
    if (idx === 1) return 'badge--blue';
    return 'badge--green';
  };

  const saveRules = async (e) => {
    e.preventDefault();
    const payload = { business_id: bid };
    let message = '';
    RULE_FIELDS.forEach((f) => {
      const raw = String(ruleForm?.[f.name] ?? '').trim();
      if (raw === '' || message) return;
      let v = Number(raw);
      if (INT_FIELDS.includes(f.name)) v = Math.round(v);
      if (Number.isNaN(v) || v < 0) {
        message = `${f.label} must be a non-negative number`;
      } else if (RULE_LIMITS[f.name] !== undefined && v > RULE_LIMITS[f.name]) {
        message = `${f.label} must be ${RULE_LIMITS[f.name]} or less`;
      } else {
        payload[f.name] = v;
      }
    });
    if (message) {
      toast.error(message);
      return;
    }
    if (Object.keys(payload).length === 1) {
      toast.warning('Nothing to save yet');
      return;
    }
    setSavingRules(true);
    try {
      await api.put('/loyalty/rules', payload);
      toast.success('Reward rules saved');
      await Promise.all([rulesApi.refetch(), summaryApi.refetch()]);
    } catch (err) {
      toast.fromError(err, 'Could not save reward rules');
    } finally {
      setSavingRules(false);
    }
  };

  const submitCreate = async () => {
    if (!createForm.referrer_customer_id) {
      toast.warning('Choose the customer who will share the code');
      return;
    }
    setCreateBusy(true);
    try {
      const body = {
        business_id: bid,
        referrer_customer_id: createForm.referrer_customer_id,
      };
      if (createForm.code.trim()) body.code = createForm.code.trim();
      const row = await api.post('/loyalty/referrals', body);
      toast.success(`Referral code ${row.code} created`);
      setCreateOpen(false);
      await refApi.refetch();
      await summaryApi.refetch();
    } catch (err) {
      toast.fromError(err, 'Could not create referral code');
    } finally {
      setCreateBusy(false);
    }
  };

  const submitRedeem = async () => {
    if (!redeemForm.code.trim() || !redeemForm.referred_name.trim()) {
      toast.warning('Code and referred customer name are required');
      return;
    }
    setRedeemBusy(true);
    try {
      await api.post('/loyalty/referrals/redeem', {
        business_id: bid,
        code: redeemForm.code.trim(),
        referred_name: redeemForm.referred_name.trim(),
        ...(redeemForm.referred_email.trim() ? { referred_email: redeemForm.referred_email.trim() } : {}),
        ...(redeemForm.referred_phone.trim() ? { referred_phone: redeemForm.referred_phone.trim() } : {}),
      });
      toast.success('Referral applied — reward points awarded');
      setRedeemOpen(false);
      setRedeemForm({ code: '', referred_name: '', referred_email: '', referred_phone: '' });
      await Promise.all([refApi.refetch(), custApi.refetch(), summaryApi.refetch()]);
    } catch (err) {
      toast.fromError(err, 'Could not redeem that code');
    } finally {
      setRedeemBusy(false);
    }
  };

  const openAdjust = () => {
    setAdjustForm({ customer_id: '', points: '', reason: '' });
    setIdemKey(genKey());
    setAdjustOpen(true);
  };

  const submitAdjust = async () => {
    const points = Number(adjustForm.points);
    if (!adjustForm.customer_id) {
      toast.warning('Choose a customer');
      return;
    }
    if (!adjustForm.points.trim() || Number.isNaN(points) || points === 0) {
      toast.warning('Points must be a non-zero number');
      return;
    }
    if (!adjustForm.reason.trim()) {
      toast.warning('A reason is required for every adjustment');
      return;
    }
    setAdjustBusy(true);
    try {
      const res = await api.post('/loyalty/adjust', {
        business_id: bid,
        customer_id: adjustForm.customer_id,
        points,
        reason: adjustForm.reason.trim(),
        idempotency_key: idemKey,
      });
      toast.success(`Points updated — balance is now ${num(res.balance)} (${res.level})`);
      setAdjustOpen(false);
      await Promise.all([txApi.refetch(), summaryApi.refetch(), custApi.refetch()]);
    } catch (err) {
      toast.fromError(err, 'Could not adjust points');
    } finally {
      setAdjustBusy(false);
    }
  };

  if (!bid) {
    return (
      <EmptyState
        icon="★"
        title="Set up your business first"
        message="Loyalty points, reward rules and referrals are stored against your business profile."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const loadingSummary = summaryApi.loading;
  const summaryError = summaryApi.error;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Loyalty &amp; referrals</h1>
          <p>
            {activeBusiness.name} · {summary ? `${num(summary.total_customers)} members` : 'loading members…'}
          </p>
        </div>
        <div className="page-head__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              setRedeemOpen(true);
            }}
          >
            Redeem a code
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setCreateOpen(true)}
          >
            + Create referral code
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`tab${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {summaryError && (
        <div className="alert alert--error mb-3" role="alert">
          <strong>Could not load loyalty data</strong>
          {summaryError.message}
        </div>
      )}

      {tab === 'overview' && (
        <>
          <div className="grid grid--4 mb-3">
            <StatCard
              label="Total members"
              value={loadingSummary ? '…' : num(summary?.total_customers)}
              sub="Customers in your programme"
            />
            <StatCard
              label="Points issued"
              value={loadingSummary ? '…' : num(summary?.total_points_issued)}
              sub="Earned, bonus and referral points"
            />
            <StatCard
              label="Points redeemed"
              value={loadingSummary ? '…' : num(summary?.total_points_redeemed)}
              sub="Cash value already used"
            />
            <StatCard
              label="Outstanding points"
              value={loadingSummary ? '…' : num(summary?.outstanding_points)}
              sub={`Worth ${inr(
                Number(summary?.outstanding_points || 0) *
                  Number(summary?.rules?.rupee_per_point || 0)
              )} at current rules`}
              alert={Number(summary?.outstanding_points || 0) > 0}
            />
          </div>

          <div className="grid grid--2">
            <section className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Members by level</h2>
                  <p className="card__subtitle">Distribution across your reward tiers</p>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setTab('rules')}
                >
                  Edit levels →
                </button>
              </div>
              {loadingSummary && <div className="skeleton" style={{ height: 140 }} />}
              {!loadingSummary && levels.length === 0 && (
                <p className="muted small mb-0">No reward levels configured yet.</p>
              )}
              {!loadingSummary &&
                levels.map((lv, i) => {
                  const count = levelCounts[i] || 0;
                  return (
                    <div key={lv.name} className="mb-2">
                      <div className="flex-between small" style={{ marginBottom: 4 }}>
                        <span style={{ fontWeight: 600 }}>{lv.name}</span>
                        <span className="mono muted">
                          {num(count)} {count === 1 ? 'member' : 'members'}
                          {lv.min_points ? ` · from ${num(lv.min_points)} pts` : ''}
                        </span>
                      </div>
                      <div className="progress">
                        <div
                          className="progress__bar"
                          style={{
                            width: `${count === 0 ? 0 : Math.max(8, (count / maxCount) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Top members</h2>
                  <p className="card__subtitle">Highest point balances right now</p>
                </div>
                <Link to="/app/customers" className="btn btn--ghost btn--sm">
                  All customers →
                </Link>
              </div>
              {loadingSummary && <div className="skeleton" style={{ height: 140 }} />}
              {!loadingSummary && (summary?.top_members || []).length === 0 && (
                <p className="muted small mb-0">
                  No members yet — points appear as customers place orders.
                </p>
              )}
              {(summary?.top_members || []).map((m) => (
                <div key={m.id} className="flex-between mb-2">
                  <div className="flex-center gap-1">
                    <span className="avatar">{initials(m.name)}</span>
                    <div>
                      <strong className="small">{m.name || 'Customer'}</strong>
                      <div className="tiny muted">
                        <span className={`badge ${levelBadge(m.level)}`}>{m.level || 'Bronze'}</span>
                      </div>
                    </div>
                  </div>
                  <span className="mono small">{num(m.points)} pts</span>
                </div>
              ))}
            </section>
          </div>

          <div className="grid grid--3 mt-3">
            <StatCard
              label="Referral codes"
              value={loadingSummary ? '…' : num(summary?.referrals?.total)}
              sub="Codes issued to customers"
            />
            <StatCard
              label="Completed referrals"
              value={loadingSummary ? '…' : num(summary?.referrals?.completed)}
              sub="Rewards paid out"
            />
            <StatCard
              label="Pending referrals"
              value={loadingSummary ? '…' : num(summary?.referrals?.pending)}
              sub="Awaiting a referred customer"
              alert={Number(summary?.referrals?.pending || 0) > 0}
            />
          </div>
        </>
      )}

      {tab === 'rules' && (
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Reward rules</h2>
              <p className="card__subtitle">
                Saved to your business — these drive earning, redemption and referral rewards
              </p>
            </div>
            <span className="badge badge--grey">
              {rules ? 'Loaded from server' : 'Loading…'}
            </span>
          </div>

          {rulesApi.loading && <div className="skeleton" style={{ height: 180 }} />}
          {rulesApi.error && (
            <div className="alert alert--error" role="alert">
              {rulesApi.error.message}
            </div>
          )}

          {!rulesApi.loading && ruleForm && (
            <form onSubmit={saveRules} noValidate>
              <div className="form-row">
                {RULE_FIELDS.slice(0, 2).map((f) => (
                  <div className="field" key={f.name}>
                    <label className="field__label" htmlFor={`rule-${f.name}`}>
                      {f.label}
                    </label>
                    <input
                      id={`rule-${f.name}`}
                      className="input"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={ruleForm[f.name] ?? ''}
                      onChange={(e) =>
                        setRuleForm((r) => ({ ...r, [f.name]: e.target.value }))
                      }
                    />
                    <div className="field__hint">{f.hint}</div>
                  </div>
                ))}
              </div>
              <div className="form-row">
                {RULE_FIELDS.slice(2, 4).map((f) => (
                  <div className="field" key={f.name}>
                    <label className="field__label" htmlFor={`rule-${f.name}`}>
                      {f.label}
                    </label>
                    <input
                      id={`rule-${f.name}`}
                      className="input"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={ruleForm[f.name] ?? ''}
                      onChange={(e) =>
                        setRuleForm((r) => ({ ...r, [f.name]: e.target.value }))
                      }
                    />
                    <div className="field__hint">{f.hint}</div>
                  </div>
                ))}
              </div>
              <div className="form-row">
                {RULE_FIELDS.slice(4).map((f) => (
                  <div className="field" key={f.name}>
                    <label className="field__label" htmlFor={`rule-${f.name}`}>
                      {f.label}
                    </label>
                    <input
                      id={`rule-${f.name}`}
                      className="input"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={ruleForm[f.name] ?? ''}
                      onChange={(e) =>
                        setRuleForm((r) => ({ ...r, [f.name]: e.target.value }))
                      }
                    />
                    <div className="field__hint">{f.hint}</div>
                  </div>
                ))}
              </div>

              <div className="flex gap-1">
                <button type="submit" className="btn btn--primary" disabled={savingRules}>
                  {savingRules && <span className="btn__spinner" aria-hidden="true" />}
                  {savingRules ? 'Saving…' : 'Save rules'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={savingRules}
                  onClick={() => rulesApi.refetch()}
                >
                  Reload from server
                </button>
              </div>

              <p className="muted small mt-3 mb-0">
                Level thresholds ({(rules?.levels || []).map((l) => `${l.name} ${l.min_points}+`).join(' · ') ||
                  'none configured'}) are fixed by the platform and shown here for reference.
              </p>
            </form>
          )}
        </section>
      )}

      {tab === 'referrals' && (
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Referral codes</h2>
              <p className="card__subtitle">Codes your customers share with friends</p>
            </div>
            <div className="flex gap-1">
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setCreateOpen(true)}>
                Create code
              </button>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => setRedeemOpen(true)}>
                Redeem code
              </button>
            </div>
          </div>

          {refApi.loading && <div className="skeleton" style={{ height: 140 }} />}
          {refApi.error && (
            <div className="alert alert--error" role="alert">
              {refApi.error.message}
            </div>
          )}
          {!refApi.loading && !refApi.error && (refApi.data || []).length === 0 && (
            <EmptyState
              icon="⇄"
              title="No referral codes yet"
              message="Create a code for a happy customer — they share it, you record the referred friend, and both sides earn points."
              action={
                <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}>
                  Create referral code
                </button>
              }
            />
          )}
          {!refApi.loading && !refApi.error && (refApi.data || []).length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Referrer</th>
                    <th>Referred</th>
                    <th>Status</th>
                    <th className="th-num">Reward points</th>
                    <th className="th-num">Reward value</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {(refApi.data || []).map((r) => (
                    <tr key={r.id}>
                      <td className="mono">
                        <strong>{r.code}</strong>
                      </td>
                      <td>{customersById[r.referrer_customer_id]?.name || '—'}</td>
                      <td>{customersById[r.referred_customer_id]?.name || '—'}</td>
                      <td>
                        <span className={`badge ${REF_STATUS_BADGE[r.status] || 'badge--grey'}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="td-num mono">{num(r.reward_points)}</td>
                      <td className="td-num mono">{inr(r.reward_amount)}</td>
                      <td>{fmtDate(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'transactions' && (
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Points ledger</h2>
              <p className="card__subtitle">Every earn, redemption, bonus and manual adjustment</p>
            </div>
            <button type="button" className="btn btn--primary btn--sm" onClick={openAdjust}>
              Adjust points
            </button>
          </div>

          {txApi.loading && <div className="skeleton" style={{ height: 140 }} />}
          {txApi.error && (
            <div className="alert alert--error" role="alert">
              {txApi.error.message}
            </div>
          )}
          {!txApi.loading && !txApi.error && (txApi.data || []).length === 0 && (
            <EmptyState
              icon="±"
              title="No point movements yet"
              message="Transactions are recorded as customers earn or spend points."
            />
          )}
          {!txApi.loading && !txApi.error && (txApi.data || []).length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Type</th>
                    <th className="th-num">Points</th>
                    <th className="th-num">Balance after</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {(txApi.data || []).map((t) => {
                    const pts = Number(t.points || 0);
                    return (
                      <tr key={t.id}>
                        <td>{fmtDate(t.created_at)}</td>
                        <td>{customersById[t.customer_id]?.name || '—'}</td>
                        <td>
                          <span className={`badge ${TYPE_BADGE[t.type] || 'badge--grey'}`}>
                            {t.type}
                          </span>
                        </td>
                        <td
                          className="td-num mono"
                          style={{ color: pts < 0 ? '#a5311f' : '#1f6f43', fontWeight: 600 }}
                        >
                          {pts > 0 ? `+${num(pts)}` : num(pts)}
                        </td>
                        <td className="td-num mono">{num(t.balance_after)}</td>
                        <td className="small muted">{t.description || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ------------------------------------------------ Create referral code */}
      <Modal
        open={createOpen}
        title="Create referral code"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setCreateOpen(false)}
              disabled={createBusy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={submitCreate}
              disabled={createBusy}
            >
              {createBusy && <span className="btn__spinner" aria-hidden="true" />}
              Create code
            </button>
          </>
        }
      >
        <div className="field">
          <label className="field__label" htmlFor="ref-customer">
            Referring customer
          </label>
          <select
            id="ref-customer"
            className="select"
            value={createForm.referrer_customer_id}
            onChange={(e) => setCreateForm((f) => ({ ...f, referrer_customer_id: e.target.value }))}
          >
            <option value="">Select a customer…</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.loyalty_points || 0} pts
              </option>
            ))}
          </select>
          <div className="field__hint">
            The reward is paid to this customer when someone redeems their code.
          </div>
        </div>
        <div className="field mb-0">
          <label className="field__label" htmlFor="ref-code">
            Custom code (optional)
          </label>
          <input
            id="ref-code"
            className="input"
            type="text"
            placeholder="Leave blank to generate one"
            value={createForm.code}
            onChange={(e) => setCreateForm((f) => ({ ...f, code: e.target.value }))}
          />
          <div className="field__hint">Letters and numbers work best — codes are unique per business.</div>
        </div>
        {customers.length === 0 && (
          <div className="alert alert--warning mt-2" role="alert">
            You need at least one customer first.{' '}
            <Link to="/app/customers">Add customers →</Link>
          </div>
        )}
      </Modal>

      {/* ------------------------------------------------ Redeem referral code */}
      <Modal
        open={redeemOpen}
        title="Redeem a referral code"
        onClose={() => setRedeemOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setRedeemOpen(false)}
              disabled={redeemBusy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={submitRedeem}
              disabled={redeemBusy}
            >
              {redeemBusy && <span className="btn__spinner" aria-hidden="true" />}
              Redeem code
            </button>
          </>
        }
      >
        <div className="field">
          <label className="field__label" htmlFor="redeem-code">
            Referral code
          </label>
          <input
            id="redeem-code"
            className="input mono"
            type="text"
            placeholder="e.g. PRIYA1234"
            value={redeemForm.code}
            onChange={(e) => setRedeemForm((f) => ({ ...f, code: e.target.value }))}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="redeem-name">
            Referred customer name
          </label>
          <input
            id="redeem-name"
            className="input"
            type="text"
            placeholder="Friend's full name"
            value={redeemForm.referred_name}
            onChange={(e) => setRedeemForm((f) => ({ ...f, referred_name: e.target.value }))}
          />
        </div>
        <div className="form-row">
          <div className="field">
            <label className="field__label" htmlFor="redeem-email">
              Email (optional)
            </label>
            <input
              id="redeem-email"
              className="input"
              type="email"
              placeholder="friend@example.com"
              value={redeemForm.referred_email}
              onChange={(e) => setRedeemForm((f) => ({ ...f, referred_email: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="redeem-phone">
              Phone (optional)
            </label>
            <input
              id="redeem-phone"
              className="input"
              type="tel"
              placeholder="+91…"
              value={redeemForm.referred_phone}
              onChange={(e) => setRedeemForm((f) => ({ ...f, referred_phone: e.target.value }))}
            />
          </div>
        </div>
        <div className="field__hint mb-0">
          Creates the referred customer, marks the code completed and pays the referrer once.
          Already-used, duplicate or self-referral codes are rejected by the server.
        </div>
      </Modal>

      {/* ------------------------------------------------ Adjust points */}
      <Modal
        open={adjustOpen}
        title="Adjust points"
        onClose={() => setAdjustOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setAdjustOpen(false)}
              disabled={adjustBusy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={submitAdjust}
              disabled={adjustBusy}
            >
              {adjustBusy && <span className="btn__spinner" aria-hidden="true" />}
              Apply adjustment
            </button>
          </>
        }
      >
        <div className="field">
          <label className="field__label" htmlFor="adj-customer">
            Customer
          </label>
          <select
            id="adj-customer"
            className="select"
            value={adjustForm.customer_id}
            onChange={(e) => setAdjustForm((f) => ({ ...f, customer_id: e.target.value }))}
          >
            <option value="">Select a customer…</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.loyalty_points || 0} pts
              </option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <div className="field">
            <label className="field__label" htmlFor="adj-points">
              Points (+ or −)
            </label>
            <input
              id="adj-points"
              className="input mono"
              type="number"
              step="1"
              placeholder="e.g. 50 or -100"
              value={adjustForm.points}
              onChange={(e) => setAdjustForm((f) => ({ ...f, points: e.target.value }))}
            />
            <div className="field__hint">Negative values deduct points.</div>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="adj-reason">
              Reason
            </label>
            <input
              id="adj-reason"
              className="input"
              type="text"
              placeholder="e.g. Correction for order #1042"
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm((f) => ({ ...f, reason: e.target.value }))}
            />
            <div className="field__hint">Stored in the ledger — required.</div>
          </div>
        </div>
        <div className="field__hint mb-0">
          This adjustment carries a unique key (<span className="mono">{idemKey || '—'}</span>) so
          submitting twice will not double-credit the customer.
        </div>
      </Modal>
    </>
  );
}
