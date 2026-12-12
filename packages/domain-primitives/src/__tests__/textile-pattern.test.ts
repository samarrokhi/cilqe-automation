import { describe, expect, it } from 'vitest';
import {
  classifyTextileAppearance,
  inferTextilePattern,
  normalizeColorSlug,
  parseContrastColorway,
} from '../textile-pattern.js';

describe('textile-pattern classification', () => {
  it('classifies rigid product categories as RIGID with null subtype', () => {
    expect(classifyTextileAppearance({ category: 'mug', colorName: 'White / Black' })).toEqual({
      textilePattern: 'RIGID',
      patternSubtype: null,
      contrastSpec: null,
    });
  });

  it('classifies heather, sport grey, sports grey, and garment-dyed finishes accurately', () => {
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'Sport Heather Grey' })).toBe(
      'HEATHER',
    );
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'sport-grey' })).toBe('HEATHER');
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'Sports Grey' })).toBe('HEATHER');
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'Garment-Dyed Sage' })).toBe(
      'GARMENT_DYED',
    );
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'Pitch Black' })).toBe('SOLID');
  });

  it('classifies ALLOVER_REPEAT patterns (camo, stripes, plaid, leopard)', () => {
    expect(classifyTextileAppearance({ category: 't-shirt', colorName: 'Woodland Camo' })).toEqual({
      textilePattern: 'PATTERNED',
      patternSubtype: 'ALLOVER_REPEAT',
      contrastSpec: null,
    });
    expect(classifyTextileAppearance({ category: 't-shirt', colorName: 'Breton Stripe' })).toEqual({
      textilePattern: 'PATTERNED',
      patternSubtype: 'ALLOVER_REPEAT',
      contrastSpec: null,
    });
    expect(classifyTextileAppearance({ category: 'hoodie', colorName: 'Snow Leopard' })).toEqual({
      textilePattern: 'PATTERNED',
      patternSubtype: 'ALLOVER_REPEAT',
      contrastSpec: null,
    });
  });

  it('classifies ORGANIC_DYE patterns (tie-dye, crystal wash, shibori, ombre)', () => {
    expect(classifyTextileAppearance({ category: 't-shirt', colorName: 'Spiral Tie-Dye' })).toEqual({
      textilePattern: 'PATTERNED',
      patternSubtype: 'ORGANIC_DYE',
      contrastSpec: null,
    });
    expect(classifyTextileAppearance({ category: 'hoodie', colorName: 'Crystal Wash Black' })).toEqual({
      textilePattern: 'PATTERNED',
      patternSubtype: 'ORGANIC_DYE',
      contrastSpec: null,
    });
    expect(classifyTextileAppearance({ category: 't-shirt', colorName: 'Blue Shibori' })).toEqual({
      textilePattern: 'PATTERNED',
      patternSubtype: 'ORGANIC_DYE',
      contrastSpec: null,
    });
  });

  it('detects CONTRAST_TRIM and parses bodyHex/accentHex/accentZone from multi-color names', () => {
    const raglan = classifyTextileAppearance({
      category: 't-shirt',
      colorName: 'White / Black',
      familyName: 'Unisex 3/4 Sleeve Baseball Raglan',
    });
    expect(raglan.textilePattern).toBe('PATTERNED');
    expect(raglan.patternSubtype).toBe('CONTRAST_TRIM');
    expect(raglan.contrastSpec).toEqual({
      bodyHex: '#F4F6F8',
      accentHex: '#1F2429',
      accentZone: 'sleeves',
    });

    const ringer = parseContrastColorway({
      colorName: 'Cream / Navy',
      familyName: 'Vintage Ringer Tee',
    });
    expect(ringer).toEqual({
      bodyHex: '#F3EDE0',
      accentHex: '#1D2D44',
      accentZone: 'collar_cuffs',
    });
  });

  it('normalizes color slugs deterministically', () => {
    expect(normalizeColorSlug('White / Black')).toBe('white-black');
    expect(normalizeColorSlug(undefined, '  Woodland_Camo  ')).toBe('woodland-camo');
  });
});
