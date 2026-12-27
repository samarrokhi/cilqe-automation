'use client';

import type { MockupKind, MockupScenePreset } from '@cilqe/generated-types';
import { useEffect, useRef, useState } from 'react';
import { ImageComparison } from '@/components/ui/image-comparison';

export interface LightboxMockupItem {
  readonly id: string;
  readonly imageUrl: string;
  readonly title: string;
  readonly subtitle?: string | null;
  readonly kind: MockupKind;
  readonly scenePreset: MockupScenePreset | null;
  readonly colorHex: string;
  readonly colorName: string;
  readonly view: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly mimeType: string;
  readonly createdAt: string;
  readonly isPrimary: boolean;
  readonly downloadFilename: string;
}

export interface MockupLightboxProps {
  readonly items: readonly LightboxMockupItem[];
  readonly activeIndex: number | null;
  readonly canOperate: boolean;
  readonly deletingId?: string | null;
  readonly savingPrimary?: boolean;
  readonly onClose: () => void;
  readonly onNavigate: (index: number) => void;
  readonly onSetPrimary?: (id: string) => void;
  readonly onDelete?: (id: string) => Promise<void> | void;
}

type BackdropMode = 'dark-neutral' | 'light-neutral' | 'white' | 'checkerboard';
type ZoomMode = 'fit' | number;

const ZOOM_STEPS = [1, 1.5, 2, 3] as const;

