import React from 'react';

export function MarketMateLogo({ size = 32, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mm-bg" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2a8551" />
          <stop offset="100%" stopColor="#12452c" />
        </linearGradient>
        <linearGradient id="mm-leaf" x1="16" y1="10" x2="29" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fdfaf3" />
          <stop offset="100%" stopColor="#b7e3c8" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="10" fill="url(#mm-bg)" />
      <path
        d="M11 28V14.5L16.5 21L22 14.5L27.5 21V28"
        stroke="url(#mm-leaf)"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M29.5 9.5L30.6 12.4L33.5 13.5L30.6 14.6L29.5 17.5L28.4 14.6L25.5 13.5L28.4 12.4L29.5 9.5Z"
        fill="#f0c674"
      />
    </svg>
  );
}

export function WhatsAppLogo({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#25D366" />
      <path
        d="M16 6.5C10.76 6.5 6.5 10.67 6.5 15.8C6.5 17.64 7.05 19.35 7.98 20.8L6.8 25.2L11.35 24.03C12.75 24.8 14.33 25.2 16 25.2C21.24 25.2 25.5 21.03 25.5 15.8C25.5 10.67 21.24 6.5 16 6.5Z"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M13.1 11.9C12.9 11.45 12.68 11.44 12.48 11.43H11.95C11.75 11.43 11.43 11.51 11.16 11.81C10.89 12.11 10.12 12.83 10.12 14.28C10.12 15.73 11.19 17.13 11.34 17.33C11.49 17.53 13.41 20.61 16.44 21.79C18.96 22.77 19.47 22.58 20.02 22.53C20.57 22.48 21.79 21.81 22.04 21.11C22.29 20.41 22.29 19.82 22.21 19.69C22.13 19.56 21.93 19.49 21.63 19.34C21.33 19.19 19.87 18.48 19.6 18.38C19.33 18.28 19.13 18.23 18.93 18.53C18.73 18.83 18.16 19.49 17.99 19.69C17.82 19.89 17.64 19.91 17.34 19.76C17.04 19.61 16.08 19.3 14.94 18.3C14.06 17.52 13.46 16.56 13.29 16.26C13.12 15.96 13.27 15.8 13.42 15.65C13.56 15.51 13.72 15.29 13.87 15.11C14.02 14.93 14.07 14.81 14.17 14.61C14.27 14.41 14.22 14.23 14.15 14.08C14.07 13.93 13.47 12.45 13.1 11.9Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function InstagramLogo({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ig-grad" x1="4" y1="28" x2="28" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F58529" />
          <stop offset="45%" stopColor="#DD2A7B" />
          <stop offset="75%" stopColor="#8134AF" />
          <stop offset="100%" stopColor="#515BD4" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#ig-grad)" />
      <rect x="7" y="7" width="18" height="18" rx="5" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="16" cy="16" r="4.2" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="21.4" cy="10.6" r="1.2" fill="#FFFFFF" />
    </svg>
  );
}

export function FacebookLogo({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#1877F2" />
      <path
        d="M17.8 26V17.4H20.7L21.1 14H17.8V11.8C17.8 10.8 18.1 10.1 19.5 10.1H21.2V7.1C20.9 7.06 19.8 6.95 18.6 6.95C15.9 6.95 14.1 8.56 14.1 11.5V14H11.2V17.4H14.1V26H17.8Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function GeminiLogo({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gem-grad" x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="50%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="#EEF4FF" />
      <path
        d="M16 4.5C16.8 10.8 21.2 15.2 27.5 16C21.2 16.8 16.8 21.2 16 27.5C15.2 21.2 10.8 16.8 4.5 16C10.8 15.2 15.2 10.8 16 4.5Z"
        fill="url(#gem-grad)"
      />
    </svg>
  );
}

export function RazorpayLogo({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#072654" />
      <path d="M18.6 6.5L13.4 25.5H9.2L12.6 13.1L18.6 6.5Z" fill="#3395FF" />
      <path d="M22.8 6.5L17.6 25.5H14.1L19.3 6.5H22.8Z" fill="#FFFFFF" />
    </svg>
  );
}

export function UpiLogo({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#F8F9FA" stroke="#DEE2E6" />
      <path d="M11 8L19 16L11 24H15.2L23.2 16L15.2 8H11Z" fill="#097939" />
      <path d="M7.5 8L15.5 16L7.5 24H11.5L19.5 16L11.5 8H7.5Z" fill="#F37E20" />
    </svg>
  );
}

export function SupabaseLogo({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#1C1C1C" />
      <path
        d="M17.8 25.5C17.2 26.2 16 25.8 16 24.8V17.4H22.4C23.5 17.4 24.1 16.1 23.4 15.2L15.2 6.5C14.6 5.8 13.4 6.2 13.4 7.2V14.6H7.2C6.1 14.6 5.5 15.9 6.2 16.8L14.4 25.5H17.8Z"
        fill="#3ECF8E"
      />
    </svg>
  );
}

export function GoogleMapsLogo({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#F1F8E9" />
      <path
        d="M16 5.5C11.86 5.5 8.5 8.86 8.5 13C8.5 18.62 16 26.5 16 26.5C16 26.5 23.5 18.62 23.5 13C23.5 8.86 20.14 5.5 16 5.5Z"
        fill="#EA4335"
      />
      <circle cx="16" cy="13" r="3.2" fill="#FFFFFF" />
    </svg>
  );
}

export function ChannelLogo({ channel, size = 20, className = '' }) {
  const key = String(channel || '').toLowerCase();
  if (key.includes('whatsapp')) return <WhatsAppLogo size={size} className={className} />;
  if (key.includes('instagram')) return <InstagramLogo size={size} className={className} />;
  if (key.includes('facebook')) return <FacebookLogo size={size} className={className} />;
  if (key.includes('gemini')) return <GeminiLogo size={size} className={className} />;
  if (key.includes('razorpay')) return <RazorpayLogo size={size} className={className} />;
  if (key.includes('upi')) return <UpiLogo size={size} className={className} />;
  if (key.includes('supabase')) return <SupabaseLogo size={size} className={className} />;
  if (key.includes('map')) return <GoogleMapsLogo size={size} className={className} />;
  return <MarketMateLogo size={size} className={className} />;
}

export function NavIcon({ name, size = 18 }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };

  switch (name) {
    case 'dashboard':
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case 'analytics':
      return (
        <svg {...props}>
          <path d="M3 3v18h18" />
          <path d="M7 15l4-4 4 3 5-6" />
        </svg>
      );
    case 'products':
      return (
        <svg {...props}>
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      );
    case 'orders':
      return (
        <svg {...props}>
          <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path d="M9 12h6" />
          <path d="M9 16h4" />
        </svg>
      );
    case 'bundles':
      return (
        <svg {...props}>
          <rect x="3" y="8" width="18" height="13" rx="2" />
          <path d="M12 8v13" />
          <path d="M3 12h18" />
          <path d="M12 8a3 3 0 0 0-3-3c-1.5 0-2.5 1-2.5 2s1.5 1 5.5 1Z" />
          <path d="M12 8a3 3 0 0 1 3-3c1.5 0 2.5 1 2.5 2s-1.5 1-5.5 1Z" />
        </svg>
      );
    case 'storefront':
      return (
        <svg {...props}>
          <path d="M3 9l1.5-5h15L21 9" />
          <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
          <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" />
        </svg>
      );
    case 'marketing':
      return (
        <svg {...props}>
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
          <path d="M19 17v4" />
          <path d="M17 19h4" />
        </svg>
      );
    case 'campaigns':
      return (
        <svg {...props}>
          <path d="m3 11 18-5v12L3 14v-3z" />
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
        </svg>
      );
    case 'festivals':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
          <path d="M8 14h.01" />
          <path d="M12 14h.01" />
          <path d="M16 14h.01" />
        </svg>
      );
    case 'competitors':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'customers':
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'reviews':
      return (
        <svg {...props}>
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      );
    case 'loyalty':
      return (
        <svg {...props}>
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M4 22h16" />
          <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
          <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
        </svg>
      );
    case 'pricing':
      return (
        <svg {...props}>
          <path d="M6 3h12" />
          <path d="M6 8h12" />
          <path d="m6 13 8.5 8" />
          <path d="M6 13h3" />
          <path d="M9 13c6.667 0 6.667-10 0-10" />
        </svg>
      );
    case 'business':
      return (
        <svg {...props}>
          <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
          <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
          <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
          <path d="M10 6h4" />
          <path d="M10 10h4" />
          <path d="M10 14h4" />
          <path d="M10 18h4" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      );
    case 'signout':
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
  }
}
