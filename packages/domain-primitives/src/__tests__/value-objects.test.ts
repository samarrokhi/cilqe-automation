import { describe, expect, it } from 'vitest';
import {
  GelatoProductUid,
  Money,
  PrintCoordinates,
  PrintDpi,
} from '../value-objects.js';

describe('domain-primitives value objects', () => {
  it('enforces >= 300 DPI for PrintDpi', () => {
    expect(PrintDpi.create(299).ok).toBe(false);
    expect(PrintDpi.create(300.5).ok).toBe(false);
    const valid = PrintDpi.create(300);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.value).toBe(300);
    }
  });

  it('computes required print dimensions and validates safe margins', () => {
    const area = PrintCoordinates.create({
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
    }

    const unsafe = PrintCoordinates.create({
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
});
