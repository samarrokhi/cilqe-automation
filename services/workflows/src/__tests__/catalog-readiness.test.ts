import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MockActivityEnvironment } from '@temporalio/testing';
import { bundleWorkflowCode } from '@temporalio/worker';
import { describe, expect, it, vi } from 'vitest';
import { createCatalogActivities } from '../activities/catalog.activities.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('catalogReadinessWorkflow & activities', () => {
  it('bundles workflow code cleanly for Temporal V8 isolate (determinism check)', async () => {
    const workflowsPath = path.resolve(__dirname, '../workflows/catalog-readiness.workflow.ts');
    const bundle = await bundleWorkflowCode({ workflowsPath });
    expect(bundle.code.length).toBeGreaterThan(0);
  });

  it('executes catalog activities inside MockActivityEnvironment', async () => {
    const notifySpy = vi.fn(async () => undefined);
    const activities = createCatalogActivities({
      verifyPrintSpecs: async ({ gelatoProductUid }) => ({
        ready: gelatoProductUid.startsWith('mug_'),
      }),
      notifyReviewer: notifySpy,
    });

    const env = new MockActivityEnvironment();
    const checkResult = await env.run(activities.verifyTemplatePrintSpecs, {
      templateId: 'tpl-1',
      gelatoProductUid: 'mug_11oz_white',
    });
    expect(checkResult).toEqual({ ready: true });

    await env.run(activities.notifyHitlReviewRequested, {
      templateId: 'tpl-1',
      requestedBy: 'ops@cilqe.test',
    });
    expect(notifySpy).toHaveBeenCalledTimes(1);
  });
});