const BACKDROP_STYLES: Record<BackdropMode, { label: string; className: string; style?: React.CSSProperties }> = {
  'dark-neutral': {
    label: 'Dark Neutral',
    className: 'cilqe-mockup-canvas',
    style: { backgroundColor: '#374151' },
  },
  'light-neutral': {
    label: 'Light Neutral',
    className: 'cilqe-mockup-canvas',
    style: { backgroundColor: '#e5e7eb' },
  },
  white: {
    label: 'White',
    className: 'bg-white',
  },
  checkerboard: {
    label: 'Checkerboard',
    className: '',
    style: {
      backgroundColor: '#e2e8f0',
      backgroundImage:
        'repeating-conic-gradient(#cbd5e1 0% 25%, #f8fafc 0% 50%)',
      backgroundSize: '20px 20px',
    },
  },
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSceneLabel(preset: MockupScenePreset | null): string {
  if (!preset) return 'AI Lifestyle';
  return preset
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Full-size mockup inspection lightbox with zoom, pan, backdrop switching,
 * filmstrip navigation, and primary/download/delete actions.
 */
export function MockupLightbox({
  items,
  activeIndex,
  canOperate,
  deletingId = null,
  savingPrimary = false,
  onClose,
  onNavigate,
  onSetPrimary,
  onDelete,
}: MockupLightboxProps) {
  const isOpen = activeIndex !== null && items.length > 0;
  const safeIndex =
    isOpen && activeIndex !== null
      ? Math.max(0, Math.min(activeIndex, items.length - 1))
      : 0;
  const currentItem = isOpen ? items[safeIndex] ?? null : null;

  const [zoom, setZoom] = useState<ZoomMode>('fit');
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [backdrop, setBackdrop] = useState<BackdropMode>('dark-neutral');
  const [showInspector, setShowInspector] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [sliderCompare, setSliderCompare] = useState(false);
  const [pinnedCompareIndex, setPinnedCompareIndex] = useState<number | null>(null);

  const dragOriginRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Reset pan & inline delete confirmation when switching active image
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setConfirmDeleteId(null);
  }, [safeIndex, currentItem?.id]);

  // Reset zoom & compare mode when closing or opening lightbox
  useEffect(() => {
    if (isOpen) {
      setZoom('fit');
      setPan({ x: 0, y: 0 });
      setConfirmDeleteId(null);
      setCompareMode(false);
      setPinnedCompareIndex(null);
    } else {
      setCompareMode(false);
      setPinnedCompareIndex(null);
    }
  }, [isOpen]);

  // Turn off compare mode if fewer than 2 items remain
  useEffect(() => {
    if (items.length < 2 && compareMode) {
      setCompareMode(false);
      setPinnedCompareIndex(null);
    }
  }, [items.length, compareMode]);

  // Lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Keyboard navigation & shortcuts
  useEffect(() => {
    if (!isOpen || !currentItem) return;
    const activeItemId = currentItem.id;

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && items.length > 1) {
        e.preventDefault();
        onNavigate((safeIndex - 1 + items.length) % items.length);
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        e.preventDefault();
        onNavigate((safeIndex + 1) % items.length);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((prev) => {
          if (prev === 'fit') return 1;
          const next = ZOOM_STEPS.find((s) => s > prev);
          return next ?? 3;
        });
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((prev) => {
          if (prev === 'fit') return 'fit';
          const reversed = [...ZOOM_STEPS].reverse();
          const next = reversed.find((s) => s < prev);
          if (!next) {
            setPan({ x: 0, y: 0 });
            return 'fit';
          }
          return next;
        });
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom('fit');
        setPan({ x: 0, y: 0 });
      } else if ((e.key === 'p' || e.key === 'P') && canOperate && onSetPrimary) {
        e.preventDefault();
        onSetPrimary(activeItemId);
      } else if ((e.key === 'c' || e.key === 'C') && items.length > 1) {
        e.preventDefault();
        setCompareMode((prev) => {
          if (prev) return false;
          const primaryIdx = items.findIndex((it) => it.isPrimary);
          const defaultPin =
            primaryIdx !== -1 && primaryIdx !== safeIndex
              ? primaryIdx
              : safeIndex === 0
                ? 1
                : 0;
          setPinnedCompareIndex(defaultPin);
          return true;
        });
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentItem, safeIndex, items, canOperate, onClose, onNavigate, onSetPrimary]);

  if (!isOpen || !currentItem) return null;

  const backdropCfg = BACKDROP_STYLES[backdrop];
  const isZoomed = zoom !== 'fit';
  const effectiveCompare = compareMode && items.length > 1;
  const safePinnedIndex =
    pinnedCompareIndex !== null && pinnedCompareIndex >= 0 && pinnedCompareIndex < items.length
      ? pinnedCompareIndex
      : 0;
  const pinnedItem = effectiveCompare ? items[safePinnedIndex] ?? null : null;

  function handleToggleCompare() {
    if (items.length < 2) return;
    if (compareMode) {
      setCompareMode(false);
      return;
    }
    const primaryIdx = items.findIndex((it) => it.isPrimary);
    const defaultPin =
      primaryIdx !== -1 && primaryIdx !== safeIndex
        ? primaryIdx
        : safeIndex === 0
          ? 1
          : 0;
    setPinnedCompareIndex(defaultPin);
    setCompareMode(true);
  }

  function handleZoomIn() {
    setZoom((prev) => {
      if (prev === 'fit') return 1;
      const next = ZOOM_STEPS.find((s) => s > prev);
      return next ?? 3;
    });
  }

  function handleZoomOut() {
    setZoom((prev) => {
      if (prev === 'fit') return 'fit';
      const reversed = [...ZOOM_STEPS].reverse();
      const next = reversed.find((s) => s < prev);
      if (!next) {
        setPan({ x: 0, y: 0 });
        return 'fit';
      }
      return next;
    });
  }

  function handleSelectZoom(next: ZoomMode) {
    setZoom(next);
    if (next === 'fit') {
      setPan({ x: 0, y: 0 });
    }
  }

  function handleStageWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (e.deltaY === 0) return;
    e.preventDefault();
    if (e.deltaY < 0) {
      handleZoomIn();
    } else {
      handleZoomOut();
    }
  }

  function handleMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (!isZoomed || e.button !== 0) return;
    e.preventDefault();
    setDragging(true);
    dragOriginRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!dragging || !dragOriginRef.current) return;
    setPan({
      x: dragOriginRef.current.panX + (e.clientX - dragOriginRef.current.clientX),
      y: dragOriginRef.current.panY + (e.clientY - dragOriginRef.current.clientY),
    });
  }

  function handleMouseUp() {
    setDragging(false);
    dragOriginRef.current = null;
  }

  const isDeletingCurrent = deletingId === currentItem.id;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-size mockup viewer"
      data-testid="mockup-lightbox"
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-md"
    >
      {/* Top Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-300">
            {safeIndex + 1} / {items.length}
          </span>
          <span
            className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-500"
            style={{ backgroundColor: currentItem.colorHex }}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-white">
                {currentItem.title}
              </h2>
              {currentItem.isPrimary ? (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Primary ★
                </span>
              ) : null}
            </div>
            {currentItem.subtitle ? (
              <p className="truncate text-[11px] text-slate-400">{currentItem.subtitle}</p>
            ) : null}
          </div>
        </div>

        {/* Zoom + Backdrop Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom === 'fit'}
              aria-label="Zoom out"
              className="rounded px-2 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => handleSelectZoom('fit')}
              className={`rounded px-2 py-1 text-[11px] font-medium ${
                zoom === 'fit'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Fit
            </button>
            {([1, 1.5, 2] as const).map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => handleSelectZoom(pct)}
                className={`rounded px-2 py-1 text-[11px] font-medium ${
                  zoom === pct
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {Math.round(pct * 100)}%
              </button>
            ))}
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom === 3}
              aria-label="Zoom in"
              className="rounded px-2 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              +
            </button>
          </div>

          <div
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px]"
            role="group"
            aria-label="Preview backdrop"
          >
            {(Object.keys(BACKDROP_STYLES) as BackdropMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setBackdrop(mode)}
                className={`rounded px-2 py-1 font-medium transition ${
                  backdrop === mode
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {BACKDROP_STYLES[mode].label}
              </button>
            ))}
          </div>

          {items.length > 1 ? (
            <button
              type="button"
              data-testid="mockup-lightbox-compare-btn"
              onClick={handleToggleCompare}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                effectiveCompare
                  ? 'border-indigo-400 bg-indigo-950/60 text-indigo-200'
                  : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
              }`}
            >
              {effectiveCompare ? 'Exit Compare' : 'Compare (C)'}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setShowInspector((prev) => !prev)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              showInspector
                ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-200'
                : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
            }`}
          >
            {showInspector ? 'Hide Info' : 'Info'}
          </button>

          <a
            href={currentItem.imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
          >
            Open Raw ↗
          </a>

          <a
            href={currentItem.imageUrl}
            download={currentItem.downloadFilename}
            className="rounded-lg border border-sky-700/70 bg-sky-950/50 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:border-sky-500"
          >
            Download
          </a>

          <button
            type="button"
            data-testid="mockup-lightbox-close"
            onClick={onClose}
            aria-label="Close full-size mockup viewer"
            className="min-h-7 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            ✕ Close
          </button>
        </div>
      </header>

      {/* Main Content Area: Stage + Optional Inspector */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Stage */}
        <div
          ref={stageRef}
          onWheel={handleStageWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onDoubleClick={() => handleSelectZoom(zoom === 'fit' ? 1 : 'fit')}
          className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 select-none ${backdropCfg.className} ${
            isZoomed ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
          }`}
          style={backdropCfg.style}
        >
          {effectiveCompare && pinnedItem ? (
            <div className="flex h-full w-full flex-col gap-2">
              <div className="flex justify-center">
                <button
                  type="button"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => setSliderCompare((v) => !v)}
                  className="min-h-7 rounded-md border border-slate-600 bg-slate-900/90 px-3 py-1 text-[11px] font-semibold text-slate-100 hover:bg-slate-800"
                >
                  {sliderCompare ? 'Side-by-Side View' : 'Slider Compare'}
                </button>
              </div>
              {sliderCompare ? (
                <div className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center">
                  <ImageComparison
                    beforeSrc={pinnedItem.imageUrl}
                    afterSrc={currentItem.imageUrl}
                    beforeLabel={pinnedItem.title}
                    afterLabel={currentItem.title}
                    canvasBackdrop={backdrop === 'light-neutral' ? 'light' : 'dark'}
                    className="w-full"
                  />
                </div>
              ) : (
            <div className="grid min-h-0 w-full flex-1 grid-cols-1 gap-3 md:grid-cols-2">
              {/* Left Pinned Reference Panel */}
              <div className="relative flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-700/70 bg-slate-950/20">
                <div className="z-10 flex items-center justify-between gap-2 border-b border-slate-700/60 bg-slate-950/85 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-semibold text-indigo-300">Pinned:</span>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-500"
                      style={{ backgroundColor: pinnedItem.colorHex }}
                    />
                    <select
                      aria-label="Pinned comparison mockup"
                      value={safePinnedIndex}
                      onMouseDown={(e) => e.stopPropagation()}
                      onChange={(e) => setPinnedCompareIndex(Number(e.target.value))}
                      className="min-w-0 truncate rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-white"
                    >
                      {items.map((it, idx) => (
                        <option key={it.id} value={idx}>
                          {it.isPrimary ? `★ ${it.title}` : it.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => setCompareMode(false)}
                    className="shrink-0 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                  >
                    Unpin
                  </button>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3">
                  <img
                    src={pinnedItem.imageUrl}
                    alt={`${pinnedItem.title} (${pinnedItem.view})`}
                    draggable={false}
                    className={
                      isZoomed
                        ? 'max-w-none rounded shadow-2xl transition-transform duration-75'
                        : 'max-h-full max-w-full rounded object-contain shadow-xl'
                    }
                    style={
                      isZoomed
                        ? {
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                            transformOrigin: 'center center',
                          }
                        : undefined
                    }
                  />
                </div>
              </div>

              {/* Right Active Inspection Panel */}
              <div className="relative flex min-h-0 flex-col overflow-hidden rounded-lg border border-emerald-500/50 bg-slate-950/20">
                <div className="z-10 flex items-center justify-between gap-2 border-b border-slate-700/60 bg-slate-950/85 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-semibold text-emerald-300">Inspecting:</span>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-500"
                      style={{ backgroundColor: currentItem.colorHex }}
                    />
                    <span className="truncate font-medium text-white">{currentItem.title}</span>
                  </div>
                  {currentItem.isPrimary ? (
                    <span className="shrink-0 rounded bg-emerald-600/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      Primary ★
                    </span>
                  ) : null}
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3">
                  <img
                    data-testid="mockup-lightbox-img"
                    src={currentItem.imageUrl}
                    alt={`${currentItem.title} (${currentItem.view})`}
                    draggable={false}
                    className={
                      isZoomed
                        ? 'max-w-none rounded shadow-2xl transition-transform duration-75'
                        : 'max-h-full max-w-full rounded object-contain shadow-xl'
                    }
                    style={
                      isZoomed
                        ? {
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                            transformOrigin: 'center center',
                          }
                        : undefined
                    }
                  />
                </div>
              </div>
            </div>
              )}
            </div>
          ) : (
            <img
              data-testid="mockup-lightbox-img"
              src={currentItem.imageUrl}
              alt={`${currentItem.title} (${currentItem.view})`}
              draggable={false}
              className={
                isZoomed
                  ? 'max-w-none rounded shadow-2xl transition-transform duration-75'
                  : 'max-h-full max-w-full rounded object-contain shadow-xl'
              }
              style={
                isZoomed
                  ? {
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                      transformOrigin: 'center center',
                    }
                  : undefined
              }
            />
          )}

          {/* Floating Prev / Next Arrows */}
          {items.length > 1 ? (
            <>
              <button
                type="button"
                aria-label="Previous mockup"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate((safeIndex - 1 + items.length) % items.length);
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-base font-bold text-white shadow-lg backdrop-blur hover:border-emerald-400 hover:bg-slate-900"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next mockup"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate((safeIndex + 1) % items.length);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-base font-bold text-white shadow-lg backdrop-blur hover:border-emerald-400 hover:bg-slate-900"
              >
                ›
              </button>
            </>
          ) : null}

          <div className="pointer-events-none absolute bottom-3 left-4 rounded-full bg-slate-950/75 px-3 py-1 text-[11px] text-slate-300 backdrop-blur">
            {isZoomed
              ? `${Math.round((zoom as number) * 100)}% · Drag to pan · Double-click to fit`
              : 'Double-click or scroll to zoom 1:1 · ←/→ to browse · Esc to close'}
          </div>
        </div>

        {/* Collapsible Right Inspector Rail */}
        {showInspector ? (
          <aside className="flex w-72 shrink-0 flex-col justify-between border-l border-slate-800 bg-slate-900/95 p-4 text-xs">
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Mockup Specs
                </p>
                <div className="mt-2.5 space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Type</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        currentItem.kind === 'AI_LIFESTYLE'
                          ? 'bg-indigo-500/20 text-indigo-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {currentItem.kind === 'AI_LIFESTYLE'
                        ? formatSceneLabel(currentItem.scenePreset)
                        : 'Studio Composite'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Colorway</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-white">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-slate-500"
                        style={{ backgroundColor: currentItem.colorHex }}
                      />
                      {currentItem.colorName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Hex</span>
                    <code className="text-[11px] text-slate-200">{currentItem.colorHex}</code>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Placement / View</span>
                    <span className="capitalize text-slate-200">{currentItem.view}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Resolution</span>
                    <span className="font-mono text-[11px] text-slate-200">
                      {currentItem.widthPx} &times; {currentItem.heightPx} px
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Format</span>
                    <span className="uppercase text-slate-200">
                      {currentItem.mimeType.replace('image/', '')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Rendered</span>
                    <span className="text-slate-300">{formatTimestamp(currentItem.createdAt)}</span>
                  </div>
                </div>
              </div>

              {canOperate ? (
                <div className="space-y-2">
                  {onSetPrimary ? (
                    <button
                      type="button"
                      data-testid="lightbox-set-primary-btn"
                      disabled={savingPrimary || currentItem.isPrimary}
                      onClick={() => onSetPrimary(currentItem.id)}
                      className={`w-full rounded-lg px-3 py-2 text-xs font-semibold transition ${
                        currentItem.isPrimary
                          ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50'
                      }`}
                    >
                      {currentItem.isPrimary
                        ? '✓ Current Primary Mockup'
                        : savingPrimary
                          ? 'Setting Primary...'
                          : 'Set as Primary Mockup (P)'}
                    </button>
                  ) : null}

                  <a
                    href={currentItem.imageUrl}
                    download={currentItem.downloadFilename}
                    className="block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-center text-xs font-medium text-slate-200 hover:border-sky-500/60"
                  >
                    Download Full Resolution
                  </a>

                  {onDelete ? (
                    confirmDeleteId === currentItem.id ? (
                      <div className="rounded-lg border border-rose-700/70 bg-rose-950/40 p-2.5">
                        <p className="text-[11px] text-rose-200">
                          Delete this generated mockup permanently?
                        </p>
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            disabled={isDeletingCurrent}
                            onClick={() => void onDelete(currentItem.id)}
                            className="flex-1 rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                          >
                            {isDeletingCurrent ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeletingCurrent}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(currentItem.id)}
                        className="w-full rounded-lg border border-rose-800/70 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-950/40"
                      >
                        Delete Mockup
                      </button>
                    )
                  ) : null}
                </div>
              ) : null}
            </div>

            <p className="text-[11px] text-slate-500">
              Tip: Use <kbd className="rounded border border-slate-700 px-1">←</kbd>{' '}
              <kbd className="rounded border border-slate-700 px-1">→</kbd> to step through
              colorways and check print alignment at 100%.
            </p>
          </aside>
        ) : null}
      </div>

      {/* Bottom Filmstrip */}
      {items.length > 1 ? (
        <footer className="flex items-center gap-2 overflow-x-auto border-t border-slate-800 bg-slate-900/95 px-4 py-2.5">
          {items.map((item, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(idx)}
                title={item.title}
                className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-slate-100 transition ${
                  active
                    ? 'border-emerald-400 ring-2 ring-emerald-400/40'
                    : 'border-slate-700 opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-full w-full object-contain"
                />
                {item.isPrimary ? (
                  <span className="absolute right-0.5 top-0.5 rounded bg-emerald-600 px-1 text-[9px] font-bold text-white">
                    ★
                  </span>
                ) : null}
              </button>
            );
          })}
        </footer>
      ) : null}
    </div>
  );
}
