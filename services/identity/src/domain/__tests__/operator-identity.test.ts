import { describe, expect, it } from 'vitest';
import { OperatorIdentity } from '../entities/operator-identity.js';

describe('OperatorIdentity domain entity', () => {
  it('creates an active operator with normalized email and OperatorUserCreated event', () => {
    const res = OperatorIdentity.create({
      email: '  Alice@Cilqe.Local ',
      displayName: 'Alice Ops',
      roles: ['operator', 'operator'],
      slackUserId: ' U012345 ',
      actorId: 'usr-admin',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const user = res.value;
    expect(user.email).toBe('alice@cilqe.local');
    expect(user.roles).toEqual(['operator']);
    expect(user.slackUserId).toBe('U012345');
    expect(user.isActive).toBe(true);

    const events = user.pullDomainEvents();
    expect(events).toHaveLength(1);
    expect(events[0]?.eventName).toBe('OperatorUserCreated');
  });

  it('rejects invalid email, empty roles, and blank slackUserId', () => {
    const badEmail = OperatorIdentity.create({
      email: 'not-an-email',
      displayName: 'Bad',
      roles: ['viewer'],
    });
    expect(badEmail.ok).toBe(false);

    const emptyRoles = OperatorIdentity.create({
      email: 'ok@cilqe.local',
      displayName: 'No Roles',
      roles: [],
    });
    expect(emptyRoles.ok).toBe(false);

    const blankSlack = OperatorIdentity.create({
      email: 'ok@cilqe.local',
      displayName: 'Blank Slack',
      roles: ['viewer'],
      slackUserId: '   ',
    });
    expect(blankSlack.ok).toBe(false);
  });

  it('updates roles, deactivates, and links/unlinks slackUserId', () => {
    const created = OperatorIdentity.create({
      email: 'bob@cilqe.local',
      displayName: 'Bob',
      roles: ['viewer'],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const user = created.value;
    user.pullDomainEvents();

    const updateRes = user.updateRoles(['operator'], false, 'usr-admin');
    expect(updateRes.ok).toBe(true);
    expect(user.roles).toEqual(['operator']);
    expect(user.isActive).toBe(false);
    expect(user.pullDomainEvents()[0]?.eventName).toBe('OperatorRoleUpdated');

    const linkRes = user.linkSlackUser('U999');
    expect(linkRes.ok).toBe(true);
    expect(user.slackUserId).toBe('U999');

    const unlinkRes = user.linkSlackUser(null);
    expect(unlinkRes.ok).toBe(true);
    expect(user.slackUserId).toBeNull();
  });
});
