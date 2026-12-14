import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { postgresOptions } from './adapters/out/postgres/postgres.config';
import { Order } from './core/domain/model/order/Order';
import { Courier } from './core/domain/model/courier/Courier';
import { TypeOrmCourierRepository } from './adapters/out/postgres/TypeOrmCourierRepository';
import { TypeOrmUnitOfWork } from './adapters/out/postgres/TypeOrmUnitOfWork';
import { COURIER_REPOSITORY } from './core/ports/CourierRepository';
import { UNIT_OF_WORK } from './core/ports/UnitOfWork';
import { TypeOrmOrderRepository } from './adapters/out/postgres/TypeOrmOrderRepository';
import { ORDER_REPOSITORY } from './core/ports/OrderRepository';
import { OrderDistributionService } from './core/domain/services/OrderDistributionService';
import { GetAllCouriersHandler } from './core/application/queries/get-all-couriers/GetAllCouriersHandler';
import { GetNotCompletedOrdersHandler } from './core/application/queries/get-not-completed-orders/GetNotCompletedOrdersHandler';
import { CreateOrderHandler } from './core/application/commands/create-order/CreateOrderHandler';
import { CreateCourierHandler } from './core/application/commands/create-courier/CreateCourierHandler';
import { MoveCourierHandler } from './core/application/commands/move-courier/MoveCourierHandler';
import { AssignOrderHandler } from './core/application/commands/assign-order/AssignOrderHandler';
import { CompleteOrderHandler } from './core/application/commands/complete-order/CompleteOrderHandler';
import { OrdersController } from './adapters/in/http/OrdersController';
import { CouriersController } from './adapters/in/http/CouriersController';
import { AssignOrderJob } from './adapters/in/jobs/AssignOrderJob';
import { credentials } from '@grpc/grpc-js';
import { GeoClient } from './adapters/out/grpc/generated/geo';
import {
  GEO_GRPC_CLIENT,
  GeoGrpcAdapter,
} from './adapters/out/grpc/GeoGrpcAdapter';
import { GEO_PORT } from './core/ports/GeoPort';
import { Kafka } from 'kafkajs';
import {
  BASKET_KAFKA_CONSUMER,
  BasketEventsConsumer,
} from './adapters/in/kafka/BasketEventsConsumer';
import {
  KafkaOrderEventPublisher,
  ORDER_KAFKA_PRODUCER,
} from './adapters/out/kafka/KafkaOrderEventPublisher';
import { ORDER_EVENT_PUBLISHER } from './core/ports/OrderEventPublisher';
import { OrderAssignedHandler } from './core/application/events/OrderAssignedHandler';
import { OrderCompletedHandler } from './core/application/events/OrderCompletedHandler';
import { OrderEventsDispatcher } from './core/application/events/OrderEventsDispatcher';

@Module({
  controllers: [OrdersController, CouriersController],
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forRoot(postgresOptions),
    TypeOrmModule.forFeature([Order, Courier]),
  ],
  providers: [
    OrderDistributionService,
    GetAllCouriersHandler,
    GetNotCompletedOrdersHandler,
    CreateOrderHandler,
    CreateCourierHandler,
    MoveCourierHandler,
    AssignOrderHandler,
    AssignOrderJob,
    CompleteOrderHandler,
    {
      provide: BASKET_KAFKA_CONSUMER,
      useFactory: () =>
        new Kafka({
          clientId: 'delivery',
          brokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092')
            .split(',')
            .map((broker) => broker.trim()),
        }).consumer({
          groupId: process.env.KAFKA_GROUP_ID ?? 'delivery-basket',
        }),
    },
    BasketEventsConsumer,
    {
      provide: ORDER_KAFKA_PRODUCER,
      useFactory: () =>
        new Kafka({
          clientId: 'delivery',
          brokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092')
            .split(',')
            .map((broker) => broker.trim()),
        }).producer(),
    },
    { provide: ORDER_EVENT_PUBLISHER, useClass: KafkaOrderEventPublisher },
    OrderAssignedHandler,
    OrderCompletedHandler,
    OrderEventsDispatcher,
    {
      provide: GEO_GRPC_CLIENT,
      useFactory: () =>
        new GeoClient(
          process.env.GEO_GRPC_ADDRESS ?? 'localhost:5004',
          credentials.createInsecure(),
        ),
    },
    { provide: GEO_PORT, useClass: GeoGrpcAdapter },
    { provide: ORDER_REPOSITORY, useClass: TypeOrmOrderRepository },
    { provide: COURIER_REPOSITORY, useClass: TypeOrmCourierRepository },
    { provide: UNIT_OF_WORK, useClass: TypeOrmUnitOfWork },
  ],
})
export class DeliveryModule {}
