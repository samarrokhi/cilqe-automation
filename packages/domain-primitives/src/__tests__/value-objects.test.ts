import { describe, expect, it } from 'vitest';
import {
  buildProviderIdempotencyKey,
  canonicalJsonStringify,
  computeCanonicalSha256,
} from '../idempotency.js';
import {
  GelatoProductUid,
  Money,
  PrintCoordinates,
  PrintDpi,
} from '../value-objects.js';

describe('domain-primitives value objects & idempotency helpers', () => {
  it('enforces >= 300 DPI for PrintDpi', () => {
    expect(PrintDpi.create(299).ok).toBe(false);
    expect(PrintDpi.create(300.5).ok).toBe(false);
    const valid = PrintDpi.create(300);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.value).toBe(300);
    }
  });

  it('computes required print dimensions, requires placeholderName, and validates safe margins', () => {
    const missingPlaceholder = PrintCoordinates.create({
      placeholderName: '   ',
      name: 'wraparound',
      widthInches: 8.5,
      heightInches: 3.5,
      minDpi: 300,
      xOffsetPx: 0,
      yOffsetPx: 0,
      bleedMarginPx: 36,
      safeMarginPx: 75,
    });
    expect(missingPlaceholder.ok).toBe(false);

    const area = PrintCoordinates.create({
      placeholderName: 'ImageFront',
      name: 'wraparound',
      widthInches: 8.5,
      heightInches: 3.5,
      minDpi: 300,
      xOffsetPx: 0,
      yOffsetPx: 0,
      bleedMarginPx: 36,
      safeMarginPx: 75,
    });
    expect(area.ok).toBe(true);
    if (area.ok) {
      expect(area.value.requiredWidthPx).toBe(2550);
      expect(area.value.requiredHeightPx).toBe(1050);
      expect(area.value.value.placeholderName).toBe('ImageFront');
    }

    const unsafe = PrintCoordinates.create({
      placeholderName: 'ImageFront',
      name: 'tiny',
      widthInches: 1,
      heightInches: 1,
      minDpi: 300,
      xOffsetPx: 0,
      yOffsetPx: 0,
      bleedMarginPx: 0,
      safeMarginPx: 200,
    });
    expect(unsafe.ok).toBe(false);
  });

  it('validates GelatoProductUid and Money', () => {
    expect(GelatoProductUid.create('  ').ok).toBe(false);
    expect(GelatoProductUid.create('mug_11oz_white').ok).toBe(true);
    expect(Money.create(-1, 'USD').ok).toBe(false);
    expect(Money.create(850, 'usd').ok).toBe(true);
  });

  it('builds provider-namespaced idempotency keys and key-order-invariant SHA-256 hashes', () => {
    expect(
      buildProviderIdempotencyKey({
        provider: 'Gelato',
        operation: 'template',
        entityId: 'tpl-123',
        version: 2,
      }),
    ).toBe('cilqe:gelato:template:tpl-123:v2');

    expect(
      buildProviderIdempotencyKey({
        provider: 'gelato',
        operation: 'price',
        entityId: 'mug_11oz:US:USD',
      }),
    ).toBe('cilqe:gelato:price:mug_11oz:US:USD');

    const a = { b: 2, a: 1, nested: { y: true, x: 'ok', ignored: undefined } };
    const b = { a: 1, nested: { x: 'ok', y: true }, b: 2 };
    expect(canonicalJsonStringify(a)).toBe(canonicalJsonStringify(b));
    expect(computeCanonicalSha256(a)).toBe(computeCanonicalSha256(b));
  });
});
