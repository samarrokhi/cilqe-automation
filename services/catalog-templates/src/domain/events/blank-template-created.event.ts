import type { DomainEvent } from '@cilqe/domain-primitives';

export interface BlankTemplateCreatedEvent extends DomainEvent {
  readonly eventName: 'BlankTemplateCreated';
  readonly templateId: string;
  readonly gelatoProductUid: string;
  readonly category: string;
}
