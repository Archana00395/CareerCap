'use client';

export const COUNTRY_CODES = [
  {
    code: '+91',
    iso: 'in',
    label: 'India',
  },
];

export default function CountryCodeSelect({ className = '' }) {
  return (
    <div
      className={`flex items-center justify-center shrink-0 rounded-lg border border-parchment/20 bg-ink/80 px-4 py-3 ${className}`}
    >
      <span className="text-xs text-brass-bright font-mono font-bold">
        +91
      </span>
    </div>
  );
}