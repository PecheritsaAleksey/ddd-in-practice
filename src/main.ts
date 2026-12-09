import { NestFactory } from '@nestjs/core';
import { DeliveryModule } from './delivery/delivery.module';

async function bootstrap() {
  const app = await NestFactory.create(DeliveryModule);
  app.enableShutdownHooks();
  await app.listen(3000);
}
bootstrap();
