export interface DomainEvent {
  readonly eventId: string;
  readonly eventName: string;
  readonly occurredAt: string;
}

export abstract class ValueObject<TProps extends object> {
  protected readonly props: Readonly<TProps>;

  protected constructor(props: TProps) {
    this.props = Object.freeze({ ...props });
  }

  public equals(other?: ValueObject<TProps>): boolean {
    if (!other || other.constructor !== this.constructor) {
      return false;
    }
    return JSON.stringify(this.props) === JSON.stringify(other.props);
  }
}

export abstract class Entity<TId extends string> {
  public readonly id: TId;
  private readonly domainEvents: DomainEvent[] = [];

  protected constructor(id: TId) {
    this.id = id;
  }

  protected recordEvent(event: DomainEvent): void {
    this.domainEvents.push(event);
  }

  public pullDomainEvents(): readonly DomainEvent[] {
    const events = [...this.domainEvents];
    this.domainEvents.length = 0;
    return events;
  }
}
