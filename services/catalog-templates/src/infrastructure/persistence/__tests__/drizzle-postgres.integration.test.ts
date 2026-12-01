import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { BlankTemplate } from '../../../domain/entities/blank-template.js';
import { DrizzleBlankTemplateRepository } from '../drizzle-blank-template.repository.js';
import * as schema from '../schema.js';

const DATABASE_URL = process.env.DATABASE_URL;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe.skipIf(!DATABASE_URL)('DrizzleBlankTemplateRepository Postgres integration', () => {
  it('applies SQL migration and persists BlankTemplate + BlankTemplateRevision rows', async () => {
    const pool = new Pool({ connectionString: DATABASE_URL });
    try {
      const migrationSql = await fs.readFile(
        path.resolve(__dirname, '../../../../drizzle/0000_init_catalog.sql'),
        'utf8',
      );
      await pool.query(migrationSql);

      const db = drizzle(pool, { schema });
      const repo = new DrizzleBlankTemplateRepository(db);

      const extId = `pg-test-${Date.now()}`;
      const ingested = BlankTemplate.ingestNew({
        provider: 'gelato',
        externalTemplateId: extId,
        name: 'Postgres Integration Mug',
        category: 'mug',
        previewAsset: null,
        variants: [
          {
            externalVariantId: 'var-1',
            externalProductUid: 'mug_pg_uid',
            title: 'White 11oz',
            options: { color: 'White' },
            prices: [{ country: 'US', currency: 'USD', unitCostCents: 495 }],
            printAreas: [
              {
                placeholderName: 'ImageFront',
                name: 'wraparound',
                widthInches: 8.5,
                heightInches: 3.5,
                minDpi: 300,
                xOffsetPx: 0,
                yOffsetPx: 0,
                bleedMarginPx: 0,
                safeMarginPx: 0,
              },
            ],
          },
        ],
      });
      expect(ingested.ok).toBe(true);
      if (!ingested.ok) return;

      await repo.withTemplateLock('gelato', extId, async () => {
        await repo.saveWithRevision(ingested.value.template, ingested.value.revision);
      });

      const fetched = await repo.findByProviderExternalId('gelato', extId);
      expect(fetched?.version).toBe(1);
      const revisions = await repo.listRevisions(ingested.value.template.id);
      expect(revisions).toHaveLength(1);
    } finally {
      await pool.end();
    }
  });
});
