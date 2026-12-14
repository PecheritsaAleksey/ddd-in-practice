import { DomainEvent } from '../../../../common/DomainEvent';
import { Uuid } from '../../../../common/Uuid';

export class OrderCompleted implements DomainEvent {
  readonly type = 'OrderCompleted';

  constructor(public readonly orderId: Uuid) {}
}
