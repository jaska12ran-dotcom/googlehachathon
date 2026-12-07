import React, { useEffect, useRef, useState } from 'react';

const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

/**
 * Counts from its previous value to `value` with an eased ramp.
 * Starts when scrolled into view; re-animates whenever the value changes
 * (so data arriving from the API animates in rather than snapping).
 *
 *   <CountUp value={124500} format={(v) => '₹' + Math.round(v).toLocaleString('en-IN')} />
 */
export default function CountUp({
  value,
  format,
  duration = 1000,
  className = '',
  as: Tag = 'span',
}) {
  const target = Number(value);
  const [display, setDisplay] = useState(0);
  const frameRef = useRef(0);
  const fromRef = useRef(0);
  const startedRef = useRef(false);
  const nodeRef = useRef(null);

  const render = (v) => (format ? format(v) : Math.round(v).toLocaleString('en-IN'));

  // Kick off on first entry into the viewport.
  useEffect(() => {
    if (!Number.isFinite(target)) return undefined;
    const el = nodeRef.current;
    if (!el) return undefined;

    if (typeof IntersectionObserver === 'undefined') {
      startedRef.current = true;
      animate(target);
      return undefined;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !startedRef.current) {
            startedRef.current = true;
            animate(target);
            io.disconnect();
            break;
          }
        }
      },
      { threshold: 0.4 }
    );

    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  // Re-animate when the value changes after we have started.
  useEffect(() => {
    if (startedRef.current && Number.isFinite(target)) animate(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  useEffect(
    () => () => cancelAnimationFrame(frameRef.current),
    []
  );

  function animate(to) {
    cancelAnimationFrame(frameRef.current);
    const from = fromRef.current;
    const start = performance.now();

    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const next = from + (to - from) * easeOutQuart(t);
      fromRef.current = next;
      setDisplay(next);
      if (t < 1) frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);
  }

  if (!Number.isFinite(target)) {
    return (
      <Tag ref={nodeRef} className={className}>
        {render(0)}
      </Tag>
    );
  }

  return (
    <Tag ref={nodeRef} className={className} aria-label={render(target)}>
      {render(display)}
    </Tag>
  );
}
