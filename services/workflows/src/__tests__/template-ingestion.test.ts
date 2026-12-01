import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleWorkflowCode } from '@temporalio/worker';
import { describe, expect, it, vi } from 'vitest';
import type {
  CatalogTemplateIngestionActivities,
  TemplateSyncChildWorkflowInput,
} from '@cilqe/temporal-contracts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('templateIngestionWorkflow determinism & orchestration', () => {
  it('bundles all workflows cleanly for Temporal V8 isolate (AC-08)', async () => {
    const workflowsPath = path.resolve(__dirname, '../workflows/index.ts');
    const bundle = await bundleWorkflowCode({ workflowsPath });
    expect(bundle.code.length).toBeGreaterThan(0);
  });

  it('isolates batch partial failures, deduplicates productUids, and serializes deterministic child workflows', async () => {
    const mockFetchTemplate = vi.fn(
      async ({ externalTemplateId }: { provider: 'gelato'; externalTemplateId: string }) => {
        if (externalTemplateId === 'missing-id') {
          throw Object.assign(new Error('Not found'), { type: 'PROVIDER_TEMPLATE_NOT_FOUND' });
        }
        return {
          provider: 'gelato' as const,
          externalTemplateId,
          name: `Template ${externalTemplateId}`,
          inferredCategory: 't-shirt' as const,
          previewUrl: `https://s3.gelato.mock/${externalTemplateId}.png`,
          variants: [
            {
              externalVariantId: 'v1',
              externalProductUid: 'shared_uid_1',
              title: 'Black M',
              options: { color: 'Black' },
              printAreas: [],
            },
            {
              externalVariantId: 'v2',
              externalProductUid: 'shared_uid_1',
              title: 'Black M Alt',
              options: { color: 'Black' },
              printAreas: [],
            },
          ],
        };
      },
    );

    const mockFetchPrices = vi.fn(
      async ({ externalProductUids }: { externalProductUids: readonly string[] }) => {
        const out: Record<string, { externalProductUid: string; country: string; currency: string; unitCostCents: number }> = {};
        for (const uid of externalProductUids) {
          out[uid] = { externalProductUid: uid, country: 'US', currency: 'USD', unitCostCents: 1200 };
        }
        return out;
      },
    );

    const mockRecordRunState = vi.fn(async () => undefined);
    const mockMirror = vi.fn(async () => null);
    const mockUpsert = vi.fn(
      async (input: Parameters<CatalogTemplateIngestionActivities['upsertIngestedBlankTemplate']>[0]) => ({
        externalTemplateId: input.template.externalTemplateId,
        outcome: 'CREATED' as const,
        templateId: 'tpl-db-1',
        version: 1,
      }),
    );

    const childIds: string[] = [];
    let overlapSimulated = false;

    class WorkflowExecutionAlreadyStartedError extends Error {
      public constructor(message: string) {
        super(message);
        this.name = 'WorkflowExecutionAlreadyStartedError';
      }
    }

    vi.resetModules();
    vi.doMock('@temporalio/workflow', () => ({
      ParentClosePolicy: { ABANDON: 2 },
      defineQuery: (name: string) => name,
      setHandler: () => undefined,
      sleep: vi.fn(async () => undefined),
      proxyActivities: () => ({
        fetchAndNormalizeProviderTemplate: mockFetchTemplate,
        fetchProductUnitPrices: mockFetchPrices,
        mirrorPreviewAsset: mockMirror,
        upsertIngestedBlankTemplate: mockUpsert,
        recordIngestionRunState: mockRecordRunState,
      }),
      executeChild: vi.fn(
        async (
          fn: (arg: TemplateSyncChildWorkflowInput) => Promise<unknown>,
          opts: { workflowId: string; args: [TemplateSyncChildWorkflowInput] },
        ) => {
          childIds.push(opts.workflowId);
          if (!overlapSimulated) {
            overlapSimulated = true;
            throw new WorkflowExecutionAlreadyStartedError('Already running');
          }
          return fn(opts.args[0]);
        },
      ),
    }));

    const { templateIngestionWorkflow } = await import('../workflows/template-ingestion.workflow.js');

    const result = await templateIngestionWorkflow({
      runId: 'run-wf-1',
      provider: 'gelato',
      templateIds: ['valid-tee', 'valid-tee', 'missing-id'],
      country: 'US',
      currency: 'USD',
      overwritePlacementOverrides: false,
      requestedBy: 'usr-op',
    });

    expect(result.status).toBe('PARTIAL_SUCCESS');
    expect(result.items).toHaveLength(2);
    expect(result.items.find((i) => i.externalTemplateId === 'missing-id')?.outcome).toBe('FAILED');
    expect(result.items.find((i) => i.externalTemplateId === 'valid-tee')?.outcome).toBe('CREATED');

    // Cross-variant productUid deduplication
    expect(mockFetchPrices).toHaveBeenCalledTimes(1);
    expect(mockFetchPrices.mock.calls[0]?.[0].externalProductUids).toEqual(['shared_uid_1']);

    // Deterministic child workflow ID + overlap serialization retry
    expect(childIds).toEqual(['template-sync:gelato:valid-tee', 'template-sync:gelato:valid-tee']);
    expect(mockRecordRunState).toHaveBeenLastCalledWith(
      expect.objectContaining({
        runId: 'run-wf-1',
        status: 'PARTIAL_SUCCESS',
      }),
    );

    vi.doUnmock('@temporalio/workflow');
  });
});
