import type { MockupRenderWorkflowInput } from '@cilqe/temporal-contracts';

export interface MockupJobDispatcherPort {
  startMockupRender(workflowId: string, input: MockupRenderWorkflowInput): Promise<void>;
}
