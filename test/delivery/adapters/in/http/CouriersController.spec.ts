import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { QueryFailedError } from 'typeorm';
import { CouriersController } from '../../../../../src/delivery/adapters/in/http/CouriersController';
import { CreateCourierCommand } from '../../../../../src/delivery/core/application/commands/create-courier/CreateCourierCommand';
import { CreateCourierHandler } from '../../../../../src/delivery/core/application/commands/create-courier/CreateCourierHandler';
import { MoveCourierHandler } from '../../../../../src/delivery/core/application/commands/move-courier/MoveCourierHandler';
import { MoveCourierCommand } from '../../../../../src/delivery/core/application/commands/move-courier/MoveCourierCommand';
import { CourierNotFoundError } from '../../../../../src/delivery/core/application/errors/CourierNotFoundError';
import { Location } from '../../../../../src/delivery/core/domain/model/Location';
import { CompleteOrderCommand } from '../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderCommand';
import { CompleteOrderHandler } from '../../../../../src/delivery/core/application/commands/complete-order/CompleteOrderHandler';
import { OrderNotFoundError } from '../../../../../src/delivery/core/application/errors/OrderNotFoundError';
import { OrderCompletionError } from '../../../../../src/delivery/core/domain/errors/OrderCompletionError';
import { GetAllCouriersHandler } from '../../../../../src/delivery/core/application/queries/get-all-couriers/GetAllCouriersHandler';
import { GetAllCouriersQuery } from '../../../../../src/delivery/core/application/queries/get-all-couriers/GetAllCouriersQuery';

