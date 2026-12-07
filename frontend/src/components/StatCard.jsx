import React from 'react';
import CountUp from './CountUp';

/**
 * Metric tile. Pass a preformatted `value` string, or a numeric `count`
 * (+ optional `format`) to have it animate up when scrolled into view.
 */
export default function StatCard({
  label,
  value,
  count,
  format,
  sub,
  alert = false,
  hint,
}) {
  const useCount =
    count !== undefined && count !== null && Number.isFinite(Number(count));

  return (
    <div className={`stat${alert ? ' stat--alert' : ''}`} title={hint}>
      <div className="stat__label">{label}</div>
      <div className="stat__value">
        {useCount ? (
          <CountUp value={Number(count)} format={format} />
        ) : (
          value
        )}
      </div>
      {sub && <div className="stat__sub">{sub}</div>}
    </div>
  );
}
