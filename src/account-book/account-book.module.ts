import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccountBook,
  AccountProduct,
  AccountMember,
  AccountRecord,
} from './account-book.entity';
import { AccountBookController } from './account-book.controller';
import { AccountBookService } from './account-book.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AccountBook,
      AccountProduct,
      AccountMember,
      AccountRecord,
    ]),
  ],
  controllers: [AccountBookController],
  providers: [AccountBookService],
})
export class AccountBookModule {}
