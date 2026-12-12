import type { BlankCategory } from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import { classifyTextileAppearanceClient } from '../../apps/dashboard/src/lib/textile-pattern-client.js';
import { classifyTextileAppearance } from '../../packages/domain-primitives/src/textile-pattern.js';

describe('Dashboard <-> Backend Textile Classifier Parity', () => {
  const cases: ReadonlyArray<{
    readonly label: string;
    readonly category: BlankCategory;
    readonly colorName?: string | null;
    readonly fabricType?: string | null;
    readonly familyName?: string | null;
    readonly familyAttributes?: Readonly<Record<string, string>> | null;
  }> = [
    { label: 'rigid mug', category: 'mug', colorName: 'White / Black' },
    { label: 'rigid poster', category: 'poster', colorName: 'Natural' },
    { label: 'solid black', category: 't-shirt', colorName: 'Black' },
    { label: 'solid pitch black', category: 't-shirt', colorName: 'Pitch Black' },
    { label: 'heather grey', category: 't-shirt', colorName: 'Heather Grey' },
    { label: 'sport heather grey', category: 't-shirt', colorName: 'Sport Heather Grey' },
    { label: 'sport-grey', category: 't-shirt', colorName: 'sport-grey' },
    { label: 'sports grey', category: 't-shirt', colorName: 'Sports Grey' },
    { label: 'ash heather', category: 'hoodie', colorName: 'Ash' },
    { label: 'oatmeal heather', category: 't-shirt', colorName: 'Oatmeal', fabricType: 'Tri-blend' },
    { label: 'garment-dyed sage', category: 't-shirt', colorName: 'Garment-Dyed Sage' },
    { label: 'pigment navy', category: 't-shirt', colorName: 'Pigment Navy' },
    { label: 'vintage wash', category: 'hoodie', colorName: 'Vintage Wash Charcoal' },
    { label: 'woodland camo', category: 't-shirt', colorName: 'Woodland Camo' },
    { label: 'breton stripe', category: 't-shirt', colorName: 'Breton Stripe' },
    { label: 'snow leopard', category: 'hoodie', colorName: 'Snow Leopard' },
    { label: 'tartan plaid', category: 't-shirt', colorName: 'Tartan Plaid' },
    { label: 'spiral tie-dye', category: 't-shirt', colorName: 'Spiral Tie-Dye' },
    { label: 'crystal wash', category: 'hoodie', colorName: 'Crystal Wash Black' },
    { label: 'shibori', category: 't-shirt', colorName: 'Blue Shibori' },
    { label: 'sunset ombre', category: 't-shirt', colorName: 'Sunset Ombre' },
    {
      label: 'baseball raglan white/black',
      category: 't-shirt',
      colorName: 'White / Black',
      familyName: 'Unisex 3/4 Sleeve Baseball Raglan',
    },
    {
      label: 'ringer tee cream/navy',
      category: 't-shirt',
      colorName: 'Cream / Navy',
      familyName: 'Vintage Ringer Tee',
    },
    {
      label: 'contrast hoodie heather grey/navy',
      category: 'hoodie',
      colorName: 'Heather Grey / Navy',
      familyName: 'Contrast Pullover Hoodie',
    },
    {
      label: 'generic two-tone black/red',
      category: 't-shirt',
      colorName: 'Black / Red',
    },
  ];

  for (const c of cases) {
    it(`matches identically for "${c.label}"`, () => {
      const backend = classifyTextileAppearance(c);
      const frontend = classifyTextileAppearanceClient(c);
      expect(frontend).toEqual(backend);
    });
  }
});
