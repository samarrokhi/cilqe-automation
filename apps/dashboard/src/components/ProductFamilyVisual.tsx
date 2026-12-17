'use client';

import type { BlankCategory, ProviderId } from '@cilqe/generated-types';

export interface ProductFamilyVisualProps {
  readonly category: BlankCategory;
  readonly provider: ProviderId;
  readonly catalogUid: string;
  readonly title: string;
  readonly previewImageUrl?: string | null;
  readonly activeColorHex?: string | null;
  readonly activeColorName?: string | null;
  readonly printPlacementLabel?: string | null;
  readonly compact?: boolean;
}

const COLOR_NAME_FALLBACKS: Record<string, string> = {
  black: '#1F2429',
  white: '#F4F6F8',
  navy: '#1D2D44',
  royal: '#224C98',
  red: '#C82829',
  'cardinal red': '#8E2430',
  maroon: '#68222B',
  'forest green': '#264B37',
  'irish green': '#1F8A4C',
  'sports grey': '#9AA0A6',
  ash: '#D5D8DC',
  'dark heather': '#474B4F',
  'carolina blue': '#6CA6CD',
  'light blue': '#9BC4E2',
  'light pink': '#F4C2C2',
  azalea: '#E36B9C',
  heliconia: '#D93879',
  purple: '#5B3A70',
  charcoal: '#3B3F44',
  natural: '#EAE3D2',
  sand: '#D8CCB8',
};

