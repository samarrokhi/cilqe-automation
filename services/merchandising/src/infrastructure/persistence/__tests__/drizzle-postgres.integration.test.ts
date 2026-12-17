import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { ProductBundle } from '../../../domain/entities/product-bundle.js';
import { ProductOffer } from '../../../domain/entities/product-offer.js';
import {
  DrizzleProductBundleRepository,
  DrizzleProductOfferRepository,
} from '../drizzle-merchandising.repositories.js';
import * as schema from '../schema.js';

const DATABASE_URL = process.env.DATABASE_URL;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe.skipIf(!DATABASE_URL)('DrizzleMerchandisingRepositories Postgres integration', () => {
  it('applies SQL migration and persists ProductOffer + ProductBundle rows', async () => {
    const pool = new Pool({ connectionString: DATABASE_URL });
    try {
      const migrationSql = await fs.readFile(
        path.resolve(__dirname, '../../../../drizzle/0000_merchandising_offers_bundles.sql'),
        'utf8',
      );
      await pool.query(migrationSql);
      const stage2Sql = await fs.readFile(
        path.resolve(__dirname, '../../../../drizzle/0001_offer_bundle_pricing_and_creative.sql'),
        'utf8',
      );
      await pool.query(stage2Sql);
      const migration2Sql = await fs.readFile(
        path.resolve(__dirname, '../../../../drizzle/0002_cilqe_product_templates.sql'),
        'utf8',
      );
      await pool.query(migration2Sql);
      const migration3Sql = await fs.readFile(
        path.resolve(__dirname, '../../../../drizzle/0003_template_sample_verifications.sql'),
        'utf8',
      );
      await pool.query(migration3Sql);

      const db = drizzle(pool, { schema });
      const offerRepo = new DrizzleProductOfferRepository(db);
      const bundleRepo = new DrizzleProductBundleRepository(db);

      const offerRes = ProductOffer.create({
        title: 'PG Test Tee Offer',
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: 't-shirts::pgtest',
        country: 'DE',
        currency: 'EUR',
        familyName: 'Organic Tee',
        familyAttributes: { GarmentCategory: 't-shirt' },
        variantAxes: ['GarmentColor', 'GarmentSize'],
        variants: [
          {
            externalProductUid: 'pg_sku_1',
            title: 'Black / M',
            options: { GarmentColor: 'black', GarmentSize: 'm' },
            colorHex: '#111111',
            weightGrams: 180,
            dimensions: [],
            supportedCountries: ['DE'],
            notSupportedCountries: [],
            unitCostCents: 1290,
            currency: 'EUR',
            priceFetchedAt: new Date().toISOString(),
          },
        ],
        createdBy: 'pg-test',
      });
      expect(offerRes.ok).toBe(true);
      if (!offerRes.ok) return;

      await offerRepo.save(offerRes.value);
      const loadedOffer = await offerRepo.findById(offerRes.value.id);
      expect(loadedOffer?.toDto().title).toBe('PG Test Tee Offer');

      const bundleRes = ProductBundle.create({
        title: 'PG Test Bundle',
        country: 'DE',
        currency: 'EUR',
        createdBy: 'pg-test',
        initialItem: {
          label: 'Tee Slot',
          quantity: 2,
          provider: 'gelato',
          catalogUid: 't-shirts',
          externalFamilyKey: 't-shirts::pgtest',
          country: 'DE',
          currency: 'EUR',
          familyName: 'Organic Tee',
          familyAttributes: { GarmentCategory: 't-shirt' },
          variantAxes: ['GarmentColor', 'GarmentSize'],
          variants: offerRes.value.variants as never,
        },
      });
      expect(bundleRes.ok).toBe(true);
      if (!bundleRes.ok) return;

      await bundleRepo.save(bundleRes.value);
      const loadedBundle = await bundleRepo.findById(bundleRes.value.id);
      expect(loadedBundle?.items).toHaveLength(1);
      expect(loadedBundle?.items[0]?.quantity).toBe(2);

      await offerRepo.deleteById(offerRes.value.id);
      await bundleRepo.deleteById(bundleRes.value.id);
    } finally {
      await pool.end();
    }
  });
});
