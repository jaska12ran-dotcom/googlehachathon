import React, { useState } from 'react';
import { safeImageSrc } from '../utils/safeUrl';

function getCategoryTheme(categoryName = '', tags = [], name = '') {
  const hay = `${categoryName} ${name} ${(tags || []).join(' ')}`.toLowerCase();
  if (hay.includes('pickle') || hay.includes('avakaya') || hay.includes('gongura')) {
    return { kind: 'pickle', bg: 'linear-gradient(145deg, #f9efe4 0%, #f1dccb 100%)', accent: '#9e381e', deep: '#6b1d0d' };
  }
  if (hay.includes('spice') || hay.includes('powder') || hay.includes('podi') || hay.includes('sambar')) {
    return { kind: 'spice', bg: 'linear-gradient(145deg, #fbf3df 0%, #f0dfb6 100%)', accent: '#b45309', deep: '#78350f' };
  }
  if (hay.includes('sweet') || hay.includes('ladoo') || hay.includes('mysore') || hay.includes('pak')) {
    return { kind: 'sweet', bg: 'linear-gradient(145deg, #fdf6df 0%, #f6e3ae 100%)', accent: '#c98a16', deep: '#854d0e' };
  }
  return { kind: 'snack', bg: 'linear-gradient(145deg, #eef6f0 0%, #dbeadd 100%)', accent: '#1f6f43', deep: '#13472b' };
}

function ArtisanalFallbackArt({ theme, name }) {
  return (
    <div
      className="homemade-fallback"
      style={{ background: theme.bg }}
      role="img"
      aria-label={name || 'Homemade product'}
    >
      <svg viewBox="0 0 120 90" width="84" height="64" fill="none" aria-hidden="true">
        {theme.kind === 'pickle' && (
          <>
            <ellipse cx="60" cy="76" rx="28" ry="5" fill="rgba(0,0,0,0.08)" />
            <rect x="38" y="24" width="44" height="48" rx="10" fill="#ffffff" stroke={theme.deep} strokeWidth="2.2" />
            <rect x="42" y="34" width="36" height="33" rx="6" fill={theme.accent} opacity="0.88" />
            <rect x="40" y="16" width="40" height="9" rx="3" fill="#c79b52" stroke={theme.deep} strokeWidth="2" />
            <rect x="44" y="42" width="32" height="16" rx="3" fill="#fdfaf3" />
            <line x1="50" y1="48" x2="70" y2="48" stroke={theme.deep} strokeWidth="2" strokeLinecap="round" />
            <line x1="53" y1="53" x2="67" y2="53" stroke={theme.accent} strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}
        {theme.kind === 'spice' && (
          <>
            <ellipse cx="60" cy="75" rx="32" ry="5" fill="rgba(0,0,0,0.08)" />
            <path d="M32 45 C32 64 44 72 60 72 C76 72 88 64 88 45 Z" fill="#f7efe2" stroke={theme.deep} strokeWidth="2.2" />
            <path d="M36 45 C42 30 52 24 60 24 C68 24 78 30 84 45 Z" fill={theme.accent} />
            <circle cx="54" cy="36" r="2" fill="#fde68a" />
            <circle cx="64" cy="39" r="1.8" fill="#fde68a" />
            <circle cx="58" cy="31" r="1.6" fill="#fef3c7" />
          </>
        )}
        {theme.kind === 'sweet' && (
          <>
            <ellipse cx="60" cy="75" rx="34" ry="5" fill="rgba(0,0,0,0.08)" />
            <rect x="28" y="46" width="64" height="24" rx="5" fill="#fffaf0" stroke={theme.deep} strokeWidth="2" />
            <path d="M34 46 L42 32 L78 32 L86 46 Z" fill="#f3e5c8" stroke={theme.deep} strokeWidth="2" />
            <rect x="40" y="39" width="14" height="10" rx="2" fill={theme.accent} />
            <rect x="56" y="39" width="14" height="10" rx="2" fill="#d99b26" />
            <rect x="48" y="51" width="14" height="10" rx="2" fill={theme.accent} />
            <rect x="64" y="51" width="14" height="10" rx="2" fill="#e5ab3c" />
          </>
        )}
        {theme.kind === 'snack' && (
          <>
            <ellipse cx="60" cy="75" rx="33" ry="5" fill="rgba(0,0,0,0.08)" />
            <path d="M28 48 C28 65 42 72 60 72 C78 72 92 65 92 48 Z" fill="#ffffff" stroke={theme.deep} strokeWidth="2.2" />
            <path d="M36 47 C40 34 50 30 60 32 C70 30 80 34 84 47" stroke="#d4932a" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M42 46 C46 37 54 35 60 37 C66 35 74 37 78 46" stroke="#b97719" strokeWidth="3" strokeLinecap="round" />
            <circle cx="52" cy="40" r="1.8" fill="#1f6f43" />
            <circle cx="67" cy="41" r="1.8" fill="#1f6f43" />
          </>
        )}
      </svg>
      <span className="homemade-fallback__label">{name}</span>
    </div>
  );
}

export default function HomemadeProductVisual({
  src,
  alt,
  name,
  categoryName,
  tags,
  className = '',
  style,
  loading = 'lazy',
  compact = false,
}) {
  const [broken, setBroken] = useState(false);
  const theme = getCategoryTheme(categoryName, tags, name || alt);
  const validatedSrc = safeImageSrc(src);

  if (validatedSrc && !broken) {
    return (
      <img
        src={validatedSrc}
        alt={alt || name || 'Homemade product'}
        loading={loading}
        referrerPolicy="no-referrer"
        className={className}
        style={style}
        onError={() => setBroken(true)}
      />
    );
  }

  if (compact) {
    return (
      <div
        className={`homemade-fallback homemade-fallback--compact ${className}`}
        style={{ background: theme.bg, color: theme.deep, ...style }}
        aria-label={alt || name || 'Homemade product'}
      >
        <span>{(name || alt || 'H').slice(0, 1).toUpperCase()}</span>
      </div>
    );
  }

  return <ArtisanalFallbackArt theme={theme} name={name || alt} />;
}

/** Pointer-reactive realistic studio tilt & light-reflection handler */
export function attachCardLightEffect(e) {
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const px = ((e.clientX - rect.left) / rect.width) * 100;
  const py = ((e.clientY - rect.top) / rect.height) * 100;
  const rx = ((py - 50) / 50) * -4.2;
  const ry = ((px - 50) / 50) * 4.2;
  el.style.setProperty('--px', `${px.toFixed(1)}%`);
  el.style.setProperty('--py', `${py.toFixed(1)}%`);
  el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
  el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
}

export function resetCardLightEffect(e) {
  const el = e.currentTarget;
  el.style.setProperty('--px', '50%');
  el.style.setProperty('--py', '35%');
  el.style.setProperty('--rx', '0deg');
  el.style.setProperty('--ry', '0deg');
}
