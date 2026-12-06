import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { CreateCourierResponse, NewCourier,  } from '../models';


@Injectable()
export abstract class CreateCourierApi {

  abstract createCourier(newCourier: NewCourier,  request: Request): CreateCourierResponse | Promise<CreateCourierResponse> | Observable<CreateCourierResponse>;

} 