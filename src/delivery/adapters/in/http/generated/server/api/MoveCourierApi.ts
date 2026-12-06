import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Location,  } from '../models';


@Injectable()
export abstract class MoveCourierApi {

  abstract moveCourier(courierId: string, location: Location,  request: Request): void | Promise<void> | Observable<void>;

} 