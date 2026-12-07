import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { StatusBadge } from './Dashboard';

const inr = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const OBJECTIVES = ['Sales', 'Awareness', 'Retention', 'Launch'];
const CHANNELS = ['Instagram', 'Facebook', 'WhatsApp', 'All'];

const isoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fmtDate = (s) =>
  s ? new Date(`${String(s).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  }) : '—';

export default function CampaignPlanner() {
  const { activeBusiness, backendStatus } = useAuth();
  const toast = useToast();
  const bid = activeBusiness?.id;
  const aiReady = Boolean(backendStatus?.gemini_configured);

  const { data: products } = useApi(
    bid ? '/products' : null,
    { business_id: bid, per_page: 100 },
    { enabled: Boolean(bid) }
  );

  const {
    data: campaigns,
    loading: campaignsLoading,
    error: campaignsError,
    refetch: refetchCampaigns,
  } = useApi(bid ? '/campaigns' : null, { business_id: bid }, { enabled: Boolean(bid) });

  /* ------------------------------------------------------------- plan form */
  const [form, setForm] = useState({
    product_id: '',
    target_audience: '',
    objective: 'Sales',
    budget: '',
    duration_days: '14',
    channel: 'Instagram',
    language: 'English',
  });
  const [formTried, setFormTried] = useState(false);
  const [planRes, setPlanRes] = useState(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState(null);
  const [saveBusy, setSaveBusy] = useState(false);

  const budgetNum = Number(form.budget);
  const daysNum = Number(form.duration_days);
  const budgetInvalid = !(budgetNum > 0);
  const daysInvalid = !(daysNum >= 1 && daysNum <= 365);

  const runPlan = async () => {
    setFormTried(true);
    if (budgetInvalid || daysInvalid) {
      toast.error('Enter a budget above ₹0 and a duration between 1 and 365 days');
      return;
    }
    setPlanBusy(true);
    setPlanError(null);
    try {
      const selected = (products || []).find((p) => p.id === form.product_id);
      const res = await api.post('/campaigns/plan', {
        business_id: bid,
        product_id: form.product_id || undefined,
        product_name: selected ? selected.name : undefined,
        target_audience: form.target_audience || undefined,
        objective: form.objective,
        budget: budgetNum,
        duration_days: daysNum,
        channel: form.channel,
        language: form.language,
      });
      setPlanRes(res);
      if (res?.flagged_claims_removed > 0) {
        toast.info(`${res.flagged_claims_removed} risky claim(s) were removed from the plan`);
      }
    } catch (err) {
      setPlanError(err);
      toast.fromError(err, 'Could not build the campaign plan');
    } finally {
      setPlanBusy(false);
    }
  };

  const saveAsCampaign = async () => {
    const p = planRes?.plan;
    if (!p) return;
    if (budgetInvalid || daysInvalid) {
      setFormTried(true);
      toast.error('Enter a budget above ₹0 and a duration between 1 and 365 days');
      return;
    }
    setSaveBusy(true);
    try {
      const start = new Date();
      const end = new Date(start.getTime() + daysNum * 86400000);
      await api.post('/campaigns', {
        business_id: bid,
        name: p.campaign_name || 'Untitled campaign',
        product_id: form.product_id || undefined,
        objective: p.objective_restated || form.objective,
        target_audience: p.target_customers || form.target_audience || undefined,
        budget: budgetNum,
        duration_days: daysNum,
        channel: form.channel,
        status: 'Draft',
        start_date: isoDate(start),
        end_date: isoDate(end),
        schedule: { posting_schedule: p.posting_schedule || [] },
        strategy: {
          promotional_strategy: p.promotional_strategy || '',
          recommended_offers: p.recommended_offers || [],
        },
        content: { advertising_content: p.advertising_content || {} },
        metrics: { metrics_to_track: p.metrics_to_track || [] },
      });
      toast.success('Saved as a draft campaign below');
      refetchCampaigns();
    } catch (err) {
      toast.fromError(err, 'Could not save the campaign');
    } finally {
      setSaveBusy(false);
    }
  };

  /* -------------------------------------------------------------- detail */
  const [detailId, setDetailId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [perf, setPerf] = useState({
    date: '', impressions: '', reach: '', clicks: '', conversions: '', revenue: '', spend: '',
  });
  const [perfBusy, setPerfBusy] = useState(false);
  const [delTarget, setDelTarget] = useState(null);

  const refreshDetail = async (id) => {
    const [d, cal] = await Promise.all([
      api.get(`/campaigns/${id}`),
      api.get(`/campaigns/${id}/calendar`),
    ]);
    setDetail(d);
    setCalendar(cal);
  };

  const openDetail = async (c) => {
    setDetailId(c.id);
    setDetail(null);
    setCalendar(null);
    setDetailLoading(true);
    try {
      await refreshDetail(c.id);
    } catch (err) {
      toast.fromError(err, 'Could not load campaign details');
      setDetailId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setDetailId(null);
    setDetail(null);
    setCalendar(null);
  };

  const addPerf = async (e) => {
    e.preventDefault();
    if (!detail?.campaign) return;
    setPerfBusy(true);
    try {
      await api.post(`/campaigns/${detail.campaign.id}/performance`, {
        date: perf.date || undefined,
        impressions: Number(perf.impressions || 0),
        reach: Number(perf.reach || 0),
        clicks: Number(perf.clicks || 0),
        conversions: Number(perf.conversions || 0),
        revenue: Number(perf.revenue || 0),
        spend: Number(perf.spend || 0),
      });
      toast.success('Performance recorded');
      setPerf({
        date: '', impressions: '', reach: '', clicks: '', conversions: '', revenue: '', spend: '',
      });
      await refreshDetail(detail.campaign.id);
    } catch (err) {
      toast.fromError(err, 'Could not record performance');
    } finally {
      setPerfBusy(false);
    }
  };

  const changeStatus = async (c, status) => {
    try {
      await api.post(`/campaigns/${c.id}/status`, { status });
      toast.success(`${c.name} → ${status}`);
      refetchCampaigns();
    } catch (err) {
      toast.fromError(err, 'Could not update the status');
    }
  };

  /* --------------------------------------------------------------- guard */
  if (!bid) {
    return (
      <EmptyState
        icon="◔"
        title="Set up your business first"
        message="Campaign planning starts from your business profile and products."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const list = Array.isArray(campaigns) ? campaigns : [];
  const plan = planRes?.plan;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Campaign Planner</h1>
          <p>
            Plan a campaign with AI, then track it against real numbers. Plans are drafts —
            nothing is published automatically.
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/app/marketing" className="btn btn--secondary">✎ Marketing studio</Link>
        </div>
      </div>

      {!aiReady && (
        <div className="alert alert--warning mb-3" role="alert">
          <div>
            <strong>AI features are paused</strong>
            Add <code>GEMINI_API_KEY</code> to <code>backend/.env</code> and restart the server
            to enable the AI campaign planner. Your existing campaigns, performance tracking and
            calendars keep working without it.
          </div>
        </div>
      )}

      {/* ------------------------------------------------- Section A: plan with AI */}
      <section className="card mb-3">
        <div className="card__header">
          <div>
            <h2 className="card__title">Plan a campaign with AI</h2>
            <p className="card__subtitle">
              Set the basics — the plan comes back with a schedule, offers and a budget split.
            </p>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label className="field__label" htmlFor="cp-product">Product (optional)</label>
            <select
              id="cp-product"
              className="select"
              value={form.product_id}
              onChange={(e) => setForm({ ...form, product_id: e.target.value })}
            >
              <option value="">Whole product range</option>
              {(products || []).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cp-audience">Target audience</label>
            <input
              id="cp-audience"
              className="input"
              value={form.target_audience}
              onChange={(e) => setForm({ ...form, target_audience: e.target.value })}
              placeholder="e.g. Local women aged 25-45 who buy gift boxes"
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cp-objective">Objective</label>
            <select
              id="cp-objective"
              className="select"
              value={form.objective}
              onChange={(e) => setForm({ ...form, objective: e.target.value })}
            >
              {OBJECTIVES.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cp-budget">Budget (₹) *</label>
            <input
              id="cp-budget"
              className={`input${formTried && budgetInvalid ? ' input--error' : ''}`}
              type="number"
              min="1"
              step="100"
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: e.target.value })}
              placeholder="5000"
            />
            {formTried && budgetInvalid && (
              <p className="field__error">Enter a budget above ₹0.</p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cp-days">Duration (days) *</label>
            <input
              id="cp-days"
              className={`input${formTried && daysInvalid ? ' input--error' : ''}`}
              type="number"
              min="1"
              max="365"
              value={form.duration_days}
              onChange={(e) => setForm({ ...form, duration_days: e.target.value })}
            />
            {formTried && daysInvalid && (
              <p className="field__error">Between 1 and 365 days.</p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cp-channel">Channel</label>
            <select
              id="cp-channel"
              className="select"
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value })}
            >
              {CHANNELS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="cp-language">Language</label>
            <select
              id="cp-language"
              className="select"
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
            >
              {['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Bengali', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi'].map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-1 wrap">
          <button
            type="button"
            className="btn btn--primary"
            onClick={runPlan}
            disabled={planBusy || !aiReady}
          >
            {planBusy && <span className="btn__spinner" aria-hidden="true" />}
            {plan ? 'Regenerate plan' : 'Generate plan'}
          </button>
          {plan && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={saveAsCampaign}
              disabled={saveBusy}
            >
              {saveBusy && <span className="btn__spinner" aria-hidden="true" />}
              Save as campaign
            </button>
          )}
        </div>

        {!aiReady && (
          <p className="field__hint">
            The AI planner is disabled until <code>GEMINI_API_KEY</code> is added to{' '}
            <code>backend/.env</code>.
          </p>
        )}

        {planError && (
          <div className="alert alert--error mt-2" role="alert">
            {planError.message}
          </div>
        )}
      </section>

      {planBusy && (
        <div className="flex-center mb-3">
          <div className="spinner" aria-hidden="true" />
          <span className="muted small">Building your campaign plan…</span>
        </div>
      )}

      {plan && !planBusy && (
        <section className="card mb-3">
          <div className="card__header">
            <div>
              <h2 className="card__title">{plan.campaign_name || 'Campaign plan'}</h2>
              <p className="card__subtitle">
                {plan.objective_restated} · {inr(form.budget)} over {form.duration_days} days ·{' '}
                {form.channel}
              </p>
            </div>
            <div className="flex-center gap-1">
              <span className={`badge ${planRes.generated_by === 'gemini' ? 'badge--blue' : 'badge--grey'}`}>
                {planRes.generated_by === 'gemini' ? 'AI draft' : 'Rules-based draft'}
              </span>
              <button type="button" className="btn btn--secondary btn--sm" onClick={saveAsCampaign} disabled={saveBusy}>
                Save as campaign
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={runPlan} disabled={planBusy}>
                Regenerate
              </button>
            </div>
          </div>

          <div className="grid grid--2 mb-2">
            <div>
              <div className="tiny muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Target customers
              </div>
              <div className="small">{plan.target_customers || '—'}</div>
            </div>
            <div>
              <div className="tiny muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Objective
              </div>
              <div className="small">{plan.objective_restated || form.objective}</div>
            </div>
          </div>

          <div className="tiny muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Promotional strategy
          </div>
          <p className="small">{plan.promotional_strategy || '—'}</p>

          <div className="tiny muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Recommended offers
          </div>
          {(plan.recommended_offers || []).length === 0 ? (
            <p className="small muted">No offers suggested.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {(plan.recommended_offers || []).map((o, i) => (
                <li key={i} className="small">{o}</li>
              ))}
            </ul>
          )}

          <div className="divider" />

          <div className="grid grid--2">
            <div
              style={{
                border: '1px solid var(--cream-300)',
                borderRadius: 12,
                padding: '0.9rem 1rem',
                background: 'var(--cream-100)',
              }}
            >
              <div className="tiny muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Ad content
              </div>
              <strong className="small">{plan.advertising_content?.headline}</strong>
              <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
                {plan.advertising_content?.body}
              </p>
              <span className="badge badge--green">CTA: {plan.advertising_content?.cta || 'Order now'}</span>
            </div>

            <div>
              <div className="tiny muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Budget allocation
              </div>
              {(plan.budget_allocation || []).map((a, i) => (
                <div key={i} className="mb-1">
                  <div className="flex-between small" style={{ marginBottom: 4 }}>
                    <span>{a.channel}</span>
                    <span className="mono">{Number(a.percent || 0)}%</span>
                  </div>
                  <div className="progress">
                    <div
                      className="progress__bar"
                      style={{ width: `${Math.min(100, Number(a.percent || 0))}%` }}
                    />
                  </div>
                </div>
              ))}
              <div className="tiny muted mt-1">Splits are estimates and are normalised to 100%.</div>
            </div>
          </div>

          <div className="divider" />

          <div className="tiny muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Posting schedule
          </div>
          {(plan.posting_schedule || []).length === 0 ? (
            <p className="small muted">No schedule returned.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Channel</th>
                    <th>Content type</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {(plan.posting_schedule || []).map((s, i) => (
                    <tr key={i}>
                      <td className="mono">Day {s.day_offset}</td>
                      <td>{s.channel}</td>
                      <td>{s.content_type}</td>
                      <td className="small">{s.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="tiny muted mt-2 mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Metrics to track
          </div>
          <div className="flex gap-1 wrap">
            {(plan.metrics_to_track || []).map((m, i) => (
              <span key={i} className="badge badge--grey">{m}</span>
            ))}
          </div>

          {plan.expected_range_note && (
            <div className="alert alert--info mt-2" role="note">
              <div>{plan.expected_range_note}</div>
            </div>
          )}
        </section>
      )}

      {/* ------------------------------------------------------ Section B: campaigns */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2 className="card__title">Your campaigns</h2>
            <p className="card__subtitle">
              Start, pause, complete or inspect any campaign — and record real results.
            </p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => refetchCampaigns()}>
            Refresh
          </button>
        </div>

        {campaignsLoading && (
          <div className="grid" style={{ gap: '0.6rem' }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 52 }} />
            ))}
          </div>
        )}

        {campaignsError && (
          <div className="alert alert--error" role="alert">
            {campaignsError.message}
          </div>
        )}

        {!campaignsLoading && !campaignsError && list.length === 0 && (
          <p className="muted small mb-0">
            No campaigns yet. Generate a plan above and press “Save as campaign”.
          </p>
        )}

        {list.length > 0 && (
          <div className="table-wrap mt-1">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Channel</th>
                  <th className="th-num">Budget</th>
                  <th>Status</th>
                  <th>Dates</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong className="small">{c.name}</strong>
                      {c.ai_generated && <span className="badge badge--blue" style={{ marginLeft: 6 }}>AI</span>}
                      <div className="tiny muted">{c.objective || ''}</div>
                    </td>
                    <td>{c.channel || '—'}</td>
                    <td className="td-num mono">{inr(c.budget)}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td className="tiny">
                      {fmtDate(c.start_date)} → {fmtDate(c.end_date)}
                    </td>
                    <td className="right">
                      <div className="flex-center gap-1" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => openDetail(c)}>
                          View
                        </button>
                        {c.status === 'Draft' && (
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => changeStatus(c, 'Active')}>
                            Start
                          </button>
                        )}
                        {c.status === 'Active' && (
                          <>
                            <button type="button" className="btn btn--secondary btn--sm" onClick={() => changeStatus(c, 'Paused')}>
                              Pause
                            </button>
                            <button type="button" className="btn btn--secondary btn--sm" onClick={() => changeStatus(c, 'Completed')}>
                              Complete
                            </button>
                          </>
                        )}
                        {c.status === 'Paused' && (
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => changeStatus(c, 'Active')}>
                            Resume
                          </button>
                        )}
                        <button type="button" className="btn btn--danger btn--sm" onClick={() => setDelTarget(c)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* --------------------------------------------------------- detail modal */}
      <Modal
        open={Boolean(detailId)}
        title={detail?.campaign?.name || 'Campaign details'}
        onClose={closeDetail}
        wide
        footer={
          <button type="button" className="btn btn--secondary" onClick={closeDetail}>
            Close
          </button>
        }
      >
        {detailLoading && (
          <div className="flex-center">
            <div className="spinner" aria-hidden="true" />
            <span className="muted small">Loading…</span>
          </div>
        )}

        {!detailLoading && detail?.campaign && (
          <>
            <div className="flex-center gap-1 wrap mb-2">
              <StatusBadge status={detail.campaign.status} />
              <span className="badge badge--grey">{detail.campaign.channel || 'No channel'}</span>
              <span className="badge badge--grey">{inr(detail.campaign.budget)} budget</span>
              <span className="badge badge--grey">{detail.campaign.duration_days || '—'} days</span>
            </div>

            <div className="grid grid--2 mb-2">
              <div>
                <div className="tiny muted" style={{ textTransform: 'uppercase' }}>Objective</div>
                <div className="small">{detail.campaign.objective || '—'}</div>
              </div>
              <div>
                <div className="tiny muted" style={{ textTransform: 'uppercase' }}>Target audience</div>
                <div className="small">{detail.campaign.target_audience || '—'}</div>
              </div>
              <div>
                <div className="tiny muted" style={{ textTransform: 'uppercase' }}>Start</div>
                <div className="small">{fmtDate(detail.campaign.start_date)}</div>
              </div>
              <div>
                <div className="tiny muted" style={{ textTransform: 'uppercase' }}>End</div>
                <div className="small">{fmtDate(detail.campaign.end_date)}</div>
              </div>
            </div>

            {detail.campaign.strategy?.promotional_strategy && (
              <>
                <div className="tiny muted mb-1" style={{ textTransform: 'uppercase' }}>Strategy</div>
                <p className="small">{detail.campaign.strategy.promotional_strategy}</p>
                {(detail.campaign.strategy.recommended_offers || []).length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {detail.campaign.strategy.recommended_offers.map((o, i) => (
                      <li key={i} className="small">{o}</li>
                    ))}
                  </ul>
                )}
              </>
            )}

            <div className="divider" />

            <div className="tiny muted mb-1" style={{ textTransform: 'uppercase' }}>
              Performance
            </div>
            {(detail.performance || []).length === 0 ? (
              <p className="small muted">
                No results recorded yet. Add your first row below — numbers come from you, not
                from estimates.
              </p>
            ) : (
              <div className="table-wrap mb-2">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th className="th-num">Impr.</th>
                      <th className="th-num">Reach</th>
                      <th className="th-num">Clicks</th>
                      <th className="th-num">Conv.</th>
                      <th className="th-num">Revenue</th>
                      <th className="th-num">Spend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.performance.map((p) => (
                      <tr key={p.id || p.date}>
                        <td className="mono tiny">{p.date}</td>
                        <td className="td-num mono">{p.impressions}</td>
                        <td className="td-num mono">{p.reach}</td>
                        <td className="td-num mono">{p.clicks}</td>
                        <td className="td-num mono">{p.conversions}</td>
                        <td className="td-num mono">{inr(p.revenue)}</td>
                        <td className="td-num mono">{inr(p.spend)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <form onSubmit={addPerf}>
              <div className="form-row">
                <div className="field">
                  <label className="field__label" htmlFor="perf-date">Date</label>
                  <input
                    id="perf-date"
                    className="input"
                    type="date"
                    value={perf.date}
                    onChange={(e) => setPerf({ ...perf, date: e.target.value })}
                  />
                  <p className="field__hint">Leave blank for today.</p>
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="perf-imp">Impressions</label>
                  <input
                    id="perf-imp"
                    className="input"
                    type="number"
                    min="0"
                    value={perf.impressions}
                    onChange={(e) => setPerf({ ...perf, impressions: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="perf-reach">Reach</label>
                  <input
                    id="perf-reach"
                    className="input"
                    type="number"
                    min="0"
                    value={perf.reach}
                    onChange={(e) => setPerf({ ...perf, reach: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="perf-clicks">Clicks</label>
                  <input
                    id="perf-clicks"
                    className="input"
                    type="number"
                    min="0"
                    value={perf.clicks}
                    onChange={(e) => setPerf({ ...perf, clicks: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="perf-conv">Conversions</label>
                  <input
                    id="perf-conv"
                    className="input"
                    type="number"
                    min="0"
                    value={perf.conversions}
                    onChange={(e) => setPerf({ ...perf, conversions: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="perf-rev">Revenue (₹)</label>
                  <input
                    id="perf-rev"
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    value={perf.revenue}
                    onChange={(e) => setPerf({ ...perf, revenue: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="perf-spend">Spend (₹)</label>
                  <input
                    id="perf-spend"
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    value={perf.spend}
                    onChange={(e) => setPerf({ ...perf, spend: e.target.value })}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn--primary btn--sm" disabled={perfBusy}>
                {perfBusy && <span className="btn__spinner" aria-hidden="true" />}
                Record performance
              </button>
            </form>

            <div className="divider" />

            <div className="tiny muted mb-1" style={{ textTransform: 'uppercase' }}>
              Calendar
            </div>
            {(calendar?.entries || []).length === 0 ? (
              <p className="small muted">
                Nothing scheduled yet. Saved plans include a posting schedule that shows up here.
              </p>
            ) : (
              <div className="grid" style={{ gap: '0.5rem' }}>
                {(calendar.entries || []).map((e, i) => (
                  <div
                    key={i}
                    className="flex-between small"
                    style={{
                      borderLeft: `3px solid ${e.kind === 'actual' ? 'var(--green-500)' : 'var(--info)'}`,
                      paddingLeft: 10,
                    }}
                  >
                    <div>
                      <span className={`badge ${e.kind === 'actual' ? 'badge--green' : 'badge--blue'}`}>
                        {e.kind === 'actual' ? 'Actual' : 'Planned'}
                      </span>{' '}
                      <span className="mono">
                        {typeof e.date === 'number' ? `Day ${e.date}` : fmtDate(e.date)}
                      </span>
                      {e.channel ? ` · ${e.channel}` : ''}
                      {e.type ? ` · ${e.type}` : ''}
                      {e.note && <div className="tiny muted">{e.note}</div>}
                    </div>
                    {e.kind === 'actual' && (
                      <div className="tiny mono right">
                        {e.conversions ?? 0} conv. · {inr(e.revenue)} rev · {inr(e.spend)} spend
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(delTarget)}
        title="Delete campaign?"
        message={`“${delTarget?.name || ''}” and its performance history will be permanently removed.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDelTarget(null)}
        onConfirm={async () => {
          try {
            await api.del(`/campaigns/${delTarget.id}`);
            toast.success('Campaign deleted');
            if (detailId === delTarget.id) closeDetail();
            setDelTarget(null);
            refetchCampaigns();
          } catch (err) {
            toast.fromError(err, 'Could not delete the campaign');
            throw err;
          }
        }}
      />
    </>
  );
}
