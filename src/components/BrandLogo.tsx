import { useId } from 'react';
import { motion } from 'framer-motion';

interface BrandLogoProps {
  subtitle?: string;
}

/**
 * Bespoke "Aether Prism Aperture" SVG mark crafted exclusively for Lumina Studio.
 * Combines a chamfered Apple squircle glass shell, precision orbital light ring,
 * and faceted kinetic crystal prism core.
 */
export function BrandLogo({ subtitle }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const shellId = `luminaShell-${uid}`;
  const facetAId = `luminaFacetA-${uid}`;
  const facetBId = `luminaFacetB-${uid}`;
  const coreId = `luminaCore-${uid}`;

  return (
    <div className="flex items-center gap-2.5 min-w-0 select-none group">
      <motion.div
        whileHover={{ scale: 1.06, rotate: 2 }}
        whileTap={{ scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        className="relative w-9 h-9 sm:w-10 sm:h-10 shrink-0"
      >
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-9 h-9 sm:w-10 sm:h-10 drop-shadow-[0_4px_12px_rgba(0,113,227,0.3)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={shellId} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0A84FF" />
              <stop offset="48%" stopColor="#4F46E5" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
            <linearGradient id={facetAId} x1="16" y1="12" x2="36" y2="34" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="100%" stopColor="#C7E4FF" stopOpacity="0.82" />
            </linearGradient>
            <linearGradient id={facetBId} x1="14" y1="24" x2="32" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#A5B4FC" stopOpacity="0.7" />
            </linearGradient>
            <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Apple Squircle Backdrop */}
          <rect x="2" y="2" width="44" height="44" rx="13" fill={`url(#${shellId})`} />
          <rect
            x="2.6"
            y="2.6"
            width="42.8"
            height="42.8"
            rx="12.4"
            stroke="white"
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />

          {/* Orbital Aperture Arc */}
          <motion.circle
            cx="24"
            cy="24"
            r="16.5"
            stroke="white"
            strokeOpacity="0.32"
            strokeWidth="1.4"
            strokeDasharray="24 10 6 10"
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 24, ease: 'linear' }}
            style={{ originX: '24px', originY: '24px' }}
          />

          {/* Faceted Crystal Play Prism */}
          <path
            d="M19 14.8C19 13.7 20.2 13.05 21.15 13.62L35.1 21.82C36.02 22.36 36.02 23.68 35.1 24.22L21.15 32.42C20.2 32.99 19 32.34 19 31.24V14.8Z"
            fill={`url(#${facetAId})`}
          />
          <path
            d="M19 23.2L35.1 24.22C34.5 24.75 21.15 32.42 21.15 32.42C20.2 32.99 19 32.34 19 31.24V23.2Z"
            fill={`url(#${facetBId})`}
          />

          {/* Subtle Specular Spark */}
          <circle cx="24" cy="23" r="4" fill={`url(#${coreId})`} />
          <circle cx="34" cy="13" r="1.7" fill="white" fillOpacity="0.9" />
        </svg>
      </motion.div>

      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[13.5px] sm:text-[15px] font-bold tracking-tight leading-none whitespace-nowrap bg-gradient-to-r from-[var(--text-primary)] to-[var(--text-secondary)] bg-clip-text">
            Lumina Studio
          </span>
        </div>
        <div className="hidden xl:block text-[11px] text-[var(--text-secondary)] truncate max-w-[155px] mt-0.5">
          {subtitle || 'Biên Tập Video Đa Quốc Gia'}
        </div>
      </div>
    </div>
  );
}