export function resolveSwatchHex(name: string, hex?: string | null): string {
  if (hex && /^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return hex;
  }
  const normalized = name.trim().toLowerCase();
  return COLOR_NAME_FALLBACKS[normalized] ?? '#475569';
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0.3;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function CategorySilhouette({
  category,
  fillHex,
  sizeClassName = 'h-28 w-36',
}: {
  readonly category: BlankCategory;
  readonly fillHex: string;
  readonly sizeClassName?: string;
}) {
  const isLight = getRelativeLuminance(fillHex) > 0.55;
  const strokeColor = isLight ? '#475569' : '#CBD5E1';
  const guideColor = isLight ? 'rgba(15, 23, 42, 0.35)' : 'rgba(248, 250, 252, 0.32)';

  if (category === 'hoodie') {
    return (
      <svg
        viewBox="0 0 160 120"
        className={`${sizeClassName} drop-shadow-md transition-colors duration-200`}
        aria-hidden="true"
      >
        <path
          d="M54 22 C62 12, 98 12, 106 22 L134 40 L124 62 L110 54 L110 104 L50 104 L50 54 L36 62 L26 40 Z"
          fill={fillHex}
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M64 20 C68 34, 92 34, 96 20"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.6"
        />
        <rect
          x="64"
          y="42"
          width="32"
          height="28"
          rx="2"
          fill="none"
          stroke={guideColor}
          strokeWidth="1.3"
          strokeDasharray="3 2"
        />
        <path
          d="M62 80 L98 80 L102 96 L58 96 Z"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.3"
          opacity="0.7"
        />
      </svg>
    );
  }

  if (category === 'mug') {
    return (
      <svg
        viewBox="0 0 160 120"
        className={`${sizeClassName} drop-shadow-md transition-colors duration-200`}
        aria-hidden="true"
      >
        <path
          d="M106 38 C126 38, 126 84, 106 84"
          fill="none"
          stroke={fillHex}
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M106 38 C126 38, 126 84, 106 84"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <rect
          x="44"
          y="26"
          width="62"
          height="72"
          rx="6"
          fill={fillHex}
          stroke={strokeColor}
          strokeWidth="2"
        />
        <ellipse
          cx="75"
          cy="26"
          rx="31"
          ry="6"
          fill={fillHex}
          stroke={strokeColor}
          strokeWidth="1.6"
        />
        <rect
          x="56"
          y="44"
          width="38"
          height="36"
          rx="2"
          fill="none"
          stroke={guideColor}
          strokeWidth="1.3"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  if (category === 'poster') {
    return (
      <svg
        viewBox="0 0 160 120"
        className={`${sizeClassName} drop-shadow-md transition-colors duration-200`}
        aria-hidden="true"
      >
        <rect
          x="44"
          y="14"
          width="72"
          height="92"
          rx="2"
          fill={isLight ? fillHex : '#F8FAFC'}
          stroke={strokeColor}
          strokeWidth="3"
        />
        <rect
          x="54"
          y="24"
          width="52"
          height="72"
          rx="1"
          fill="none"
          stroke="rgba(15, 23, 42, 0.32)"
          strokeWidth="1.4"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  if (category === 'tote') {
    return (
      <svg
        viewBox="0 0 160 120"
        className={`${sizeClassName} drop-shadow-md transition-colors duration-200`}
        aria-hidden="true"
      >
        <path
          d="M62 42 C62 16, 98 16, 98 42"
          fill="none"
          stroke={strokeColor}
          strokeWidth="3"
        />
        <path
          d="M46 42 L114 42 L118 102 L42 102 Z"
          fill={fillHex}
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect
          x="60"
          y="54"
          width="40"
          height="34"
          rx="2"
          fill="none"
          stroke={guideColor}
          strokeWidth="1.3"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  if (category === 't-shirt') {
    return (
      <svg
        viewBox="0 0 160 120"
        className={`${sizeClassName} drop-shadow-md transition-colors duration-200`}
        aria-hidden="true"
      >
        <path
          d="M58 20 C66 28, 94 28, 102 20 L134 36 L124 60 L108 52 L108 104 L52 104 L52 52 L36 60 L26 36 Z"
          fill={fillHex}
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M62 21 C70 31, 90 31, 98 21"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.6"
        />
        <rect
          x="63"
          y="40"
          width="34"
          height="40"
          rx="2"
          fill="none"
          stroke={guideColor}
          strokeWidth="1.3"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  if (category === 'phone-case') {
    return (
      <svg
        viewBox="0 0 160 120"
        className={`${sizeClassName} drop-shadow-md transition-colors duration-200`}
        aria-hidden="true"
      >
        <rect
          x="56"
          y="14"
          width="48"
          height="92"
          rx="10"
          fill={fillHex}
          stroke={strokeColor}
          strokeWidth="2"
        />
        <rect
          x="62"
          y="20"
          width="16"
          height="16"
          rx="4"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
        />
        <rect
          x="64"
          y="42"
          width="32"
          height="52"
          rx="3"
          fill="none"
          stroke={guideColor}
          strokeWidth="1.3"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  // Generic POD blank product card/box silhouette (pillow, uncategorized, etc.)
  return (
    <svg
      viewBox="0 0 160 120"
      className={`${sizeClassName} drop-shadow-md transition-colors duration-200`}
      aria-hidden="true"
    >
      <rect
        x="42"
        y="22"
        width="76"
        height="76"
        rx="10"
        fill={fillHex}
        stroke={strokeColor}
        strokeWidth="2"
      />
      <rect
        x="54"
        y="34"
        width="52"
        height="52"
        rx="4"
        fill="none"
        stroke={guideColor}
        strokeWidth="1.3"
        strokeDasharray="3 2"
      />
    </svg>
  );
}

export function ProductFamilyVisual({
  category,
  provider,
  catalogUid,
  title,
  previewImageUrl,
  activeColorHex,
  activeColorName,
  printPlacementLabel,
  compact = false,
}: ProductFamilyVisualProps) {
  const effectiveHex =
    activeColorHex && /^#[0-9A-Fa-f]{6}$/.test(activeColorHex)
      ? activeColorHex
      : activeColorName
        ? resolveSwatchHex(activeColorName, null)
        : '#334155';

  if (compact) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_center,_rgba(30,41,59,0.75)_0%,_rgba(2,6,23,0.96)_100%)] p-1.5">
        {previewImageUrl ? (
          <img
            src={previewImageUrl}
            alt={title}
            className="h-full w-full object-contain"
          />
        ) : (
          <CategorySilhouette
            category={category}
            fillHex={effectiveHex}
            sizeClassName="h-10 w-10"
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-44 w-full flex-col items-center justify-center overflow-hidden border-b border-slate-800/80 bg-[radial-gradient(circle_at_center,_rgba(30,41,59,0.75)_0%,_rgba(2,6,23,0.96)_100%)] px-3 py-8">
      {previewImageUrl ? (
        <img
          src={previewImageUrl}
          alt={title}
          className="max-h-28 w-full object-contain"
        />
      ) : (
        <CategorySilhouette category={category} fillHex={effectiveHex} />
      )}

      {/* Non-overlapping Top Flex Bar */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
        <span className="max-w-[48%] truncate rounded-md border border-slate-700/80 bg-slate-950/85 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300 backdrop-blur">
          {provider} · {catalogUid}
        </span>

        {printPlacementLabel ? (
          <span
            title={printPlacementLabel}
            className="max-w-[48%] truncate rounded-md border border-emerald-800/70 bg-emerald-950/85 px-2 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur"
          >
            {printPlacementLabel}
          </span>
        ) : null}
      </div>

      {/* Active swatch label */}
      {activeColorName ? (
        <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-start">
          <span className="inline-flex min-w-0 max-w-[75%] items-center gap-1.5 truncate rounded-md border border-slate-700/80 bg-slate-950/85 px-2 py-0.5 text-[11px] text-slate-200 backdrop-blur">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-400/50"
              style={{ backgroundColor: effectiveHex }}
            />
            <span className="truncate">{activeColorName}</span>
          </span>
        </div>
      ) : null}
    </div>
  );
}
