import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { CreateOrderResponse, NewOrder,  } from '../models';


@Injectable()
export abstract class CreateOrderApi {

  abstract createOrder(newOrder: NewOrder,  request: Request): CreateOrderResponse | Promise<CreateOrderResponse> | Observable<CreateOrderResponse>;

} 