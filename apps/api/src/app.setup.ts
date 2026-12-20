import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

/**
 * Settings shared by the real server (main.ts) and the integration tests,
 * so tests run against exactly the same security headers, validation and
 * error format.
 */
export function configureApp(app: INestApplication): void {
  app.use(helmet()); // security headers (no sniffing, no framing, ...)
  app.use(cookieParser()); // reads the httpOnly JWT cookie
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip properties without decorators
      forbidNonWhitelisted: true, // ...and reject the request if any were sent
      transform: true, // turn plain JSON into DTO class instances
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
}
