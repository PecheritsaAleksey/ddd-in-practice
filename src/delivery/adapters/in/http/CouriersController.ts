import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  Param,
  Post,
} from '@nestjs/common';
import { CourierAlreadyExistsError } from '../../../core/application/errors/CourierAlreadyExistsError';
import { Uuid } from '../../../../common/Uuid';
import { CreateCourierCommand } from '../../../core/application/commands/create-courier/CreateCourierCommand';
import { CreateCourierHandler } from '../../../core/application/commands/create-courier/CreateCourierHandler';
import { MoveCourierCommand } from '../../../core/application/commands/move-courier/MoveCourierCommand';
import { MoveCourierHandler } from '../../../core/application/commands/move-courier/MoveCourierHandler';
import { CompleteOrderCommand } from '../../../core/application/commands/complete-order/CompleteOrderCommand';
import { CompleteOrderHandler } from '../../../core/application/commands/complete-order/CompleteOrderHandler';
import { CourierNotFoundError } from '../../../core/application/errors/CourierNotFoundError';
import { OrderNotFoundError } from '../../../core/application/errors/OrderNotFoundError';
import { OrderCompletionError } from '../../../core/domain/errors/OrderCompletionError';
import { GetAllCouriersHandler } from '../../../core/application/queries/get-all-couriers/GetAllCouriersHandler';
import { GetAllCouriersQuery } from '../../../core/application/queries/get-all-couriers/GetAllCouriersQuery';
import { Location } from '../../../core/domain/model/Location';
import type {
  NewCourier,
  CreateCourierResponse,
  Courier as CourierResponse,
  Location as LocationDto,
} from './generated/server/models';
import type { CouriersApi } from './CouriersApi';

@Controller('api/v1/couriers')
export class CouriersController implements CouriersApi {
  private readonly logger = new Logger(CouriersController.name);

  constructor(
    private readonly createCourierHandler: CreateCourierHandler,
    private readonly moveCourierHandler: MoveCourierHandler,
    private readonly completeOrderHandler: CompleteOrderHandler,
    private readonly getAllCouriers: GetAllCouriersHandler,
  ) {}

  @Get()
  async getCouriers(): Promise<CourierResponse[]> {
    try {
      return await this.getAllCouriers.execute(new GetAllCouriersQuery());
    } catch (error) {
      this.logger.error(
        'Failed to get couriers',
        error instanceof Error ? error.stack : undefined,
      );
      throw new HttpException(
        { code: 500, message: 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post()
  async createCourier(@Body() body: unknown): Promise<CreateCourierResponse> {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new HttpException(
        { code: 400, message: 'Courier body is required' },
        HttpStatus.BAD_REQUEST,
      );
    }
    const { name } = body as Partial<NewCourier>;
    if (typeof name !== 'string' || name.trim() === '') {
      throw new HttpException(
        { code: 400, message: 'name is required' },
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const courierId = await this.createCourierHandler.execute(
        new CreateCourierCommand(name),
      );
      return { courierId };
    } catch (error) {
      if (error instanceof CourierAlreadyExistsError) {
        throw new HttpException(
          { code: 409, message: 'Courier already exists' },
          HttpStatus.CONFLICT,
        );
      }
      this.logger.error(
        'Failed to create courier',
        error instanceof Error ? error.stack : undefined,
      );
      throw new HttpException(
        { code: 500, message: 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post(':courierId/move')
  @HttpCode(HttpStatus.OK)
  async moveCourier(
    @Param('courierId') courierId: string,
    @Body() body: unknown,
  ): Promise<void> {
    let command: MoveCourierCommand;
    try {
      const id = Uuid.create(courierId).toString();
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new Error('Location body is required');
      }
      const location = body as Partial<LocationDto>;
      command = new MoveCourierCommand(
        id,
        Location.create(location.x as number, location.y as number),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Invalid request';
      throw new HttpException({ code: 400, message }, HttpStatus.BAD_REQUEST);
    }

    try {
      await this.moveCourierHandler.execute(command);
    } catch (error) {
      if (error instanceof CourierNotFoundError) {
        throw new HttpException(
          { code: 409, message: error.message },
          HttpStatus.CONFLICT,
        );
      }
      this.logger.error(
        'Failed to move courier',
        error instanceof Error ? error.stack : undefined,
      );
      throw new HttpException(
        { code: 500, message: 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post(':courierId/orders/:orderId/complete')
  @HttpCode(HttpStatus.OK)
  async completeOrder(
    @Param('courierId') courierId: string,
    @Param('orderId') orderId: string,
  ): Promise<void> {
    let command: CompleteOrderCommand;
    try {
      command = new CompleteOrderCommand(
        Uuid.create(courierId).toString(),
        Uuid.create(orderId).toString(),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Invalid request';
      throw new HttpException({ code: 400, message }, HttpStatus.BAD_REQUEST);
    }

    try {
      await this.completeOrderHandler.execute(command);
    } catch (error) {
      if (
        error instanceof CourierNotFoundError ||
        error instanceof OrderNotFoundError ||
        error instanceof OrderCompletionError
      ) {
        throw new HttpException(
          { code: 409, message: error.message },
          HttpStatus.CONFLICT,
        );
      }
      this.logger.error(
        'Failed to complete order',
        error instanceof Error ? error.stack : undefined,
      );
      throw new HttpException(
        { code: 500, message: 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
