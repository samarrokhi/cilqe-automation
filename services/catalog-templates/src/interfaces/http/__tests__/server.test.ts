import { describe, expect, it } from 'vitest';
import { InMemoryBlankTemplateRepository } from '../../../infrastructure/persistence/in-memory-blank-template.repository.js';
import { buildServer } from '../server.js';

describe('catalog-templates HTTP server', () => {
  it('serves /health and validates POST + GET /v1/blank-templates', async () => {
    const app = buildServer({
      repository: new InMemoryBlankTemplateRepository(),
    });

    const health = await app.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', service: 'catalog-templates' });

    const invalid = await app.inject({
      method: 'POST',
      url: '/v1/blank-templates',
      payload: {
        name: 'Bad Mug',
        category: 'mug',
        gelatoProductUid: 'mug_bad',
        printAreas: [
          {
            name: 'wrap',
            widthInches: 8.5,
            heightInches: 3.5,
            minDpi: 150,
            xOffsetPx: 0,
            yOffsetPx: 0,
            bleedMarginPx: 10,
            safeMarginPx: 20,
          },
        ],
        baseCostCents: 500,
        currency: 'USD',
      },
    });
    expect(invalid.statusCode).toBe(400);

    const created = await app.inject({
      method: 'POST',
      url: '/v1/blank-templates',
      payload: {
        name: '11oz Ceramic Mug',
        category: 'mug',
        gelatoProductUid: 'mug_11oz_white',
        printAreas: [
          {
            name: 'wraparound',
            widthInches: 8.5,
            heightInches: 3.5,
            minDpi: 300,
            xOffsetPx: 0,
            yOffsetPx: 0,
            bleedMarginPx: 36,
            safeMarginPx: 75,
          },
        ],
        baseCostCents: 495,
        currency: 'USD',
      },
    });
    expect(created.statusCode).toBe(201);
    const createdBody = created.json();
    expect(createdBody.gelatoProductUid).toBe('mug_11oz_white');

    const listed = await app.inject({ method: 'GET', url: '/v1/blank-templates' });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().items).toHaveLength(1);
  });
});
