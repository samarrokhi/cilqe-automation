import { issueMockInternalJwt } from '@cilqe/auth';
import type { ProviderId } from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import type { ProviderTemplateAdapter } from '../../../domain/ports/provider-template.adapter.js';
import { GelatoTemplateAdapter } from '../../../infrastructure/adapters/gelato/gelato-template.adapter.js';
import { MockAssetMirrorAdapter } from '../../../infrastructure/adapters/storage/mock-asset-mirror.adapter.js';
import {
  InMemoryBlankTemplateRepository,
  InMemoryIngestionRunRepository,
} from '../../../infrastructure/persistence/in-memory-blank-template.repository.js';
import { createCatalogTemplateIngestionActivities } from '../../temporal/catalog-ingestion.activities.js';
import { InProcessIngestionDispatcher } from '../../temporal/in-process-ingestion.dispatcher.js';
import { buildServer } from '../server.js';

function setupTestServer() {
  const repository = new InMemoryBlankTemplateRepository();
  const runRepository = new InMemoryIngestionRunRepository();
  const adapters = new Map<ProviderId, ProviderTemplateAdapter>([
    ['gelato', new GelatoTemplateAdapter({ mode: 'mock' })],
  ]);
  const activities = createCatalogTemplateIngestionActivities({
    adapters,
    assetMirror: new MockAssetMirrorAdapter(),
    templateRepository: repository,
    runRepository,
  });
  const dispatcher = new InProcessIngestionDispatcher(activities);

  const app = buildServer({
    repository,
    runRepository,
    dispatcher,
    auth: { allowMockKey: true },
  });

  return { app, dispatcher, repository };
}

