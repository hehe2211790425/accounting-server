import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CalcBook, CalcBookDetail } from './calc-book.entity';
import { CalcBookController } from './calc-book.controller';
import { CalcBookService } from './calc-book.service';
import { ProvinceModule } from '../province/province.module';

@Module({
  imports: [TypeOrmModule.forFeature([CalcBook, CalcBookDetail]), ProvinceModule],
  controllers: [CalcBookController],
  providers: [CalcBookService],
  exports: [CalcBookService],
})
export class CalcBookModule {}
