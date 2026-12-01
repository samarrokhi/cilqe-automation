import type { DomainEvent } from '@cilqe/domain-primitives';
import type { Role } from '@cilqe/generated-types';

export interface OperatorUserCreatedEvent extends DomainEvent {
  readonly eventName: 'OperatorUserCreated';
  readonly userId: string;
  readonly email: string;
  readonly roles: readonly Role[];
  readonly actorId: string;
}

export interface OperatorRoleUpdatedEvent extends DomainEvent {
  readonly eventName: 'OperatorRoleUpdated';
  readonly userId: string;
  readonly roles: readonly Role[];
  readonly isActive: boolean;
  readonly actorId: string;
}

export interface OperatorSessionRevokedEvent extends DomainEvent {
  readonly eventName: 'OperatorSessionRevoked';
  readonly userId: string;
  readonly revokedCount: number;
  readonly reason: string;
  readonly actorId: string;
}

export type IdentityDomainEvent =
  | OperatorUserCreatedEvent
  | OperatorRoleUpdatedEvent
  | OperatorSessionRevokedEvent;
