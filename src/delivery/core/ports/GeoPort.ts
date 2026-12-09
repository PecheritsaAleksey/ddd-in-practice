import { Location } from '../domain/model/Location';

export const GEO_PORT = Symbol('GEO_PORT');

export interface GeoAddress {
  readonly country: string;
  readonly city: string;
  readonly street: string;
  readonly house: string;
  readonly apartment: string;
}

export interface GeoPort {
  getLocation(address: GeoAddress): Promise<Location>;
}
