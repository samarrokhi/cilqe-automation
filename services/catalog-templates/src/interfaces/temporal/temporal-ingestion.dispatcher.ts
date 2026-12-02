import { Client, Connection } from '@temporalio/client';
import {
  TASK_QUEUES,
  type RawProductIngestionWorkflowInput,
  type RawProductPriceEnrichmentWorkflowInput,
  type TemplateIngestionWorkflowInput,
} from '@cilqe/temporal-contracts';
import type {
  RawProductIngestionDispatchInput,
  RawProductIngestionDispatcherPort,
  RawProductPriceEnrichmentDispatchInput,
} from '../../domain/ports/raw-product-family.repository.js';
import type {
  DispatchTemplateIngestionInput,
  TemplateIngestionDispatcherPort,
} from '../../domain/ports/template-ingestion.dispatcher.js';

export interface TemporalDispatcherOptions {
  readonly address: string;
  readonly namespace?: string;
}

export class TemporalIngestionDispatcher implements TemplateIngestionDispatcherPort {
  private clientPromise: Promise<Client> | null = null;

  public constructor(private readonly options: TemporalDispatcherOptions) {}

  public async dispatch(input: DispatchTemplateIngestionInput): Promise<void> {
    const client = await this.getClient();
    const workflowInput: TemplateIngestionWorkflowInput = {
      runId: input.runId,
      provider: input.provider,
      templateIds: input.templateIds,
      country: input.country,
      currency: input.currency,
      overwritePlacementOverrides: input.overwritePlacementOverrides,
      requestedBy: input.requestedBy,
    };

    await client.workflow.start('templateIngestionWorkflow', {
      taskQueue: TASK_QUEUES.TEMPLATE_INGESTION,
      workflowId: input.workflowId,
      args: [workflowInput],
    });
  }

  private getClient(): Promise<Client> {
    if (!this.clientPromise) {
      this.clientPromise = Connection.connect({ address: this.options.address }).then(
        (connection) =>
          new Client({
            connection,
            namespace: this.options.namespace ?? 'default',
          }),
      );
    }
    return this.clientPromise;
  }
}

export class TemporalRawProductIngestionDispatcher
  implements RawProductIngestionDispatcherPort
{
  private clientPromise: Promise<Client> | null = null;

  public constructor(private readonly options: TemporalDispatcherOptions) {}

  public async dispatchIngestion(
    input: RawProductIngestionDispatchInput,
  ): Promise<void> {
    const client = await this.getClient();
    const workflowInput: RawProductIngestionWorkflowInput = {
      runId: input.runId,
      provider: input.provider,
      mode: input.mode,
      ...(input.catalogUid !== undefined ? { catalogUid: input.catalogUid } : {}),
      ...(input.attributeFilters !== undefined
        ? { attributeFilters: input.attributeFilters }
        : {}),
      ...(input.limit !== undefined ? { limit: input.limit } : {}),
      ...(input.offset !== undefined ? { offset: input.offset } : {}),
      ...(input.productUids !== undefined ? { productUids: input.productUids } : {}),
      country: input.country,
      currency: input.currency,
      fetchBasePrice: input.fetchBasePrice,
      requestedBy: input.requestedBy,
    };

    await client.workflow.start('rawProductIngestionWorkflow', {
      taskQueue: TASK_QUEUES.TEMPLATE_INGESTION,
      workflowId: input.workflowId,
      args: [workflowInput],
    });
  }

  public async dispatchPriceEnrichment(
    input: RawProductPriceEnrichmentDispatchInput,
  ): Promise<void> {
    const client = await this.getClient();
    const workflowInput: RawProductPriceEnrichmentWorkflowInput = {
      runId: input.runId,
      provider: input.provider,
      familyId: input.familyId,
      country: input.country,
      currency: input.currency,
      ...(input.variantProductUids !== undefined
        ? { variantProductUids: input.variantProductUids }
        : {}),
      requestedBy: input.requestedBy,
    };

    await client.workflow.start('rawProductPriceEnrichmentWorkflow', {
      taskQueue: TASK_QUEUES.TEMPLATE_INGESTION,
      workflowId: input.workflowId,
      args: [workflowInput],
    });
  }

  private getClient(): Promise<Client> {
    if (!this.clientPromise) {
      this.clientPromise = Connection.connect({ address: this.options.address }).then(
        (connection) =>
          new Client({
            connection,
            namespace: this.options.namespace ?? 'default',
          }),
      );
    }
    return this.clientPromise;
  }
}
