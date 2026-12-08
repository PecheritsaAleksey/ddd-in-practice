import type { CreateCourierApi } from './generated/server/api/CreateCourierApi';
import type { MoveCourierApi } from './generated/server/api/MoveCourierApi';
import type { CompleteOrderApi } from './generated/server/api/CompleteOrderApi';
import type { GetCouriersApi } from './generated/server/api/GetCouriersApi';

export interface CouriersApi
  extends CreateCourierApi, MoveCourierApi, CompleteOrderApi, GetCouriersApi {}
