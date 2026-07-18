import { Controller, Get } from '@nestjs/common';
import { ProvinceService } from './province.service';

@Controller('provinces')
export class ProvinceController {
  constructor(private readonly provinceService: ProvinceService) {}

  @Get()
  async getAll() {
    return {
      code: 0,
      message: 'success',
      data: await this.provinceService.getAll(),
    };
  }
}
