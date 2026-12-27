import { defineQuery, proxyActivities, setHandler } from '@temporalio/workflow';
import {
  QUERIES,
  TASK_QUEUES,
  type CommercePublishActivities,
  type CommercePublishJobStatus,
  type ShopifyPublishJobProgress,
  type ShopifyPublishWorkflowInput,
} from '@cilqe/temporal-contracts';

const {
  fetchApprovedDraft,
  fetchMockupBinaries,
  publishToShopify,
  recordPublishReceipt,
} = proxyActivities<CommercePublishActivities>({
  taskQueue: TASK_QUEUES.COMMERCE_PUBLISH,
  startToCloseTimeout: '2 minutes',
  retry: {
    initialInterval: '2 seconds',
    backoffCoefficient: 2,
    maximumAttempts: 3,
    nonRetryableErrorTypes: [
      'HITL_APPROVAL_REQUIRED',
      'APPROVAL_CONTENT_HASH_MISMATCH',
      'MARGIN_BELOW_FLOOR',
      'UNVERIFIED_STRUCTURAL_PRINT_SPEC',
      'DRY_RUN_PUBLISH_ENABLED',
      'SAMPLE_ONLY_CANNOT_ACTIVATE',
      'SHOPIFY_CONFIG_MISSING',
    ],
  },
});

export const getPublishJobStatusQuery = defineQuery<ShopifyPublishJobProgress>(
  QUERIES.GET_PUBLISH_JOB_STATUS,
);

export async function shopifyPublishWorkflow(
  input: ShopifyPublishWorkflowInput,
): Promise<ShopifyPublishJobProgress> {
  let status: CommercePublishJobStatus = 'RUNNING';
  let receiptId: string | null = null;
  let shopifyProductId: string | null = null;
  let errorCode: string | null = null;
  let errorMessage: string | null = null;

  setHandler(getPublishJobStatusQuery, () => ({
    jobId: input.jobId,
    status,
    receiptId,
    shopifyProductId,
    errorCode,
    errorMessage,
  }));

  try {
    const approved = await fetchApprovedDraft({
      productDraftId: input.productDraftId,
      reviewId: input.reviewId,
      reviewVersion: input.reviewVersion,
      contentHash: input.contentHash,
    });

    const binaries = await fetchMockupBinaries({
      mockupAssetIds: approved.mockupAssetIds,
    });

    const published = await publishToShopify({
      jobId: input.jobId,
      draftJson: approved.draftJson,
      targetStatus: input.targetStatus,
      idempotencyKey: input.idempotencyKey,
      mockupDataUrls: binaries.mockupDataUrls,
    });

    receiptId = published.receiptId;
    shopifyProductId = published.shopifyProductId;
    status = 'COMPLETED';

    await recordPublishReceipt({
      jobId: input.jobId,
      status,
      receiptId,
      errorCode: null,
      errorMessage: null,
    });
  } catch (err) {
    status = 'FAILED';
    errorCode = err instanceof Error && err.name ? err.name : 'SHOPIFY_PUBLISH_ERROR';
    errorMessage = err instanceof Error ? err.message : 'Shopify publish workflow failed.';

    await recordPublishReceipt({
      jobId: input.jobId,
      status,
      receiptId: null,
      errorCode,
      errorMessage,
    });
  }

  return {
    jobId: input.jobId,
    status,
    receiptId,
    shopifyProductId,
    errorCode,
    errorMessage,
  };
}