describe('POST /api/v1/couriers', () => {
  let app: INestApplication;
  const execute = jest.fn();
  const move = jest.fn();
  const complete = jest.fn();
  const getAll = jest.fn();
  const courierId = '550e8400-e29b-41d4-a716-446655440000';
  const orderId = '550e8400-e29b-41d4-a716-446655440001';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CouriersController],
      providers: [
        { provide: CreateCourierHandler, useValue: { execute } },
        { provide: MoveCourierHandler, useValue: { execute: move } },
        { provide: CompleteOrderHandler, useValue: { execute: complete } },
        { provide: GetAllCouriersHandler, useValue: { execute: getAll } },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });
  beforeEach(() => {
    execute.mockReset().mockResolvedValue(courierId);
    move.mockReset().mockResolvedValue(undefined);
    complete.mockReset().mockResolvedValue(undefined);
    getAll.mockReset().mockResolvedValue([]);
  });
  afterAll(async () => app.close());

  it('returns all couriers from the query handler', async () => {
    const couriers = [
      { id: courierId, name: 'Anna', location: { x: 2, y: 3 } },
    ];
    getAll.mockResolvedValue(couriers);
    await request(app.getHttpServer())
      .get('/api/v1/couriers')
      .expect(200, couriers);
    expect(getAll).toHaveBeenCalledWith(new GetAllCouriersQuery());
  });

  it('returns an empty list when there are no couriers', async () => {
    await request(app.getHttpServer()).get('/api/v1/couriers').expect(200, []);
  });

  it('returns 500 if the courier query fails', async () => {
    getAll.mockRejectedValue(new Error('database unavailable'));
    await request(app.getHttpServer())
      .get('/api/v1/couriers')
      .expect(500, { code: 500, message: 'Internal server error' });
  });

  it('creates a courier and returns its id', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/couriers')
      .send({ name: 'Anna' })
      .expect(201, { courierId });
    expect(execute).toHaveBeenCalledWith(new CreateCourierCommand('Anna'));
  });

  it.each([{}, { name: '' }, { name: '  ' }, { name: null }, { name: 123 }])(
    'rejects invalid names',
    async (body) => {
      await request(app.getHttpServer())
        .post('/api/v1/couriers')
        .send(body)
        .expect(400, { code: 400, message: 'name is required' });
      expect(execute).not.toHaveBeenCalled();
    },
  );

  it('returns 409 for a database uniqueness conflict', async () => {
    execute.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('duplicate'), { code: '23505' }),
      ),
    );
    await request(app.getHttpServer())
      .post('/api/v1/couriers')
      .send({ name: 'Anna' })
      .expect(409, { code: 409, message: 'Courier already exists' });
  });

  it('returns 500 for an unexpected error', async () => {
    execute.mockRejectedValue(new Error('database unavailable'));
    await request(app.getHttpServer())
      .post('/api/v1/couriers')
      .send({ name: 'Anna' })
      .expect(500, { code: 500, message: 'Internal server error' });
  });

  it('moves a courier towards the given location', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/couriers/${courierId}/move`)
      .send({ x: 4, y: 5 })
      .expect(200, '');
    expect(move).toHaveBeenCalledWith(
      new MoveCourierCommand(courierId, Location.create(4, 5)),
    );
  });

  it.each([
    ['invalid', { x: 1, y: 1 }, 'UUID is invalid'],
    [
      courierId,
      { x: 0, y: 1 },
      'Coordinates must be integers between 1 and 10',
    ],
    [
      courierId,
      { x: 1, y: 11 },
      'Coordinates must be integers between 1 and 10',
    ],
    [
      courierId,
      { x: 1.5, y: 1 },
      'Coordinates must be integers between 1 and 10',
    ],
    [courierId, { x: 1 }, 'Coordinates must be integers between 1 and 10'],
  ])('rejects invalid move input', async (id, body, message) => {
    await request(app.getHttpServer())
      .post(`/api/v1/couriers/${id}/move`)
      .send(body)
      .expect(400, { code: 400, message });
    expect(move).not.toHaveBeenCalled();
  });

  it('returns a conflict if the courier does not exist', async () => {
    const error = new CourierNotFoundError(courierId);
    move.mockRejectedValue(error);
    await request(app.getHttpServer())
      .post(`/api/v1/couriers/${courierId}/move`)
      .send({ x: 2, y: 2 })
      .expect(409, { code: 409, message: error.message });
  });

  it('returns 500 for a failed move', async () => {
    move.mockRejectedValue(new Error('database unavailable'));
    await request(app.getHttpServer())
      .post(`/api/v1/couriers/${courierId}/move`)
      .send({ x: 2, y: 2 })
      .expect(500, { code: 500, message: 'Internal server error' });
  });

  it('completes the courier order and returns 200', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/couriers/${courierId}/orders/${orderId}/complete`)
      .expect(200, '');
    expect(complete).toHaveBeenCalledWith(
      new CompleteOrderCommand(courierId, orderId),
    );
  });

  it.each([
    ['invalid', orderId],
    [courierId, 'invalid'],
  ])('rejects invalid completion identifiers', async (courier, order) => {
    await request(app.getHttpServer())
      .post(`/api/v1/couriers/${courier}/orders/${order}/complete`)
      .expect(400, { code: 400, message: 'UUID is invalid' });
    expect(complete).not.toHaveBeenCalled();
  });

  it.each([
    new CourierNotFoundError(courierId),
    new OrderNotFoundError(orderId),
    new OrderCompletionError('Assignment not found for the given order id'),
    new OrderCompletionError('Courier is too far away'),
    new OrderCompletionError('Cannot change status from Created to Completed'),
  ])('returns a conflict for %s', async (error) => {
    complete.mockRejectedValue(error);
    await request(app.getHttpServer())
      .post(`/api/v1/couriers/${courierId}/orders/${orderId}/complete`)
      .expect(409, { code: 409, message: error.message });
  });

  it('returns 500 when completing fails unexpectedly', async () => {
    complete.mockRejectedValue(new Error('database unavailable'));
    await request(app.getHttpServer())
      .post(`/api/v1/couriers/${courierId}/orders/${orderId}/complete`)
      .expect(500, { code: 500, message: 'Internal server error' });
  });
});
