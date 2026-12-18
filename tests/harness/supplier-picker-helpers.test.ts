import type {
  CatalogPrintConfigOptionDto,
  CatalogSearchFamilyPreviewDto,
} from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import {
  buildPaginationPages,
  classifySupplierIdInput,
  groupPhysicalBlankFamilies,
  isEmbroideryPrintCode,
  partitionPrintConfigs,
} from '../../apps/dashboard/src/lib/supplier-picker-helpers.js';

function makeFamily(
  overrides: Partial<CatalogSearchFamilyPreviewDto>,
): CatalogSearchFamilyPreviewDto {
  return {
    familyKey: 'fam-1',
    familyTitle: 'Gildan 5000B · Classic Kids Crewneck T-Shirt',
    catalogUid: 't-shirts',
    inferredCategory: 't-shirt',
    brand: 'Gildan 5000B',
    printPlacementLabel: 'Front Print',
    fabricSummary: '180 g/m² · Cotton',
    supplierUrl: 'https://www.gelato.com/c/t-shirts',
    previewImageUrl: null,
    familyAttributes: {
      ApparelManufacturer: 'gildan',
      ApparelManufacturerSKU: '5000b',
      GarmentCategory: 't-shirt',
      GarmentSubcategory: 'crewneck',
      GarmentCut: 'kids',
      GarmentQuality: 'classic',
      GarmentPrint: '4-0',
    },
    variantCount: 13,
    isExactSummary: false,
    colorOptions: [{ name: 'Black', hex: '#1F2429' }],
    sizeOptions: ['XS', 'S', 'M', 'L'],
    colorSwatches: ['#1F2429'],
    sampleProductUids: ['sku-1'],
    basePrice: null,
    ...overrides,
  };
}

describe('Step 1 Supplier Picker Helpers', () => {
  it('classifies pasted Gelato productUid, Template UUID, URL, Manufacturer SKU, and text', () => {
    expect(
      classifySupplierIdInput(
        'apparel_product_gca_t-shirt_gsc_longsleeve-crew_gcu_unisex_gqa_organic_gsi_xxs_gco_black_gpr_4-0_stanley-stella_sttu200',
      ),
    ).toBe('GELATO_PRODUCT_UID');
    expect(classifySupplierIdInput('c8f2b1a0-4e3d-4a9b-8c2e-1a2b3c4d5e6f')).toBe(
      'GELATO_TEMPLATE_UUID',
    );
    expect(classifySupplierIdInput('https://www.gelato.com/c/t-shirts')).toBe('GELATO_URL');
    expect(classifySupplierIdInput('STTU200')).toBe('MANUFACTURER_SKU');
    expect(classifySupplierIdInput('5000B')).toBe('MANUFACTURER_SKU');
    expect(classifySupplierIdInput('Classic Kids Crewneck')).toBe('TEXT');
  });

  it('detects embroidery vs DTG print codes cleanly', () => {
    expect(isEmbroideryPrintCode('chstc_emb', 'Center Chest Embroidery')).toBe(true);
    expect(isEmbroideryPrintCode('chstl_emb', 'Left Chest Embroidery')).toBe(true);
    expect(isEmbroideryPrintCode('4-0', 'Front Print')).toBe(false);
    expect(isEmbroideryPrintCode('4-4', 'Front & Back')).toBe(false);
  });

  it('deduplicates sibling print configurations on the same physical blank and orders DTG before embroidery', () => {
    const embFam = makeFamily({
      familyKey: 'fam-emb',
      printPlacementLabel: 'Center Chest Embroidery',
      colorSwatches: ['#FFFFFF'],
      sizeOptions: ['XL'],
      familyAttributes: {
        ...makeFamily({}).familyAttributes,
        GarmentPrint: 'chstc_emb',
      },
    });
    const frontBackFam = makeFamily({
      familyKey: 'fam-4-4',
      printPlacementLabel: 'Front & Back',
      familyAttributes: {
        ...makeFamily({}).familyAttributes,
        GarmentPrint: '4-4',
      },
    });
    const frontFam = makeFamily({
      familyKey: 'fam-4-0',
      printPlacementLabel: 'Front Print',
      familyAttributes: {
        ...makeFamily({}).familyAttributes,
        GarmentPrint: '4-0',
      },
    });

    const groups = groupPhysicalBlankFamilies([embFam, frontBackFam, frontFam]);
    expect(groups).toHaveLength(1);
    const group = groups[0]!;
    expect(group.brandLabel).toBe('Gildan');
    expect(group.skuLabel).toBe('5000B');
    expect(group.cutLabel).toBe('Kids');
    expect(group.qualityLabel).toBe('Classic');
    expect(group.sizeRangeLabel).toBe('XS–XL');
    expect(group.colorSwatches).toEqual(['#FFFFFF', '#1F2429']);
    expect(group.printOptions.map((o) => o.printCode)).toEqual(['4-0', '4-4', 'chstc_emb']);
    expect(group.primaryFamily.familyKey).toBe('fam-4-0');
  });

  it('builds clean numbered pagination windows with ellipsis', () => {
    expect(buildPaginationPages(1, 1)).toEqual([1]);
    expect(buildPaginationPages(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPaginationPages(1, 10)).toEqual([1, 2, 3, 4, 'ellipsis', 10]);
    expect(buildPaginationPages(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
    expect(buildPaginationPages(9, 10)).toEqual([1, 'ellipsis', 7, 8, 9, 10]);
  });

  it('partitions print configs into quick buttons and grouped More placements', () => {
    const configs: CatalogPrintConfigOptionDto[] = [
      { familyKey: 'k1', printCode: '4-0', label: 'Front Print', isEmbroidery: false, familyAttributes: {} },
      { familyKey: 'k2', printCode: '4-4', label: 'Front & Back', isEmbroidery: false, familyAttributes: {} },
      { familyKey: 'k3', printCode: '0-4', label: 'Back Print', isEmbroidery: false, familyAttributes: {} },
      { familyKey: 'k4', printCode: '4-0_lslv', label: 'Front Print + Left Sleeve', isEmbroidery: false, familyAttributes: {} },
      { familyKey: 'k5', printCode: 'chstc_emb', label: 'Center Chest Embroidery', isEmbroidery: true, familyAttributes: {} },
      { familyKey: 'k6', printCode: 'chstl_emb', label: 'Left Chest Embroidery', isEmbroidery: true, familyAttributes: {} },
    ];
    const partitioned = partitionPrintConfigs(configs, 'k1');
    expect(partitioned.quickOptions.map((o) => o.printCode)).toEqual([
      '4-0',
      '4-4',
      '0-4',
      'chstc_emb',
    ]);
    expect(partitioned.moreDtgOptions.map((o) => o.printCode)).toEqual(['4-0_lslv']);
    expect(partitioned.moreEmbroideryOptions.map((o) => o.printCode)).toEqual(['chstl_emb']);
  });
});
