import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { Public } from './modules/authorization/auth.decorators.js';
import { RawResponse } from './common/http/api-contract.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @Public()
  @RawResponse()
  getHello(): string {
    return this.appService.getHello();
  }
}
