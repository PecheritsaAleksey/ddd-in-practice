import { DomainEvent } from '../../../../common/DomainEvent';
import { Uuid } from '../../../../common/Uuid';

export class OrderAssigned implements DomainEvent {
  readonly type = 'OrderAssigned';

  constructor(public readonly orderId: Uuid) {}
}
