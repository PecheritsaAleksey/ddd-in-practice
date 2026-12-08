import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Order,  } from '../models';


@Injectable()
export abstract class GetOrdersApi {

  abstract getOrders( request: Request): Array<Order> | Promise<Array<Order>> | Observable<Array<Order>>;

} 