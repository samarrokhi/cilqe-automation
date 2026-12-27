import { MOCK_TEST_KEYS, issueMockInternalJwt } from '@cilqe/auth';
import type {
  PublishJobDto,
  PublishReceiptDto,
  ShopifyVariantBindingsResponseDto,
} from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import { ShopifyAdminGraphqlAdapter } from '../infrastructure/adapters/shopify/shopify-admin-graphql.adapter.js';
import { InMemoryCommerceRepository } from '../infrastructure/persistence/in-memory-commerce.repository.js';
import { buildServer } from '../interfaces/http/server.js';
import { makeApprovedDraftFixture } from './commerce.domain.test.js';

async function setup() {
  const repository = new InMemoryCommerceRepository();
  const publisher = new ShopifyAdminGraphqlAdapter();
  const app = buildServer({
    repository,
    publisher,
    config: { providerMode: 'mock', dryRunPublish: true },
    auth: { publicKeyPem: MOCK_TEST_KEYS.publicKeyPem, allowMockKey: false },
  });
  const opToken = (await issueMockInternalJwt({ sub: 'op-1', roles: ['operator'] })).token;
  const viewerToken = (await issueMockInternalJwt({ sub: 'vw-1', roles: ['viewer'] })).token;
  return { app, opToken, viewerToken };
}

describe('commerce HTTP API', () => {
  it('exposes health check with safety flags without auth', async () => {
    const { app } = await setup();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: 'ok',
      service: 'commerce',
      providerMode: 'mock',
      dryRunPublish: true,
    });
  });

  it('publishes approved draft in mock mode, persists receipt + bindings, replays idempotently, and blocks conflicts', async () => {
    const { app, opToken, viewerToken } = await setup();
    const { draft, decision } = makeApprovedDraftFixture();

    const viewerForbidden = await app.inject({
      method: 'POST',
      url: '/v1/shopify/publish',
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: { draft, approvedDecision: decision },
    });
    expect(viewerForbidden.statusCode).toBe(403);

    const first = await app.inject({
      method: 'POST',
      url: '/v1/shopify/publish',
      headers: {
        authorization: `Bearer ${opToken}`,
        'idempotency-key': 'cilqe:shopify:publish-offer:off_001:v2',
      },
      payload: { draft, approvedDecision: decision, targetStatus: 'DRAFT' },
    });
    expect(first.statusCode).toBe(202);
    const job = first.json<PublishJobDto>();
    expect(job.status).toBe('COMPLETED');
    expect(job.dryRun).toBe(true);
    expect(job.receiptId).toBeTruthy();

    // Replay returns 200 with identical job
    const replay = await app.inject({
      method: 'POST',
      url: '/v1/shopify/publish',
      headers: {
        authorization: `Bearer ${opToken}`,
        'idempotency-key': 'cilqe:shopify:publish-offer:off_001:v2',
      },
      payload: { draft, approvedDecision: decision, targetStatus: 'DRAFT' },
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json<PublishJobDto>().jobId).toBe(job.jobId);

    // Different payload with same key -> 409
    const conflict = await app.inject({
      method: 'POST',
      url: '/v1/shopify/publish',
      headers: {
        authorization: `Bearer ${opToken}`,
        'idempotency-key': 'cilqe:shopify:publish-offer:off_001:v2',
      },
      payload: { draft, approvedDecision: decision, targetStatus: 'ACTIVE' },
    });
    expect(conflict.statusCode).toBe(409);

    // Receipt readable by viewer
    const receiptRes = await app.inject({
      method: 'GET',
      url: `/v1/publish-receipts/${job.receiptId}`,
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(receiptRes.statusCode).toBe(200);
    const receipt = receiptRes.json<PublishReceiptDto>();
    expect(receipt.shopifyProductId).toMatch(/^gid:\/\/shopify\/Product\/mock-/);

    // Variant bindings persisted with Gelato externalProductUid
    const bindingsRes = await app.inject({
      method: 'GET',
      url: '/v1/shopify/bindings?offerId=off_001',
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(bindingsRes.statusCode).toBe(200);
    const bindings = bindingsRes.json<ShopifyVariantBindingsResponseDto>();
    expect(bindings.items).toHaveLength(1);
    expect(bindings.items[0]?.externalProductUid).toBe('gelato_tee_black_m');
  });

  it('rejects unapproved or BLOCKED drafts with 422', async () => {
    const { app, opToken } = await setup();
    const { draft, decision } = makeApprovedDraftFixture({
      publishingEligibility: 'BLOCKED',
    });

    const blockedRes = await app.inject({
      method: 'POST',
      url: '/v1/shopify/publish',
      headers: { authorization: `Bearer ${opToken}` },
      payload: { draft, approvedDecision: decision },
    });
    expect(blockedRes.statusCode).toBe(422);
    expect(blockedRes.json().error).toBe('UNVERIFIED_STRUCTURAL_PRINT_SPEC');
  });
});
