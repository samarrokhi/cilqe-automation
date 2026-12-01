import type { ProviderId } from '@cilqe/generated-types';

export interface DispatchTemplateIngestionInput {
  readonly runId: string;
  readonly workflowId: string;
  readonly provider: ProviderId;
  readonly templateIds: readonly string[];
  readonly country: string;
  readonly currency: string;
  readonly overwritePlacementOverrides: boolean;
  readonly requestedBy: string;
}

export interface TemplateIngestionDispatcherPort {
  dispatch(input: DispatchTemplateIngestionInput): Promise<void>;
}
