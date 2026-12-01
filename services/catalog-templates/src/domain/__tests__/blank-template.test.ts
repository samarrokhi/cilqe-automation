import { describe, expect, it } from 'vitest';
import { BlankTemplate } from '../entities/blank-template.js';

describe('BlankTemplate Aggregate (pure domain)', () => {
  const validPrintArea = {
    name: 'wraparound',
    widthInches: 8.5,
    heightInches: 3.5,
    minDpi: 300,
    xOffsetPx: 0,
    yOffsetPx: 0,
    bleedMarginPx: 36,
    safeMarginPx: 75,
  };

  it('creates a valid BlankTemplate and emits BlankTemplateCreated event', () => {
    const result = BlankTemplate.create({
      name: 'Classic 11oz Mug',
      category: 'mug',
      gelatoProductUid: 'mug_11oz_white',
      printAreas: [validPrintArea],
      baseCostCents: 495,
      currency: 'USD',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.assertPrintReady().ok).toBe(true);
    const events = result.value.pullDomainEvents();
    expect(events).toHaveLength(1);
    expect(events[0]?.eventName).toBe('BlankTemplateCreated');
    expect(result.value.pullDomainEvents()).toHaveLength(0);
  });

  it('rejects templates with DPI < 300 or empty print areas', () => {
    const lowDpi = BlankTemplate.create({
      name: 'Low DPI Poster',
      category: 'poster',
      gelatoProductUid: 'poster_12x18',
      printAreas: [{ ...validPrintArea, minDpi: 150 }],
      baseCostCents: 700,
      currency: 'USD',
    });
    expect(lowDpi.ok).toBe(false);

    const noAreas = BlankTemplate.create({
      name: 'Empty Shirt',
      category: 't-shirt',
      gelatoProductUid: 'tee_unisex_black',
      printAreas: [],
      baseCostCents: 900,
      currency: 'USD',
    });
    expect(noAreas.ok).toBe(false);
  });
});
