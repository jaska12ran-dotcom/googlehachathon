import React, { useId } from 'react';
import { useNavigate } from 'react-router-dom';
import CountUp from './CountUp';

function Sparkline({ data = [], alert = false }) {
  const gradId = useId();
  if (!Array.isArray(data) || data.length < 2) return null;
  const w = 74;
  const h = 30;
  const pad = 2;
  const nums = data.map((v) => Number(v) || 0);
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const pts = nums.map((v, i) => {
    const x = (i / (nums.length - 1)) * (w - pad * 2) + pad;
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return [x, y];
  });
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${h} L${pts[0][0].toFixed(1)},${h} Z`;
  const stroke = alert ? '#b7791f' : '#1f6f43';

  return (
    <svg className="stat__spark" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Interactive KPI tile. Pass `to` or `onClick` to turn the metric into a drill-down control,
 * and optional `spark` array for a live inline sparkline.
 */
export default function StatCard({
  label,
  value,
  count,
  format,
  sub,
  alert = false,
  hint,
  to,
  onClick,
  spark,
}) {
  const navigate = useNavigate();
  const useCount =
    count !== undefined && count !== null && Number.isFinite(Number(count));
  const interactive = Boolean(to || onClick);

  const handleClick = () => {
    if (onClick) onClick();
    if (to) navigate(to);
  };

  const inner = (
    <>
      <div className="stat__top">
        <div style={{ minWidth: 0 }}>
          <div className="stat__label">{label}</div>
          <div className="stat__value">
            {useCount ? <CountUp value={Number(count)} format={format} /> : value}
          </div>
        </div>
        <Sparkline data={spark} alert={alert} />
      </div>
      {sub && (
        <div className="stat__sub">
          <span>{sub}</span>
          {interactive && (
            <span className="stat__arrow" aria-hidden="true">
              Open →
            </span>
          )}
        </div>
      )}
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`stat stat--interactive${alert ? ' stat--alert' : ''}`}
        title={hint}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={`stat${alert ? ' stat--alert' : ''}`} title={hint}>
      {inner}
    </div>
  );
}
