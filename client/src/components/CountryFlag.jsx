const COUNTRY_NAMES = {
  IND: 'India',
  AUS: 'Australia',
  NZ: 'New Zealand',
  ENG: 'England',
  SA: 'South Africa',
  SL: 'Sri Lanka',
  PAK: 'Pakistan',
};

export default function CountryFlag({ code, size = 'md', className = '' }) {
  const upper = String(code || '').toUpperCase();
  const label = COUNTRY_NAMES[upper] || upper;
  const dims =
    size === 'lg'
      ? 'h-7 w-10'
      : size === 'sm'
        ? 'h-4 w-6'
        : 'h-5 w-7';

  return (
    <span
      role="img"
      aria-label={`${label} flag`}
      title={label}
      className={`inline-flex shrink-0 overflow-hidden rounded-[4px] ring-1 ring-white/15 ${dims} ${className}`}
    >
      {upper === 'IND' && (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="6.67" y="0" fill="#FF9933" />
          <rect width="30" height="6.67" y="6.67" fill="#FFFFFF" />
          <rect width="30" height="6.67" y="13.33" fill="#138808" />
          <circle cx="15" cy="10" r="2.2" fill="none" stroke="#000080" strokeWidth="0.7" />
          <circle cx="15" cy="10" r="0.45" fill="#000080" />
        </svg>
      )}
      {upper === 'AUS' && (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#012169" />
          <path d="M0 0L14 10M14 0L0 10" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M0 0L14 10M14 0L0 10" stroke="#C8102E" strokeWidth="0.9" />
          <path d="M7 0V10M0 5H14" stroke="#FFFFFF" strokeWidth="2.8" />
          <path d="M7 0V10M0 5H14" stroke="#C8102E" strokeWidth="1.5" />
          <circle cx="7.5" cy="14.5" r="1.4" fill="#FFFFFF" />
          <circle cx="22.5" cy="5" r="1" fill="#FFFFFF" />
          <circle cx="25.5" cy="9.5" r="0.9" fill="#FFFFFF" />
          <circle cx="20" cy="10.2" r="0.9" fill="#FFFFFF" />
          <circle cx="22.8" cy="15.2" r="1" fill="#FFFFFF" />
          <circle cx="24.2" cy="12" r="0.55" fill="#FFFFFF" />
        </svg>
      )}
      {upper === 'NZ' && (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#00247D" />
          <path d="M0 0L14 10M14 0L0 10" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M0 0L14 10M14 0L0 10" stroke="#CC142B" strokeWidth="0.9" />
          <path d="M7 0V10M0 5H14" stroke="#FFFFFF" strokeWidth="2.8" />
          <path d="M7 0V10M0 5H14" stroke="#CC142B" strokeWidth="1.5" />
          <circle cx="23" cy="5" r="1.15" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.45" />
          <circle cx="26" cy="9.5" r="1" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.45" />
          <circle cx="20" cy="10.2" r="1" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.45" />
          <circle cx="23" cy="15.2" r="1.2" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.45" />
        </svg>
      )}
      {upper === 'ENG' && (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#FFFFFF" />
          <rect x="13" width="4" height="20" fill="#CE1124" />
          <rect y="8" width="30" height="4" fill="#CE1124" />
        </svg>
      )}
      {upper === 'SA' && (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="10" y="0" fill="#E03C31" />
          <rect width="30" height="10" y="10" fill="#001489" />
          <path d="M0 0L13 10L0 20V0Z" fill="#000000" />
          <path d="M0 0L14 10H30M0 20L14 10" fill="none" stroke="#FFFFFF" strokeWidth="5.4" />
          <path d="M0 0L14 10H30M0 20L14 10" fill="none" stroke="#007749" strokeWidth="3.5" />
          <path d="M0 3L9.5 10L0 17" fill="none" stroke="#FFB81C" strokeWidth="1.4" />
        </svg>
      )}
      {upper === 'SL' && (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#FFBE29" />
          <rect x="1.5" y="1.5" width="4.5" height="17" fill="#00534E" />
          <rect x="6" y="1.5" width="4.5" height="17" fill="#EB7400" />
          <rect x="12" y="1.5" width="16.5" height="17" fill="#8D153A" />
          <circle cx="20.2" cy="10" r="3.4" fill="#FFBE29" />
        </svg>
      )}
      {upper === 'PAK' && (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#01411C" />
          <rect width="7.5" height="20" fill="#FFFFFF" />
          <circle cx="19" cy="10" r="4.8" fill="#FFFFFF" />
          <circle cx="20.4" cy="9.2" r="4.1" fill="#01411C" />
          <circle cx="22.8" cy="7.5" r="1.2" fill="#FFFFFF" />
        </svg>
      )}
      {!COUNTRY_NAMES[upper] && (
        <span className="flex h-full w-full items-center justify-center bg-slate-700 font-mono text-[9px] font-bold text-slate-200">
          {upper.slice(0, 3)}
        </span>
      )}
    </span>
  );
}
