import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { Order } from '../../src/delivery/core/domain/model/order/Order';
import { Courier } from '../../src/delivery/core/domain/model/courier/Courier';
import { DeliveryModule } from '../../src/delivery/delivery.module';
import { OrderDistributionService } from '../../src/delivery/core/domain/services/OrderDistributionService';
import { GetAllCouriersHandler } from '../../src/delivery/core/application/queries/get-all-couriers/GetAllCouriersHandler';
import { GetNotCompletedOrdersHandler } from '../../src/delivery/core/application/queries/get-not-completed-orders/GetNotCompletedOrdersHandler';
import { CreateOrderHandler } from '../../src/delivery/core/application/commands/create-order/CreateOrderHandler';
import { CreateCourierHandler } from '../../src/delivery/core/application/commands/create-courier/CreateCourierHandler';
import { MoveCourierHandler } from '../../src/delivery/core/application/commands/move-courier/MoveCourierHandler';
import { AssignOrderHandler } from '../../src/delivery/core/application/commands/assign-order/AssignOrderHandler';
import { CompleteOrderHandler } from '../../src/delivery/core/application/commands/complete-order/CompleteOrderHandler';
import { GEO_PORT } from '../../src/delivery/core/ports/GeoPort';
import { GeoGrpcAdapter } from '../../src/delivery/adapters/out/grpc/GeoGrpcAdapter';
import { ORDER_EVENT_PUBLISHER } from '../../src/delivery/core/ports/OrderEventPublisher';
import { KafkaOrderEventPublisher } from '../../src/delivery/adapters/out/kafka/KafkaOrderEventPublisher';
import { OrderAssignedHandler } from '../../src/delivery/core/application/events/OrderAssignedHandler';
import { OrderCompletedHandler } from '../../src/delivery/core/application/events/OrderCompletedHandler';

describe('DeliveryModule', () => {
  it('provides OrderDistributionService through Nest dependency injection', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [DeliveryModule],
    })
      .overrideProvider(getDataSourceToken())
      .useValue({ manager: {}, isInitialized: false })
      .overrideProvider(getRepositoryToken(Order))
      .useValue({})
      .overrideProvider(getRepositoryToken(Courier))
      .useValue({})
      .compile();

    expect(moduleRef.get(OrderDistributionService)).toBeInstanceOf(
      OrderDistributionService,
    );
    expect(moduleRef.get(GetAllCouriersHandler)).toBeInstanceOf(
      GetAllCouriersHandler,
    );
    expect(moduleRef.get(GetNotCompletedOrdersHandler)).toBeInstanceOf(
      GetNotCompletedOrdersHandler,
    );
    expect(moduleRef.get(CreateOrderHandler)).toBeInstanceOf(
      CreateOrderHandler,
    );
    expect(moduleRef.get(CreateCourierHandler)).toBeInstanceOf(
      CreateCourierHandler,
    );
    expect(moduleRef.get(MoveCourierHandler)).toBeInstanceOf(
      MoveCourierHandler,
    );
    expect(moduleRef.get(AssignOrderHandler)).toBeInstanceOf(
      AssignOrderHandler,
    );
    expect(moduleRef.get(CompleteOrderHandler)).toBeInstanceOf(
      CompleteOrderHandler,
    );
    expect(moduleRef.get(GEO_PORT)).toBeInstanceOf(GeoGrpcAdapter);
    expect(moduleRef.get(ORDER_EVENT_PUBLISHER)).toBeInstanceOf(
      KafkaOrderEventPublisher,
    );
    expect(moduleRef.get(OrderAssignedHandler)).toBeInstanceOf(
      OrderAssignedHandler,
    );
    expect(moduleRef.get(OrderCompletedHandler)).toBeInstanceOf(
      OrderCompletedHandler,
    );
    await moduleRef.close();
  });
});
