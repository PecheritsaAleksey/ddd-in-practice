import { Address } from './address';


export interface NewOrder { 
  /**
   * Идентификатор
   */
  id: string;
  /**
   * Адрес
   */
  address: Address;
  /**
   * Объем
   */
  volume: number;
}

