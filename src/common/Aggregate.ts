import { BaseEntity } from './BaseEntity';
import { DomainEvent } from './DomainEvent';

const pendingEvents = new WeakMap<object, DomainEvent[]>();

export abstract class Aggregate<TId> extends BaseEntity<TId> {
  constructor(public readonly id: TId) {
    super(id);
  }

  protected recordDomainEvent(event: DomainEvent): void {
    const events = pendingEvents.get(this) ?? [];
    events.push(event);
    pendingEvents.set(this, events);
  }

  public pullDomainEvents(): readonly DomainEvent[] {
    const events = pendingEvents.get(this) ?? [];
    pendingEvents.delete(this);
    return events;
  }
}
