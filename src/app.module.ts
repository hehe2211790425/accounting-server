import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import { ProvinceModule } from './province/province.module';
import { CalcBookModule } from './calc-book/calc-book.module';
import { AccountBookModule } from './account-book/account-book.module';
import { User } from './user/user.entity';
import { Province } from './province/province.entity';
import { CalcBook, CalcBookDetail } from './calc-book/calc-book.entity';
import {
  AccountBook,
  AccountProduct,
  AccountMember,
  AccountRecord,
} from './account-book/account-book.entity';
import * as path from 'path';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqljs',
      autoSave: true,
      location: path.join(__dirname, '..', 'data', 'accounting.db'),
      entities: [
        User,
        Province,
        CalcBook,
        CalcBookDetail,
        AccountBook,
        AccountProduct,
        AccountMember,
        AccountRecord,
      ],
      synchronize: true,
    }),
    AuthModule,
    UserModule,
    ProvinceModule,
    CalcBookModule,
    AccountBookModule,
  ],
})
export class AppModule {}
