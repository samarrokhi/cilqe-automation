import type { ShopifyPublishJobProgress } from '@cilqe/temporal-contracts';
import { describe, expect, it, vi } from 'vitest';

describe('shopifyPublishWorkflow orchestration', () => {
  it('completes draft fetch -> binary fetch -> Shopify publish -> receipt recording', async () => {
    let queryHandler: (() => ShopifyPublishJobProgress) | null = null;
    const fetchApprovedDraft = vi.fn(async () => ({
      draftJson: '{"id":"drf_001"}',
      mockupAssetIds: ['mck_001'],
    }));
    const fetchMockupBinaries = vi.fn(async () => ({
      mockupDataUrls: { Black: 'data:image/webp;base64,AAA=' },
    }));
    const publishToShopify = vi.fn(async () => ({
      receiptId: 'rcp_001',
      shopifyProductId: 'gid://shopify/Product/mock-123',
    }));
    const recordPublishReceipt = vi.fn(async () => undefined);

    vi.resetModules();
    vi.doMock('@temporalio/workflow', () => ({
      defineQuery: (name: string) => name,
      setHandler: (_q: string, fn: () => ShopifyPublishJobProgress) => {
        queryHandler = fn;
      },
      proxyActivities: () => ({
        fetchApprovedDraft,
        fetchMockupBinaries,
        publishToShopify,
        recordPublishReceipt,
      }),
    }));

    const { shopifyPublishWorkflow } = await import('../workflows/shopify-publish.workflow.js');
    const result = await shopifyPublishWorkflow({
      jobId: 'pub_001',
      offerId: 'off_001',
      productDraftId: 'drf_001',
      reviewId: 'rev_001',
      reviewVersion: 2,
      contentHash: 'a'.repeat(64),
      targetStatus: 'DRAFT',
      idempotencyKey: 'cilqe:shopify:publish-offer:off_001:v2',
      requestedBy: 'op-1',
    });

    expect(result).toEqual({
      jobId: 'pub_001',
      status: 'COMPLETED',
      receiptId: 'rcp_001',
      shopifyProductId: 'gid://shopify/Product/mock-123',
      errorCode: null,
      errorMessage: null,
    });
    expect(queryHandler!()).toEqual(result);
    expect(recordPublishReceipt).toHaveBeenCalledWith({
      jobId: 'pub_001',
      status: 'COMPLETED',
      receiptId: 'rcp_001',
      errorCode: null,
      errorMessage: null,
    });
    vi.doUnmock('@temporalio/workflow');
  });

  it('records FAILED status cleanly when publishToShopify throws', async () => {
    const fetchApprovedDraft = vi.fn(async () => ({
      draftJson: '{"id":"drf_001"}',
      mockupAssetIds: ['mck_001'],
    }));
    const fetchMockupBinaries = vi.fn(async () => ({ mockupDataUrls: {} }));
    const publishToShopify = vi.fn(async () => {
      const err = new Error('HITL approval mismatch');
      err.name = 'APPROVAL_CONTENT_HASH_MISMATCH';
      throw err;
    });
    const recordPublishReceipt = vi.fn(async () => undefined);

    vi.resetModules();
    vi.doMock('@temporalio/workflow', () => ({
      defineQuery: (name: string) => name,
      setHandler: () => undefined,
      proxyActivities: () => ({
        fetchApprovedDraft,
        fetchMockupBinaries,
        publishToShopify,
        recordPublishReceipt,
      }),
    }));

    const { shopifyPublishWorkflow } = await import('../workflows/shopify-publish.workflow.js');
    const result = await shopifyPublishWorkflow({
      jobId: 'pub_002',
      offerId: 'off_001',
      productDraftId: 'drf_001',
      reviewId: 'rev_001',
      reviewVersion: 2,
      contentHash: 'a'.repeat(64),
      targetStatus: 'DRAFT',
      idempotencyKey: 'cilqe:shopify:publish-offer:off_001:v2',
      requestedBy: 'op-1',
    });

    expect(result.status).toBe('FAILED');
    expect(result.errorCode).toBe('APPROVAL_CONTENT_HASH_MISMATCH');
    expect(recordPublishReceipt).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: 'pub_002',
        status: 'FAILED',
        errorCode: 'APPROVAL_CONTENT_HASH_MISMATCH',
      }),
    );
    vi.doUnmock('@temporalio/workflow');
  });
});
