import type { CreateOrderApi } from './generated/server/api/CreateOrderApi';
import type { GetOrdersApi } from './generated/server/api/GetOrdersApi';

export interface OrdersApi extends CreateOrderApi, GetOrdersApi {}
