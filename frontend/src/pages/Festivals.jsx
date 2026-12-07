import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';

const fmtDate = (s) =>
  s
    ? new Date(`${String(s).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

function daysLabel(days) {
  if (days === undefined || days === null) return '';
  if (days < 0) return 'Passed';
  if (days === 0) return 'Today';
  if (days === 1) return 'In 1 day';
  return `In ${days} days`;
}

export default function Festivals() {
  const { activeBusiness, backendStatus } = useAuth();
  const toast = useToast();
  const bid = activeBusiness?.id;
  const aiReady = Boolean(backendStatus?.gemini_configured);

  const yearNow = new Date().getFullYear();
  const [year, setYear] = useState(yearNow);

  const {
    data,
    loading,
    error,
    refetch,
  } = useApi(
    bid ? '/recommendations/festivals' : null,
    { business_id: bid, year },
    { enabled: Boolean(bid) }
  );

  /* ------------------------------------------------------------- plan modal */
  const [planFor, setPlanFor] = useState(null);
  const [planRes, setPlanRes] = useState(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState(null);

  const runPlan = async (festival) => {
    setPlanFor(festival);
    setPlanRes(null);
    setPlanError(null);
    setPlanBusy(true);
    try {
      const res = await api.post('/recommendations/festivals/plan', {
        business_id: bid,
        festival: festival.name,
      });
      setPlanRes(res);
    } catch (err) {
      setPlanError(err);
      toast.fromError(err, 'Could not build a festival plan');
    } finally {
      setPlanBusy(false);
    }
  };

  /* ------------------------------------------------------- custom dates */
  const [custom, setCustom] = useState({ name: '', date: '', notes: '' });
  const [customBusy, setCustomBusy] = useState(false);
  const [delTarget, setDelTarget] = useState(null);

  const addCustom = async (e) => {
    e.preventDefault();
    if (!custom.name.trim() || !custom.date) {
      toast.error('Both a name and a date are required');
      return;
    }
    setCustomBusy(true);
    try {
      await api.post('/recommendations/festivals', {
        business_id: bid,
        name: custom.name.trim(),
        date: custom.date,
        notes: custom.notes || undefined,
      });
      toast.success('Date added');
      setCustom({ name: '', date: '', notes: '' });
      refetch();
    } catch (err) {
      toast.fromError(err, 'Could not add the date');
    } finally {
      setCustomBusy(false);
    }
  };

  const addFestivalToDate = async (f) => {
    try {
      await api.post('/recommendations/festivals', {
        business_id: bid,
        name: f.name,
        date: f.date,
        notes: `Built-in festival · ${f.region || 'India'}`,
      });
      toast.success(`${f.name} added to your dates`);
      refetch();
    } catch (err) {
      toast.fromError(err, 'Could not add this date');
    }
  };

  /* --------------------------------------------------------------- guard */
  if (!bid) {
    return (
      <EmptyState
        icon="❋"
        title="Set up your business first"
        message="Your festival calendar and important business dates hang off your business profile."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const festivals = [...(data?.festivals || [])].sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  );
  const customDates = [...(data?.custom_dates || [])].sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  );
  const plan = planRes?.plan;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Festival calendar</h1>
          <p>
            Built-in festival dates for India, plus the dates that matter to your business.
            Plans are suggestions — you decide what to run.
          </p>
        </div>
        <div className="page-head__actions">
          <label className="field__label" htmlFor="fest-year" style={{ marginBottom: 0 }}>
            Year
          </label>
          <select
            id="fest-year"
            className="select"
            style={{ width: 'auto' }}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[yearNow - 1, yearNow, yearNow + 1].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      {!aiReady && (
        <div className="alert alert--warning mb-3" role="alert">
          <div>
            <strong>AI features are paused</strong>
            Add <code>GEMINI_API_KEY</code> to <code>backend/.env</code> and restart the server
            to get tailored AI festival plans. Calendar dates and your own business dates keep
            working without it.
          </div>
        </div>
      )}

      {error && (
        <div className="alert alert--error mb-3" role="alert">
          {error.message}
        </div>
      )}

      <section className="card mb-3">
        <div className="card__header">
          <div>
            <h2 className="card__title">Festivals in {data?.year || year}</h2>
            <p className="card__subtitle">
              Built-in reference data, sorted by date. Tap “Plan campaign” for a suggested
              schedule, or add it to your own dates.
            </p>
          </div>
          <span className="badge badge--grey">{festivals.length} listed</span>
        </div>

        {loading && (
          <div className="grid" style={{ gap: '0.6rem' }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton" style={{ height: 78 }} />
            ))}
          </div>
        )}

        {!loading && festivals.length === 0 && (
          <p className="muted small mb-0">
            No built-in festivals are listed for {year}. The built-in reference calendar
            currently covers 2026 — pick another year, or add your own dates below.
          </p>
        )}

        {!loading &&
          festivals.map((f) => (
            <div
              key={`${f.name}-${f.date}`}
              style={{
                border: '1px solid var(--cream-300)',
                borderRadius: 12,
                padding: '0.9rem 1rem',
                marginBottom: '0.75rem',
                borderLeft: `4px solid ${f.is_upcoming ? 'var(--green-500)' : 'var(--cream-400)'}`,
              }}
            >
              <div className="flex-between">
                <div style={{ minWidth: 0 }}>
                  <div className="flex-center gap-1 wrap">
                    <strong>{f.name}</strong>
                    <span className="badge badge--blue">{f.region || 'All India'}</span>
                    <span className={`badge ${f.is_upcoming ? 'badge--green' : 'badge--grey'}`}>
                      {daysLabel(f.days_until)}
                    </span>
                  </div>
                  <div className="tiny muted">
                    {fmtDate(f.date)}
                    {f.days > 1 ? ` · ${f.days} days` : ''}
                  </div>
                  {(f.themes || []).length > 0 && (
                    <div className="flex gap-1 wrap mt-1">
                      {f.themes.map((t) => (
                        <span key={t} className="badge badge--grey">{t}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex-center gap-1">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => runPlan(f)}
                    disabled={planBusy}
                  >
                    Plan campaign
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => addFestivalToDate(f)}
                  >
                    Add to my dates
                  </button>
                </div>
              </div>
            </div>
          ))}
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h2 className="card__title">My important business dates</h2>
            <p className="card__subtitle">
              Launches, anniversaries, local melas — anything you want a reminder for.
            </p>
          </div>
        </div>

        <form onSubmit={addCustom} className="mb-2">
          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="cd-name">Date name *</label>
              <input
                id="cd-name"
                className="input"
                value={custom.name}
                onChange={(e) => setCustom({ ...custom, name: e.target.value })}
                placeholder="e.g. Shop anniversary"
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="cd-date">Date *</label>
              <input
                id="cd-date"
                className="input"
                type="date"
                value={custom.date}
                onChange={(e) => setCustom({ ...custom, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="cd-notes">Notes</label>
              <input
                id="cd-notes"
                className="input"
                value={custom.notes}
                onChange={(e) => setCustom({ ...custom, notes: e.target.value })}
                placeholder="Optional — e.g. prepare 20 gift boxes"
              />
            </div>
          </div>
          <button type="submit" className="btn btn--primary btn--sm" disabled={customBusy}>
            {customBusy && <span className="btn__spinner" aria-hidden="true" />}
            Add date
          </button>
        </form>

        {customDates.length === 0 ? (
          <p className="muted small mb-0">
            No personal dates yet. Add one above, or use “Add to my dates” on a festival.
          </p>
        ) : (
          customDates.map((d) => (
            <div
              key={d.id}
              className="flex-between small"
              style={{
                borderTop: '1px solid var(--cream-200)',
                paddingTop: 10,
                paddingBottom: 10,
              }}
            >
              <div>
                <strong>{d.name}</strong>
                <div className="tiny muted">
                  {fmtDate(d.date)}
                  {d.notes ? ` · ${d.notes}` : ''}
                </div>
              </div>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={() => setDelTarget(d)}
              >
                Delete
              </button>
            </div>
          ))
        )}
      </section>

      {/* --------------------------------------------------------- plan modal */}
      <Modal
        open={Boolean(planFor)}
        title={planFor ? `Plan for ${planFor.name}` : 'Festival plan'}
        onClose={() => {
          setPlanFor(null);
          setPlanRes(null);
          setPlanError(null);
        }}
        wide
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => planFor && runPlan(planFor)}
              disabled={planBusy}
            >
              Regenerate
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                setPlanFor(null);
                setPlanRes(null);
              }}
            >
              Close
            </button>
          </>
        }
      >
        {planBusy && (
          <div className="flex-center">
            <div className="spinner" aria-hidden="true" />
            <span className="muted small">Building the plan…</span>
          </div>
        )}

        {planError && (
          <div className="alert alert--error" role="alert">
            {planError.message}
          </div>
        )}

        {!planBusy && plan && (
          <>
            <div className="flex-center gap-1 wrap mb-2">
              <span className={`badge ${planRes.generated_by === 'gemini' ? 'badge--blue' : 'badge--grey'}`}>
                {planRes.generated_by === 'gemini' ? 'AI plan' : 'Rules-based plan'}
              </span>
              {plan.theme && <span className="badge badge--grey">Theme: {plan.theme}</span>}
            </div>

            {planRes.note && (
              <div className="alert alert--info mb-2" role="note">
                <div>{planRes.note}</div>
              </div>
            )}

            <h3 className="card__title mb-1">{plan.campaign_name}</h3>

            <div className="tiny muted mb-1" style={{ textTransform: 'uppercase' }}>
              Products to push
            </div>
            <div className="flex gap-1 wrap mb-2">
              {(plan.recommended_products || []).length === 0 ? (
                <span className="small muted">No specific products suggested.</span>
              ) : (
                (plan.recommended_products || []).map((p, i) => (
                  <span key={i} className="badge badge--green">{p}</span>
                ))
              )}
            </div>

            <div className="tiny muted mb-1" style={{ textTransform: 'uppercase' }}>
              Posting schedule
            </div>
            {(plan.posting_schedule || []).length === 0 ? (
              <p className="small muted">No schedule suggested.</p>
            ) : (
              <div className="table-wrap mb-2">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(plan.posting_schedule || []).map((s, i) => (
                      <tr key={i}>
                        <td className="mono small" style={{ whiteSpace: 'nowrap' }}>{s.when}</td>
                        <td className="small">{s.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="tiny muted mb-1" style={{ textTransform: 'uppercase' }}>
              Offer ideas
            </div>
            {(plan.offer_ideas || []).length === 0 ? (
              <p className="small muted">No offer ideas suggested.</p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {(plan.offer_ideas || []).map((o, i) => (
                  <li key={i} className="small">{o}</li>
                ))}
              </ul>
            )}

            {(plan.content_ideas || []).length > 0 && (
              <>
                <div className="tiny muted mt-2 mb-1" style={{ textTransform: 'uppercase' }}>
                  Content ideas
                </div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {(plan.content_ideas || []).map((c, i) => (
                    <li key={i} className="small">{c}</li>
                  ))}
                </ul>
              </>
            )}

            {plan.budget_tip && (
              <div className="alert alert--info mt-2" role="note">
                <div>
                  <strong>Budget tip</strong>
                  {plan.budget_tip}
                </div>
              </div>
            )}

            <p className="tiny muted mt-2 mb-0">
              Suggestions only — offers, timing and spend are your call, and no sales result is
              guaranteed.
            </p>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(delTarget)}
        title="Delete this date?"
        message={`“${delTarget?.name || ''}” will be removed from your important dates.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDelTarget(null)}
        onConfirm={async () => {
          try {
            await api.del(`/recommendations/festivals/${delTarget.id}`);
            toast.success('Date deleted');
            setDelTarget(null);
            refetch();
          } catch (err) {
            toast.fromError(err, 'Could not delete the date');
            throw err;
          }
        }}
      />
    </>
  );
}
