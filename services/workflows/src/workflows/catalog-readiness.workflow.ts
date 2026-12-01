import {
  condition,
  defineQuery,
  defineSignal,
  proxyActivities,
  setHandler,
} from '@temporalio/workflow';
import {
  QUERIES,
  SIGNALS,
  type ApproveTemplateSignalPayload,
  type CatalogActivities,
  type CatalogReadinessStatus,
  type CatalogReadinessWorkflowInput,
} from '@cilqe/temporal-contracts';

const activities = proxyActivities<CatalogActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 3,
  },
});

export const approveTemplateSignal = defineSignal<[ApproveTemplateSignalPayload]>(
  SIGNALS.APPROVE_TEMPLATE,
);

export const getReadinessStatusQuery = defineQuery<CatalogReadinessStatus>(
  QUERIES.GET_READINESS_STATUS,
);

export async function catalogReadinessWorkflow(
  input: CatalogReadinessWorkflowInput,
): Promise<CatalogReadinessStatus> {
  let status: CatalogReadinessStatus = {
    templateId: input.templateId,
    stage: 'VALIDATING_PRINT_SPECS',
  };
  let decision: ApproveTemplateSignalPayload | null = null;

  setHandler(getReadinessStatusQuery, () => status);
  setHandler(approveTemplateSignal, (payload) => {
    decision = payload;
  });

  const check = await activities.verifyTemplatePrintSpecs({
    templateId: input.templateId,
    gelatoProductUid: input.gelatoProductUid,
  });

  if (!check.ready) {
    const rejected: CatalogReadinessStatus = {
      templateId: input.templateId,
      stage: 'REJECTED',
      ...(check.reason !== undefined ? { notes: check.reason } : {}),
    };
    status = rejected;
    return status;
  }

  status = {
    templateId: input.templateId,
    stage: 'AWAITING_HITL_APPROVAL',
  };

  await activities.notifyHitlReviewRequested({
    templateId: input.templateId,
    requestedBy: input.requestedBy,
  });

  await condition(() => decision !== null);
  const finalDecision = decision!;

  status = {
    templateId: input.templateId,
    stage: finalDecision.approved ? 'APPROVED' : 'REJECTED',
    reviewerId: finalDecision.reviewerId,
    ...(finalDecision.notes !== undefined ? { notes: finalDecision.notes } : {}),
  };

  return status;
}
