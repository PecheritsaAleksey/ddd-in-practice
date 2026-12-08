import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Courier,  } from '../models';


@Injectable()
export abstract class GetCouriersApi {

  abstract getCouriers( request: Request): Array<Courier> | Promise<Array<Courier>> | Observable<Array<Courier>>;

} 