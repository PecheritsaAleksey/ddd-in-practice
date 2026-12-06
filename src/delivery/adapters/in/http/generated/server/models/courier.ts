import { Location } from './location';


export interface Courier { 
  /**
   * Идентификатор
   */
  id: string;
  /**
   * Имя
   */
  name: string;
  /**
   * Геолокация
   */
  location: Location;
}

