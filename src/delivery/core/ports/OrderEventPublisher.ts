import { Uuid } from '../../../common/Uuid';

export const ORDER_EVENT_PUBLISHER = Symbol('ORDER_EVENT_PUBLISHER');

export interface OrderEventPublisher {
  publishAssigned(orderId: Uuid): Promise<void>;
  publishCompleted(orderId: Uuid): Promise<void>;
}
