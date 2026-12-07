import React, { useEffect, useRef, useState } from 'react';

/**
 * Animates its child into view the first time it scrolls on screen.
 *
 *   <Reveal delay={80}><section className="card" /></Reveal>
 *   <Reveal as="li" variant="left">…</Reveal>
 *
 * variant: '' (rise) | 'left' | 'right' | 'zoom'
 */
export default function Reveal({
  as: Tag = 'div',
  variant = '',
  delay = 0,
  className = '',
  threshold = 0.12,
  children,
  ...rest
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            io.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin: '0px 0px -48px 0px' }
    );

    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);

  const classes = [
    'mm-reveal',
    variant ? `mm-reveal--${variant}` : '',
    visible ? 'is-visible' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Tag
      ref={ref}
      className={classes}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}
