import {
  ParentClosePolicy,
  defineQuery,
  executeChild,
  proxyActivities,
  setHandler,
  sleep,
} from '@temporalio/workflow';
import {
  QUERIES,
  TASK_QUEUES,
  type CatalogTemplateIngestionActivities,
  type NormalizedMarketPrice,
  type NormalizedProviderTemplate,
  type TemplateIngestionItemStatus,
  type TemplateIngestionStatus,
  type TemplateIngestionWorkflowInput,
  type TemplateSyncChildWorkflowInput,
  type TemplateSyncChildWorkflowResult,
} from '@cilqe/temporal-contracts';

const catalogActivities = proxyActivities<CatalogTemplateIngestionActivities>({
  taskQueue: TASK_QUEUES.CATALOG_ACTIVITIES,
  startToCloseTimeout: '2 minutes',
  retry: {
    initialInterval: '2s',
    backoffCoefficient: 2,
    maximumAttempts: 5,
  },
});

export const getIngestionStatusQuery = defineQuery<TemplateIngestionStatus>(
  QUERIES.GET_INGESTION_STATUS,
);

export async function templateSyncChildWorkflow(
  input: TemplateSyncChildWorkflowInput,
): Promise<TemplateSyncChildWorkflowResult> {
  const previewAsset = await catalogActivities.mirrorPreviewAsset({
    provider: input.provider,
    externalTemplateId: input.template.externalTemplateId,
    sourceUrl: input.template.previewUrl,
  });

  return catalogActivities.upsertIngestedBlankTemplate({
    runId: input.runId,
    template: input.template,
    pricesByProductUid: input.pricesByProductUid,
    previewAsset,
    overwritePlacementOverrides: input.overwritePlacementOverrides,
    requestedBy: input.requestedBy,
  });
}

function extractErrorDetails(err: unknown): { code: string; message: string } {
  if (err && typeof err === 'object') {
    const e = err as {
      type?: unknown;
      code?: unknown;
      message?: unknown;
      cause?: { type?: unknown; code?: unknown; message?: unknown };
    };
    const code =
      typeof e.cause?.type === 'string'
        ? e.cause.type
        : typeof e.type === 'string'
          ? e.type
          : typeof e.code === 'string'
            ? e.code
            : 'INGESTION_ERROR';
    const message =
      typeof e.cause?.message === 'string'
        ? e.cause.message
        : typeof e.message === 'string'
          ? e.message
          : 'Template ingestion failed.';
    return { code, message };
  }
  return { code: 'INGESTION_ERROR', message: String(err) };
}

function isAlreadyStartedError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'WorkflowExecutionAlreadyStartedError' ||
      err.constructor?.name === 'WorkflowExecutionAlreadyStartedError')
  );
}

async function runSerializedChildSync(
  input: TemplateSyncChildWorkflowInput,
): Promise<TemplateSyncChildWorkflowResult> {
  const childWorkflowId = `template-sync:${input.provider}:${input.template.externalTemplateId}`;
  const maxOverlapRetries = 10;

  for (let attempt = 0; attempt < maxOverlapRetries; attempt += 1) {
    try {
      return await executeChild(templateSyncChildWorkflow, {
        workflowId: childWorkflowId,
        args: [input],
        parentClosePolicy: ParentClosePolicy.ABANDON,
      });
    } catch (err) {
      if (isAlreadyStartedError(err) && attempt < maxOverlapRetries - 1) {
        await sleep('1 second');
        continue;
      }
      throw err;
    }
  }

  return {
    externalTemplateId: input.template.externalTemplateId,
    outcome: 'FAILED',
    errorCode: 'CONCURRENT_SYNC_TIMEOUT',
    errorMessage: 'Timed out waiting for overlapping template sync to complete.',
  };
}

