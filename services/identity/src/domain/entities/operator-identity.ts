import { DomainError, Entity, err, ok, type Result } from '@cilqe/domain-primitives';
import type { Role } from '@cilqe/generated-types';
import type {
  OperatorRoleUpdatedEvent,
  OperatorUserCreatedEvent,
} from '../events/identity.events.js';

export type { Role };

const VALID_ROLES = new Set<Role>(['admin', 'operator', 'viewer']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface OperatorIdentityProps {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly Role[];
  readonly slackUserId: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateOperatorIdentityInput {
  readonly id?: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly Role[];
  readonly slackUserId?: string | null;
  readonly isActive?: boolean;
  readonly actorId?: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

function normalizeRoles(roles: readonly Role[]): Result<readonly Role[]> {
  if (!Array.isArray(roles) || roles.length === 0) {
    return err(new DomainError('INVALID_ROLES', 'Operator must have at least one role.'));
  }
  const unique: Role[] = [];
  for (const role of roles) {
    if (!VALID_ROLES.has(role)) {
      return err(new DomainError('INVALID_ROLES', `Unsupported role: ${String(role)}`));
    }
    if (!unique.includes(role)) {
      unique.push(role);
    }
  }
  return ok(Object.freeze(unique));
}

function normalizeSlackId(raw: string | null | undefined): Result<string | null> {
  if (raw === undefined || raw === null) {
    return ok(null);
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return err(
      new DomainError('INVALID_SLACK_USER_ID', 'slackUserId must be a non-empty string or null.'),
    );
  }
  return ok(trimmed);
}

export class OperatorIdentity extends Entity<string> {
  public readonly email: string;
  public readonly displayName: string;
  private _roles: readonly Role[];
  private _slackUserId: string | null;
  private _isActive: boolean;
  public readonly createdAt: string;
  private _updatedAt: string;

  private constructor(props: OperatorIdentityProps) {
    super(props.id);
    this.email = props.email;
    this.displayName = props.displayName;
    this._roles = props.roles;
    this._slackUserId = props.slackUserId;
    this._isActive = props.isActive;
    this.createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
  }

  public get roles(): readonly Role[] {
    return this._roles;
  }

  public get slackUserId(): string | null {
    return this._slackUserId;
  }

  public get isActive(): boolean {
    return this._isActive;
  }

  public get updatedAt(): string {
    return this._updatedAt;
  }

  public static create(input: CreateOperatorIdentityInput): Result<OperatorIdentity> {
    const email = input.email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      return err(new DomainError('INVALID_EMAIL', 'Operator email must be a valid email address.'));
    }

    const displayName = input.displayName.trim();
    if (displayName.length === 0 || displayName.length > 120) {
      return err(
        new DomainError('INVALID_DISPLAY_NAME', 'Display name must be between 1 and 120 characters.'),
      );
    }

    const rolesResult = normalizeRoles(input.roles);
    if (!rolesResult.ok) return err(rolesResult.error);

    const slackResult = normalizeSlackId(input.slackUserId);
    if (!slackResult.ok) return err(slackResult.error);

    const id = input.id ?? globalThis.crypto.randomUUID();
    const createdAt = input.createdAt ?? new Date().toISOString();
    const updatedAt = input.updatedAt ?? createdAt;
    const isActive = input.isActive ?? true;

    const entity = new OperatorIdentity({
      id,
      email,
      displayName,
      roles: rolesResult.value,
      slackUserId: slackResult.value,
      isActive,
      createdAt,
      updatedAt,
    });

    const event: OperatorUserCreatedEvent = {
      eventId: globalThis.crypto.randomUUID(),
      eventName: 'OperatorUserCreated',
      occurredAt: createdAt,
      userId: id,
      email,
      roles: rolesResult.value,
      actorId: input.actorId ?? 'system',
    };
    entity.recordEvent(event);

    return ok(entity);
  }

  public static rehydrate(props: OperatorIdentityProps): Result<OperatorIdentity> {
    const res = OperatorIdentity.create(props);
    if (res.ok) {
      res.value.pullDomainEvents();
    }
    return res;
  }

  public updateRoles(
    roles: readonly Role[],
    isActive: boolean | undefined,
    actorId: string,
  ): Result<void> {
    const rolesResult = normalizeRoles(roles);
    if (!rolesResult.ok) return err(rolesResult.error);

    this._roles = rolesResult.value;
    if (isActive !== undefined) {
      this._isActive = isActive;
    }
    this._updatedAt = new Date().toISOString();

    const event: OperatorRoleUpdatedEvent = {
      eventId: globalThis.crypto.randomUUID(),
      eventName: 'OperatorRoleUpdated',
      occurredAt: this._updatedAt,
      userId: this.id,
      roles: this._roles,
      isActive: this._isActive,
      actorId,
    };
    this.recordEvent(event);

    return ok(undefined);
  }

  public linkSlackUser(slackUserId: string | null): Result<void> {
    const slackResult = normalizeSlackId(slackUserId);
    if (!slackResult.ok) return err(slackResult.error);

    this._slackUserId = slackResult.value;
    this._updatedAt = new Date().toISOString();
    return ok(undefined);
  }

  public toProps(): OperatorIdentityProps {
    return {
      id: this.id,
      email: this.email,
      displayName: this.displayName,
      roles: this._roles,
      slackUserId: this._slackUserId,
      isActive: this._isActive,
      createdAt: this.createdAt,
      updatedAt: this._updatedAt,
    };
  }
}
