import type { DomainEvent } from '@cilqe/domain-primitives';
import type { ProviderId, RevisionChangeSource } from '@cilqe/generated-types';

export interface BlankTemplateIngestedEvent extends DomainEvent {
  readonly eventName: 'BlankTemplateIngested';
  readonly templateId: string;
  readonly provider: ProviderId;
  readonly externalTemplateId: string;
  readonly version: number;
  readonly variantCount: number;
  readonly isNew: boolean;
  readonly idempotencyKey: string;
}

export interface BlankTemplateRevisionRecordedEvent extends DomainEvent {
  readonly eventName: 'BlankTemplateRevisionRecorded';
  readonly templateId: string;
  readonly provider: ProviderId;
  readonly version: number;
  readonly changeSource: RevisionChangeSource;
  readonly breakingPrintChange: boolean;
  readonly demotedToNeedsReview: boolean;
  readonly contentHash: string;
  readonly idempotencyKey: string;
}

export interface TemplateIngestionCompletedEvent extends DomainEvent {
  readonly eventName: 'TemplateIngestionCompleted';
  readonly runId: string;
  readonly provider: ProviderId;
  readonly status: 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED';
  readonly createdCount: number;
  readonly updatedCount: number;
  readonly unchangedCount: number;
  readonly failedCount: number;
  readonly idempotencyKey: string;
}
