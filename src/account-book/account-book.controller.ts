import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { AccountBookService } from './account-book.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('account-books')
@UseGuards(JwtAuthGuard)
export class AccountBookController {
  constructor(private readonly accountBookService: AccountBookService) {}

  // --- Book CRUD ---

  @Post()
  async create(@Req() req: Request, @Body() body: { name: string }) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.create(userId, body.name);
    return { code: 0, message: '创建成功', data };
  }

  @Get()
  async findAll(@Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.findAll(userId);
    return { code: 0, message: 'success', data };
  }

  @Get(':id')
  async findOne(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.findOne(id, userId);
    return { code: 0, message: 'success', data };
  }

  @Patch(':id')
  async update(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { name?: string },
  ) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.update(id, userId, body);
    return { code: 0, message: '更新成功', data };
  }

  @Post(':id/toggle-lock')
  async toggleLock(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.toggleLock(id, userId);
    return { code: 0, message: '操作成功', data };
  }

  @Delete(':id')
  async remove(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    await this.accountBookService.remove(id, userId);
    return { code: 0, message: '删除成功' };
  }

  // --- Records ---

  @Get(':id/records')
  async getRecords(
    @Param('id') id: number,
    @Req() req: Request,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('memberId') memberId?: number,
  ) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.getRecords(
      id,
      userId,
      startDate,
      endDate,
      memberId ? Number(memberId) : undefined,
    );
    return { code: 0, message: 'success', data };
  }

  @Post(':id/records')
  async createRecord(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: any,
  ) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.createRecord(id, userId, body);
    return { code: 0, message: '创建成功', data };
  }

  @Patch(':id/records/:recordId')
  async updateRecord(
    @Param('id') id: number,
    @Param('recordId') recordId: number,
    @Req() req: Request,
    @Body() body: any,
  ) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.updateRecord(
      id,
      recordId,
      userId,
      body,
    );
    return { code: 0, message: '更新成功', data };
  }

  @Delete(':id/records/:recordId')
  async deleteRecord(
    @Param('id') id: number,
    @Param('recordId') recordId: number,
    @Req() req: Request,
  ) {
    const userId = (req as any).user.id;
    await this.accountBookService.deleteRecord(id, recordId, userId);
    return { code: 0, message: '删除成功' };
  }

  // --- Products ---

  @Get(':id/products')
  async getProducts(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.getProducts(id, userId);
    return { code: 0, message: 'success', data };
  }

  @Post(':id/products')
  async createProduct(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { name: string; defaultPrice?: number },
  ) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.createProduct(id, userId, body);
    return { code: 0, message: '创建成功', data };
  }

  @Patch(':id/products/:productId')
  async updateProduct(
    @Param('id') id: number,
    @Param('productId') productId: number,
    @Req() req: Request,
    @Body() body: { name?: string; defaultPrice?: number },
  ) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.updateProduct(
      id,
      productId,
      userId,
      body,
    );
    return { code: 0, message: '更新成功', data };
  }

  @Delete(':id/products/:productId')
  async deleteProduct(
    @Param('id') id: number,
    @Param('productId') productId: number,
    @Req() req: Request,
  ) {
    const userId = (req as any).user.id;
    await this.accountBookService.deleteProduct(id, productId, userId);
    return { code: 0, message: '删除成功' };
  }

  // --- Members ---

  @Get(':id/members')
  async getMembers(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.getMembers(id, userId);
    return { code: 0, message: 'success', data };
  }

  @Post(':id/members')
  async createMember(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { name: string },
  ) {
    const userId = (req as any).user.id;
    const data = await this.accountBookService.createMember(id, userId, body);
    return { code: 0, message: '创建成功', data };
  }

  @Delete(':id/members/:memberId')
  async deleteMember(
    @Param('id') id: number,
    @Param('memberId') memberId: number,
    @Req() req: Request,
  ) {
    const userId = (req as any).user.id;
    await this.accountBookService.deleteMember(id, memberId, userId);
    return { code: 0, message: '删除成功' };
  }
}
