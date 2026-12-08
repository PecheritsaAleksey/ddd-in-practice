import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';


@Injectable()
export abstract class CompleteOrderApi {

  abstract completeOrder(courierId: string, orderId: string,  request: Request): void | Promise<void> | Observable<void>;

} 