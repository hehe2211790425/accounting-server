import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Query,
  Res,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { CalcBookService } from './calc-book.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';

@Controller('calc-books')
@UseGuards(JwtAuthGuard)
export class CalcBookController {
  constructor(private readonly calcBookService: CalcBookService) {}

  @Post()
  async create(
    @Req() req: Request,
    @Body() body: { name?: string },
  ) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.create(userId, body.name);
    return { code: 0, message: '创建成功', data };
  }

  @Get()
  async findAll(@Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.findAll(userId);
    return { code: 0, message: 'success', data };
  }

  @Get('external-match')
  async externalMatch(
    @Req() req: Request,
    @Query('sourceBookId') sourceBookId: number,
  ) {
    return { code: 0, message: 'Please use POST /api/calc-books/external-match with file upload' };
  }

  @Post('external-match')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: path.join(__dirname, '..', '..', 'uploads'),
        filename: (_req, file, cb) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, uniqueSuffix + '-' + file.originalname);
        },
      }),
    }),
  )
  async handleExternalMatch(
    @Req() req: Request,
    @UploadedFile() file: Express.Multer.File,
    @Body('sourceBookId') sourceBookId: number,
  ) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.externalMatch(
      file,
      Number(sourceBookId),
      userId,
    );

    if (data.downloadUrl) {
      const fileName = path.basename(data.downloadUrl);
      data.downloadUrl = `/calc-books/download/${fileName}`;
    }

    return { code: 0, message: '匹配完成', data };
  }

  @Get('download/:filename')
  async downloadFile(@Param('filename') filename: string, @Res() res: Response) {
    const filePath = path.join(__dirname, '..', '..', 'uploads', filename);
    if (fs.existsSync(filePath)) {
      res.download(filePath);
    } else {
      res.status(404).json({ code: 1, message: '文件不存在' });
    }
  }

  @Get(':id')
  async findOne(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.findOne(id, userId);
    return { code: 0, message: 'success', data };
  }

  @Patch(':id')
  async update(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { name?: string },
  ) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.update(id, userId, body);
    return { code: 0, message: '更新成功', data };
  }

  @Post(':id/toggle-lock')
  async toggleLock(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.toggleLock(id, userId);
    return { code: 0, message: '操作成功', data };
  }

  @Delete(':id')
  async remove(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    await this.calcBookService.remove(id, userId);
    return { code: 0, message: '删除成功' };
  }

  @Get(':id/details')
  async getDetails(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.getDetails(id, userId);
    return { code: 0, message: 'success', data };
  }

  @Patch(':id/details/:detailId')
  async updateDetail(
    @Param('id') id: number,
    @Param('detailId') detailId: number,
    @Req() req: Request,
    @Body() body: any,
  ) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.updateDetail(id, detailId, userId, body);
    return { code: 0, message: '更新成功', data };
  }

  @Patch(':id/details')
  async batchUpdateDetails(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { details: any[] },
  ) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.batchUpdateDetails(id, userId, body.details || []);
    return { code: 0, message: '批量更新成功', data };
  }

  @Patch(':id/details/reorder')
  async reorderDetails(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { orders: { detailId: number; sortOrder: number }[] },
  ) {
    const userId = (req as any).user.id;
    const details = body.orders.map((o) => ({
      provinceId: o.detailId,
      sortOrder: o.sortOrder,
    }));
    const data = await this.calcBookService.batchUpdateDetails(id, userId, details);
    return { code: 0, message: '排序更新成功', data };
  }

  @Post(':id/reset-quantity')
  async resetQuantity(@Param('id') id: number, @Req() req: Request) {
    const userId = (req as any).user.id;
    await this.calcBookService.resetQuantity(id, userId);
    return { code: 0, message: '重置成功' };
  }

  @Post(':id/import-excel')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: path.join(__dirname, '..', '..', 'uploads'),
        filename: (_req, file, cb) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, uniqueSuffix + '-' + file.originalname);
        },
      }),
    }),
  )
  async importExcel(
    @Param('id') id: number,
    @Req() req: Request,
    @UploadedFile() file: Express.Multer.File,
    @Body('weightSpec') weightSpec: string,
  ) {
    const userId = (req as any).user.id;
    if (!file) {
      return { code: 1, message: '请上传文件' };
    }
    const data = await this.calcBookService.importFromExcel(
      id,
      file,
      weightSpec || '3kg',
      userId,
    );
    return { code: 0, message: '导入成功', data };
  }

  @Post(':id/import-ocr')
  async importOcr(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { mappings: { provinceName: string; price: number }[]; weightSpec?: string },
  ) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.importFromOcr(id, userId, body.weightSpec || '3kg', body.mappings || []);
    return { code: 0, message: '导入成功', data };
  }

  @Post(':id/import-parsed')
  async importParsed(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { mappings: { provinceName: string; price3kg?: number; price5kg?: number; price10kg?: number }[] },
  ) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.importParsed(id, userId, body.mappings || []);
    return { code: 0, message: '导入成功', data };
  }

  @Post(':id/parse-price-file')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: path.join(__dirname, '..', '..', 'uploads'),
        filename: (_req, file, cb) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, uniqueSuffix + '-' + file.originalname);
        },
      }),
    }),
  )
  async parsePriceFile(
    @Param('id') id: number,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      return { code: 1, message: '请上传文件' };
    }
    const data = await this.calcBookService.parsePriceFile(file);
    return { code: 0, data };
  }

  @Post(':id/lock-prices')
  async lockPrices(
    @Param('id') id: number,
    @Req() req: Request,
    @Body() body: { column: string; locked: boolean },
  ) {
    const userId = (req as any).user.id;
    const data = await this.calcBookService.lockPrices(id, userId, body.column, body.locked);
    return { code: 0, message: '操作成功', data };
  }
}
