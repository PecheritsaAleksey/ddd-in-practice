import { Location } from './location';


export interface Order { 
  /**
   * Идентификатор
   */
  id: string;
  /**
   * Геолокация
   */
  location: Location;
}

