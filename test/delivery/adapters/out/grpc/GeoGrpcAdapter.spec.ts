import {
  Metadata,
  Server,
  ServerCredentials,
  credentials,
} from '@grpc/grpc-js';
import { GeoGrpcAdapter } from '../../../../../src/delivery/adapters/out/grpc/GeoGrpcAdapter';
import {
  GeoClient,
  GeoServer,
  GeoService,
} from '../../../../../src/delivery/adapters/out/grpc/generated/geo';
import { GeoServiceError } from '../../../../../src/delivery/core/application/errors/GeoServiceError';
import { Location } from '../../../../../src/delivery/core/domain/model/Location';

describe('GeoGrpcAdapter', () => {
  const address = {
    country: 'Россия',
    city: 'Красноярск',
    street: 'Серверная',
    house: '1',
    apartment: '2',
  };

  it('uses the generated client to call a gRPC server and maps its coordinates', async () => {
    const server = new Server();
    const received = jest.fn();
    const implementation: GeoServer = {
      getGeolocation: (call, callback) => {
        received(call.request);
        callback(null, { location: { x: 6, y: 6 } });
      },
    };
    server.addService(GeoService, implementation);
    const port = await new Promise<number>((resolve, reject) => {
      server.bindAsync(
        '127.0.0.1:0',
        ServerCredentials.createInsecure(),
        (error, assignedPort) =>
          error ? reject(error) : resolve(assignedPort),
      );
    });
    const adapter = new GeoGrpcAdapter(
      new GeoClient(`127.0.0.1:${port}`, credentials.createInsecure()),
    );
    try {
      const location = await adapter.getLocation(address);
      expect(location.equals(Location.create(6, 6))).toBe(true);
      expect(received).toHaveBeenCalledWith({ street: 'Серверная' });
    } finally {
      adapter.onModuleDestroy();
      await new Promise<void>((resolve, reject) =>
        server.tryShutdown((error) => (error ? reject(error) : resolve())),
      );
    }
  });

  it.each([
    [undefined, 'Geo returned no location'],
    [{ x: 0, y: 6 }, 'Geo returned an invalid location'],
    [{ x: 11, y: 6 }, 'Geo returned an invalid location'],
  ])('rejects invalid Geo responses', async (location, message) => {
    const client = {
      getGeolocation: jest.fn((_request, _metadata, _options, callback) =>
        callback(null, { location }),
      ),
      close: jest.fn(),
    };
    const adapter = new GeoGrpcAdapter(client as unknown as GeoClient);
    await expect(adapter.getLocation(address)).rejects.toThrow(message);
    expect(client.getGeolocation.mock.calls[0][1]).toBeInstanceOf(Metadata);
    expect(client.getGeolocation.mock.calls[0][2]).toEqual({
      deadline: expect.any(Number),
    });
    adapter.onModuleDestroy();
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it('wraps transport errors for the application', async () => {
    const failure = new Error('unavailable');
    const client = {
      getGeolocation: jest.fn((_request, _metadata, _options, callback) =>
        callback(failure),
      ),
      close: jest.fn(),
    };
    const adapter = new GeoGrpcAdapter(client as unknown as GeoClient);
    const error = await adapter
      .getLocation(address)
      .catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(GeoServiceError);
    expect(error).toMatchObject({
      message: 'Geo request failed',
      cause: failure,
    });
  });
});
