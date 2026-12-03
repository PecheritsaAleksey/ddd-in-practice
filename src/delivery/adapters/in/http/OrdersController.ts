import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Logger,
  Post,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { Uuid } from '../../../../common/Uuid';
import { CreateOrderCommand } from '../../../core/application/commands/create-order/CreateOrderCommand';
import { CreateOrderHandler } from '../../../core/application/commands/create-order/CreateOrderHandler';
import { GetNotCompletedOrdersHandler } from '../../../core/application/queries/get-not-completed-orders/GetNotCompletedOrdersHandler';
import { GetNotCompletedOrdersQuery } from '../../../core/application/queries/get-not-completed-orders/GetNotCompletedOrdersQuery';
import { Volume } from '../../../core/domain/model/Volume';
import type { components } from './generated/openapi';

type NewOrder = components['schemas']['NewOrder'];
type CreateOrderResponse = components['schemas']['CreateOrderResponse'];
type OrderResponse = components['schemas']['Order'];

@Controller('api/v1/orders')
export class OrdersController {
  private readonly logger = new Logger(OrdersController.name);

  constructor(
    private readonly createOrder: CreateOrderHandler,
    private readonly getNotCompletedOrders: GetNotCompletedOrdersHandler,
  ) {}

  @Get('active')
  async getActive(): Promise<OrderResponse[]> {
    try {
      return await this.getNotCompletedOrders.execute(
        new GetNotCompletedOrdersQuery(),
      );
    } catch (error) {
      this.logger.error(
        'Failed to get active orders',
        error instanceof Error ? error.stack : undefined,
      );
      throw new HttpException(
        { code: 500, message: 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post()
  async create(@Body() body: unknown): Promise<CreateOrderResponse> {
    let command: CreateOrderCommand;
    let orderId: string;
    try {
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new Error('Order body is required');
      }
      const request = body as Partial<NewOrder>;
      if (
        !request.address ||
        typeof request.address !== 'object' ||
        Array.isArray(request.address)
      ) {
        throw new Error('address is required');
      }
      orderId = Uuid.create(request.id as string).toString();
      const volume = Volume.create(request.volume as number).value;
      const { country, city, street, house, apartment } = request.address;
      command = new CreateOrderCommand(
        orderId,
        country,
        city,
        street,
        house,
        apartment,
        volume,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid order';
      throw new HttpException({ code: 400, message }, HttpStatus.BAD_REQUEST);
    }

    try {
      await this.createOrder.execute(command);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      ) {
        throw new HttpException(
          { code: 409, message: 'Order already exists' },
          HttpStatus.CONFLICT,
        );
      }
      this.logger.error(
        'Failed to create order',
        error instanceof Error ? error.stack : undefined,
      );
      throw new HttpException(
        { code: 500, message: 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return { orderId };
  }
}