describe('catalog-templates HTTP server (Spec 001 + @cilqe/auth)', () => {
  it('allows /health and rejects missing/spoofed/expired JWTs with 401', async () => {
    const { app } = setupTestServer();

    const health = await app.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', service: 'catalog-templates' });

    const spoofed = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: { 'x-actor-id': 'admin', 'x-actor-roles': 'admin' },
      payload: { templateIds: ['gelato-tpl-mug-11oz'] },
    });
    expect(spoofed.statusCode).toBe(401);

    const expired = await issueMockInternalJwt({
      roles: ['operator'],
      iatSeconds: Math.floor(Date.now() / 1000) - 500,
      ttlSeconds: 60,
    });
    const expiredRes = await app.inject({
      method: 'GET',
      url: '/v1/blank-templates',
      headers: { authorization: `Bearer ${expired.token}` },
    });
    expect(expiredRes.statusCode).toBe(401);
  });

  it('ingests batch with partial failure isolation, enforces Idempotency-Key replay/409, and serves run/template/revisions', async () => {
    const { app, dispatcher } = setupTestServer();
    const viewer = await issueMockInternalJwt({ sub: 'u-view', roles: ['viewer'] });
    const operator = await issueMockInternalJwt({ sub: 'u-op', roles: ['operator'] });
    const admin = await issueMockInternalJwt({ sub: 'u-admin', roles: ['admin'] });

    // Viewer blocked from ingest (403)
    const viewerIngest = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: { templateIds: ['gelato-tpl-mug-11oz'] },
    });
    expect(viewerIngest.statusCode).toBe(403);

    // Operator blocked from overwritePlacementOverrides=true (403)
    const opOverride = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        templateIds: ['gelato-tpl-mug-11oz'],
        overwritePlacementOverrides: true,
      },
    });
    expect(opOverride.statusCode).toBe(403);

    // Operator ingests valid + missing template with Idempotency-Key -> 202
    const ingestRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'run-batch-1',
      },
      payload: {
        templateIds: ['gelato-tpl-mug-11oz', 'gelato-tpl-missing-404'],
        country: 'US',
        currency: 'USD',
      },
    });
    expect(ingestRes.statusCode).toBe(202);
    const runId = ingestRes.json().runId as string;

    // Replay same Idempotency-Key + payload -> returns original runId (202)
    const replayRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'run-batch-1',
      },
      payload: {
        templateIds: ['gelato-tpl-mug-11oz', 'gelato-tpl-missing-404'],
        country: 'US',
        currency: 'USD',
      },
    });
    expect(replayRes.statusCode).toBe(202);
    expect(replayRes.json().runId).toBe(runId);

    // Reuse Idempotency-Key with different payload -> 409 Conflict
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'run-batch-1',
      },
      payload: {
        templateIds: ['gelato-tpl-tee-unisex'],
      },
    });
    expect(conflictRes.statusCode).toBe(409);

    await dispatcher.drain();

    // Viewer checks run status -> PARTIAL_SUCCESS
    const runStatusRes = await app.inject({
      method: 'GET',
      url: `/v1/ingestion-runs/${runId}`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(runStatusRes.statusCode).toBe(200);
    expect(runStatusRes.json().status).toBe('PARTIAL_SUCCESS');
    expect(runStatusRes.json().items).toHaveLength(2);

    // List templates -> 1 DRAFT mug template
    const listRes = await app.inject({
      method: 'GET',
      url: '/v1/blank-templates?provider=gelato&status=DRAFT',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().items).toHaveLength(1);
    const tpl = listRes.json().items[0];
    const tplId = tpl.id as string;

    // Operator edits placement margins and activates template (actorId from JWT sub)
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/v1/blank-templates/${tplId}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        status: 'ACTIVE',
        placementOverrides: [
          {
            externalVariantId: tpl.variants[0].externalVariantId,
            placeholderName: 'ImageFront',
            bleedMarginPx: 36,
            safeMarginPx: 75,
          },
        ],
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().status).toBe('ACTIVE');
    expect(patchRes.json().version).toBe(2);

    // Operator cannot archive (403); admin can archive (200)
    const opArchive = await app.inject({
      method: 'PATCH',
      url: `/v1/blank-templates/${tplId}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { status: 'ARCHIVED' },
    });
    expect(opArchive.statusCode).toBe(403);

    const adminArchive = await app.inject({
      method: 'PATCH',
      url: `/v1/blank-templates/${tplId}`,
      headers: { authorization: `Bearer ${admin.token}` },
      payload: { status: 'ARCHIVED' },
    });
    expect(adminArchive.statusCode).toBe(200);

    // Revisions ordered version DESC with verified actorId
    const revRes = await app.inject({
      method: 'GET',
      url: `/v1/blank-templates/${tplId}/revisions`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(revRes.statusCode).toBe(200);
    const revs = revRes.json().items as Array<{ version: number; actorId: string | null }>;
    expect(revs.map((r) => r.version)).toEqual([3, 2, 1]);
    expect(revs[0]?.actorId).toBe('u-admin');
    expect(revs[1]?.actorId).toBe('u-op');
  });

  it('rejects activating uncategorized template with 400 and preserves multi-market prices', async () => {
    const { app, dispatcher } = setupTestServer();
    const operator = await issueMockInternalJwt({ sub: 'u-op', roles: ['operator'] });

    await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { templateIds: ['gelato-tpl-unknown'], country: 'US', currency: 'USD' },
    });
    await dispatcher.drain();

    const listRes = await app.inject({
      method: 'GET',
      url: '/v1/blank-templates',
      headers: { authorization: `Bearer ${operator.token}` },
    });
    const tplId = listRes.json().items[0].id as string;
    expect(listRes.json().items[0].category).toBe('uncategorized');
    expect(listRes.json().items[0].previewAsset).toBeNull();

    const badActivate = await app.inject({
      method: 'PATCH',
      url: `/v1/blank-templates/${tplId}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { status: 'ACTIVE' },
    });
    expect(badActivate.statusCode).toBe(400);

    // Re-ingest same template for DE/EUR market -> preserves US/USD and merges DE/EUR
    await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { templateIds: ['gelato-tpl-unknown'], country: 'DE', currency: 'EUR' },
    });
    await dispatcher.drain();

    const getRes = await app.inject({
      method: 'GET',
      url: `/v1/blank-templates/${tplId}`,
      headers: { authorization: `Bearer ${operator.token}` },
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().variants[0].prices).toHaveLength(2);
  });
});
