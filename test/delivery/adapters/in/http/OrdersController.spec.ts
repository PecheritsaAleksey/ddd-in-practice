import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { QueryFailedError } from 'typeorm';
import { OrdersController } from '../../../../../src/delivery/adapters/in/http/OrdersController';
import { CreateOrderCommand } from '../../../../../src/delivery/core/application/commands/create-order/CreateOrderCommand';
import { CreateOrderHandler } from '../../../../../src/delivery/core/application/commands/create-order/CreateOrderHandler';
import { GetNotCompletedOrdersHandler } from '../../../../../src/delivery/core/application/queries/get-not-completed-orders/GetNotCompletedOrdersHandler';
import { GetNotCompletedOrdersQuery } from '../../../../../src/delivery/core/application/queries/get-not-completed-orders/GetNotCompletedOrdersQuery';

describe('POST /api/v1/orders', () => {
  let app: INestApplication;
  const execute = jest.fn();
  const getActive = jest.fn();
  const orderId = '550e8400-e29b-41d4-a716-446655440000';
  const body = {
    id: orderId,
    address: {
      country: 'Russia',
      city: 'Moscow',
      street: 'Street',
      house: '1',
      apartment: '2',
    },
    volume: 5,
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [
        { provide: CreateOrderHandler, useValue: { execute } },
        {
          provide: GetNotCompletedOrdersHandler,
          useValue: { execute: getActive },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  beforeEach(() => {
    execute.mockReset().mockResolvedValue(undefined);
    getActive.mockReset().mockResolvedValue([]);
  });
  afterAll(async () => app.close());

  it('returns active orders from the query handler', async () => {
    const orders = [{ id: orderId, location: { x: 2, y: 3 } }];
    getActive.mockResolvedValue(orders);
    await request(app.getHttpServer())
      .get('/api/v1/orders/active')
      .expect(200, orders);
    expect(getActive).toHaveBeenCalledWith(new GetNotCompletedOrdersQuery());
  });

  it('returns an empty array when there are no active orders', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/orders/active')
      .expect(200, []);
  });

  it('returns 500 if the active orders query fails', async () => {
    getActive.mockRejectedValue(new Error('database unavailable'));
    await request(app.getHttpServer())
      .get('/api/v1/orders/active')
      .expect(500, { code: 500, message: 'Internal server error' });
  });

  it('creates a command and returns the order id', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send(body)
      .expect(201, { orderId });
    expect(execute).toHaveBeenCalledWith(
      new CreateOrderCommand(
        orderId,
        'Russia',
        'Moscow',
        'Street',
        '1',
        '2',
        5,
      ),
    );
  });

  it.each([
    [{ ...body, id: 'invalid' }, 'UUID is invalid'],
    [{ ...body, address: null }, 'address is required'],
    [{ ...body, address: { ...body.address, city: ' ' } }, 'city is required'],
    [{ ...body, volume: 21 }, 'Volume must be integers between 0 and 20'],
  ])('returns 400 for invalid input', async (invalid, message) => {
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send(invalid)
      .expect(400, { code: 400, message });
    expect(execute).not.toHaveBeenCalled();
  });

  it('returns 409 when the order already exists', async () => {
    execute.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('duplicate'), { code: '23505' }),
      ),
    );
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send(body)
      .expect(409, { code: 409, message: 'Order already exists' });
  });

  it('returns 500 for an unexpected failure', async () => {
    execute.mockRejectedValue(new Error('database unavailable'));
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send(body)
      .expect(500, { code: 500, message: 'Internal server error' });
  });
});
