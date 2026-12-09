import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { Metadata } from '@grpc/grpc-js';
import { GeoServiceError } from '../../../core/application/errors/GeoServiceError';
import { Location } from '../../../core/domain/model/Location';
import { GeoAddress, GeoPort } from '../../../core/ports/GeoPort';
import { GeoClient } from './generated/geo';

export const GEO_GRPC_CLIENT = Symbol('GEO_GRPC_CLIENT');

@Injectable()
export class GeoGrpcAdapter implements GeoPort, OnModuleDestroy {
  constructor(@Inject(GEO_GRPC_CLIENT) private readonly client: GeoClient) {}

  getLocation(address: GeoAddress): Promise<Location> {
    return new Promise((resolve, reject) => {
      this.client.getGeolocation(
        { street: address.street },
        new Metadata(),
        { deadline: Date.now() + 3000 },
        (error, response) => {
          if (error) {
            reject(new GeoServiceError('Geo request failed', error));
            return;
          }
          if (!response?.location) {
            reject(new GeoServiceError('Geo returned no location'));
            return;
          }
          try {
            resolve(Location.create(response.location.x, response.location.y));
          } catch (cause) {
            reject(
              new GeoServiceError('Geo returned an invalid location', cause),
            );
          }
        },
      );
    });
  }

  onModuleDestroy(): void {
    this.client.close();
  }
}