export async function templateIngestionWorkflow(
  input: TemplateIngestionWorkflowInput,
): Promise<TemplateIngestionStatus> {
  let state: TemplateIngestionStatus = {
    runId: input.runId,
    provider: input.provider,
    status: 'RUNNING',
    items: [],
  };

  setHandler(getIngestionStatusQuery, () => state);

  await catalogActivities.recordIngestionRunState({
    runId: input.runId,
    status: 'RUNNING',
    items: [],
  });

  const uniqueTemplateIds: string[] = [];
  const seenIds = new Set<string>();
  for (const id of input.templateIds) {
    const trimmed = id.trim();
    if (trimmed.length > 0 && !seenIds.has(trimmed)) {
      seenIds.add(trimmed);
      uniqueTemplateIds.push(trimmed);
    }
  }

  const fetchedTemplates: NormalizedProviderTemplate[] = [];
  const items: TemplateIngestionItemStatus[] = [];

  for (const externalTemplateId of uniqueTemplateIds) {
    try {
      const normalized = await catalogActivities.fetchAndNormalizeProviderTemplate({
        provider: input.provider,
        externalTemplateId,
      });
      fetchedTemplates.push(normalized);
    } catch (err) {
      const details = extractErrorDetails(err);
      items.push({
        externalTemplateId,
        outcome: 'FAILED',
        templateId: null,
        version: null,
        errorCode: details.code,
        errorMessage: details.message,
      });
    }
  }

  const uniqueProductUids: string[] = [];
  const seenUids = new Set<string>();
  for (const tpl of fetchedTemplates) {
    for (const variant of tpl.variants) {
      if (!seenUids.has(variant.externalProductUid)) {
        seenUids.add(variant.externalProductUid);
        uniqueProductUids.push(variant.externalProductUid);
      }
    }
  }

  let pricesByProductUid: Record<string, NormalizedMarketPrice> = {};
  if (uniqueProductUids.length > 0) {
    try {
      pricesByProductUid = await catalogActivities.fetchProductUnitPrices({
        provider: input.provider,
        externalProductUids: uniqueProductUids,
        country: input.country,
        currency: input.currency,
      });
    } catch (err) {
      const details = extractErrorDetails(err);
      for (const tpl of fetchedTemplates) {
        items.push({
          externalTemplateId: tpl.externalTemplateId,
          outcome: 'FAILED',
          templateId: null,
          version: null,
          errorCode: details.code,
          errorMessage: details.message,
        });
      }
      state = {
        runId: input.runId,
        provider: input.provider,
        status: 'FAILED',
        items,
      };
      await catalogActivities.recordIngestionRunState({
        runId: input.runId,
        status: 'FAILED',
        items,
      });
      return state;
    }
  }

  for (const tpl of fetchedTemplates) {
    try {
      const childRes = await runSerializedChildSync({
        runId: input.runId,
        provider: input.provider,
        template: tpl,
        pricesByProductUid,
        overwritePlacementOverrides: input.overwritePlacementOverrides,
        requestedBy: input.requestedBy,
      });

      items.push({
        externalTemplateId: childRes.externalTemplateId,
        outcome: childRes.outcome,
        templateId: childRes.templateId ?? null,
        version: childRes.version ?? null,
        errorCode: childRes.errorCode ?? null,
        errorMessage: childRes.errorMessage ?? null,
      });
    } catch (err) {
      const details = extractErrorDetails(err);
      items.push({
        externalTemplateId: tpl.externalTemplateId,
        outcome: 'FAILED',
        templateId: null,
        version: null,
        errorCode: details.code,
        errorMessage: details.message,
      });
    }
  }

  const succeeded = items.filter((i) => i.outcome !== 'FAILED').length;
  const failed = items.filter((i) => i.outcome === 'FAILED').length;

  let finalStatus: TemplateIngestionStatus['status'] = 'COMPLETED';
  if (succeeded === 0 && failed > 0) {
    finalStatus = 'FAILED';
  } else if (succeeded > 0 && failed > 0) {
    finalStatus = 'PARTIAL_SUCCESS';
  }

  state = {
    runId: input.runId,
    provider: input.provider,
    status: finalStatus,
    items,
  };

  await catalogActivities.recordIngestionRunState({
    runId: input.runId,
    status: finalStatus,
    items,
  });

  return state;
}
