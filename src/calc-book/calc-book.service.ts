import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as XLSX from 'xlsx';
import * as path from 'path';
import * as fs from 'fs';
import { CalcBook, CalcBookDetail } from './calc-book.entity';
import { ProvinceService } from '../province/province.service';

@Injectable()
export class CalcBookService {
  constructor(
    @InjectRepository(CalcBook)
    private readonly bookRepository: Repository<CalcBook>,
    @InjectRepository(CalcBookDetail)
    private readonly detailRepository: Repository<CalcBookDetail>,
    private readonly provinceService: ProvinceService,
  ) {}

  private getPriceColumn(weightSpec: string): keyof CalcBookDetail {
    switch (weightSpec) {
      case '5kg':
        return 'price5kg';
      case '10kg':
        return 'price10kg';
      default:
        return 'price3kg';
    }
  }

  async create(userId: number, name?: string) {
    const count = await this.bookRepository.count({ where: { userId } });
    const bookName = name || `算账表${count + 1}`;

    const book = this.bookRepository.create({
      name: bookName,
      userId,
    });
    const savedBook = await this.bookRepository.save(book);

    // Create 31 province detail records with sortOrder from province
    const provinces = await this.provinceService.getAll();
    const details = provinces.map((p) =>
      this.detailRepository.create({
        bookId: savedBook.id,
        provinceId: p.id,
        sortOrder: p.sortOrder,
        quantity3kg: 0,
        quantity5kg: 0,
        quantity10kg: 0,
        price3kg: null,
        price5kg: null,
        price10kg: null,
      }),
    );
    await this.detailRepository.insert(details);

    return savedBook;
  }

  async findAll(userId: number) {
    return this.bookRepository.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
    });
  }

  async findOne(id: number, userId: number) {
    const book = await this.bookRepository.findOne({ where: { id, userId } });
    if (!book) {
      throw new NotFoundException('算账表不存在');
    }
    return book;
  }

  async update(id: number, userId: number, dto: { name?: string }) {
    const book = await this.findOne(id, userId);
    if (book.isLocked) throw new BadRequestException('算账表已锁定，无法重命名');
    if (dto.name !== undefined) {
      book.name = dto.name;
    }
    return this.bookRepository.save(book);
  }

  async toggleLock(id: number, userId: number) {
    const book = await this.findOne(id, userId);
    book.isLocked = !book.isLocked;
    return this.bookRepository.save(book);
  }

  async remove(id: number, userId: number) {
    const book = await this.findOne(id, userId);
    if (book.isLocked) throw new BadRequestException('算账表已锁定，无法删除');
    await this.detailRepository.delete({ bookId: book.id });
    await this.bookRepository.remove(book);
  }

  async getDetails(bookId: number, userId: number) {
    const book = await this.findOne(bookId, userId);
    const details = await this.detailRepository.find({
      where: { bookId: book.id },
      order: { sortOrder: 'ASC' },
    });
    const provinces = await this.provinceService.getAll();
    const provinceMap = new Map(provinces.map((p) => [p.id, p]));

    return details.map((d) => {
      const province = provinceMap.get(d.provinceId);
      const subTotal3kg = Math.round((Number(d.quantity3kg) || 0) * (Number(d.price3kg) || 0) * 100) / 100;
      const subTotal5kg = Math.round((Number(d.quantity5kg) || 0) * (Number(d.price5kg) || 0) * 100) / 100;
      const subTotal10kg = Math.round((Number(d.quantity10kg) || 0) * (Number(d.price10kg) || 0) * 100) / 100;
      const totalPrice = Math.round((subTotal3kg + subTotal5kg + subTotal10kg) * 100) / 100;

      return {
        id: d.id,
        bookId: d.bookId,
        provinceId: d.provinceId,
        provinceName: province ? province.name : '未知',
        sortOrder: d.sortOrder,
        quantity3kg: d.quantity3kg,
        quantity5kg: d.quantity5kg,
        quantity10kg: d.quantity10kg,
        price3kg: d.price3kg,
        price5kg: d.price5kg,
        price10kg: d.price10kg,
        subTotal3kg,
        subTotal5kg,
        subTotal10kg,
        totalPrice,
      };
    });
  }

  async updateDetail(
    bookId: number,
    detailId: number,
    userId: number,
    dto: any,
  ) {
    await this.findOne(bookId, userId);
    const detail = await this.detailRepository.findOne({
      where: { id: detailId, bookId },
    });
    if (!detail) {
      throw new NotFoundException('明细不存在');
    }

    if (dto.quantity3kg !== undefined) detail.quantity3kg = dto.quantity3kg;
    if (dto.quantity5kg !== undefined) detail.quantity5kg = dto.quantity5kg;
    if (dto.quantity10kg !== undefined) detail.quantity10kg = dto.quantity10kg;
    if (dto.price3kg !== undefined) detail.price3kg = dto.price3kg;
    if (dto.price5kg !== undefined) detail.price5kg = dto.price5kg;
    if (dto.price10kg !== undefined) detail.price10kg = dto.price10kg;
    if (dto.sortOrder !== undefined) detail.sortOrder = dto.sortOrder;

    return this.detailRepository.save(detail);
  }

  async batchUpdateDetails(bookId: number, userId: number, details: any[]) {
    await this.findOne(bookId, userId);

    for (const item of details) {
      const existing = await this.detailRepository.findOne({
        where: { bookId, provinceId: item.provinceId },
      });
      if (existing) {
        if (item.quantity3kg !== undefined) existing.quantity3kg = item.quantity3kg;
        if (item.quantity5kg !== undefined) existing.quantity5kg = item.quantity5kg;
        if (item.quantity10kg !== undefined) existing.quantity10kg = item.quantity10kg;
        if (item.price3kg !== undefined) existing.price3kg = item.price3kg;
        if (item.price5kg !== undefined) existing.price5kg = item.price5kg;
        if (item.price10kg !== undefined) existing.price10kg = item.price10kg;
        if (item.sortOrder !== undefined) existing.sortOrder = item.sortOrder;
        await this.detailRepository.save(existing);
      }
    }

    return this.getDetails(bookId, userId);
  }

  async resetQuantity(bookId: number, userId: number) {
    await this.findOne(bookId, userId);
    await this.detailRepository.update(
      { bookId },
      { quantity3kg: 0, quantity5kg: 0, quantity10kg: 0 },
    );
  }

  async importFromExcel(
    bookId: number,
    file: Express.Multer.File,
    weightSpec: string,
    userId: number,
  ) {
    const book = await this.findOne(bookId, userId);
    if (!file) {
      throw new BadRequestException('请上传文件');
    }

    const workbook = XLSX.readFile(file.path);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows: any[] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    if (rows.length < 2) {
      throw new BadRequestException('Excel文件为空');
    }

    const headerRow = rows[0] as string[];
    // Find province column and the first numeric column as price
    let provinceColIndex = -1;
    let priceColIndex = -1;

    for (let i = 0; i < headerRow.length; i++) {
      const h = String(headerRow[i] || '').toLowerCase().trim();
      if (h.includes('省') || h === '省份' || h === '地区' || h === '目的地') {
        provinceColIndex = i;
      }
    }

    // If no explicit province column, find first string-ish column
    if (provinceColIndex === -1) {
      for (let i = 0; i < headerRow.length; i++) {
        const v = headerRow[i];
        if (typeof v === 'string' && !v.match(/^\d/) && !v.toLowerCase().includes('价格') && !v.toLowerCase().includes('price')) {
          provinceColIndex = i;
          break;
        }
      }
    }

    // Find price column - first column with "价格" or numeric header
    for (let i = 0; i < headerRow.length; i++) {
      const h = String(headerRow[i] || '').toLowerCase().trim();
      if (h.includes('价格') || h.includes('price') || h.includes('单价') || h.includes('元') || h.includes(weightSpec)) {
        priceColIndex = i;
        break;
      }
    }

    // If no explicit price column, find the second numeric column
    if (priceColIndex === -1) {
      for (let i = 0; i < headerRow.length; i++) {
        if (i !== provinceColIndex && !isNaN(Number(headerRow[i]))) {
          priceColIndex = i;
          break;
        }
      }
    }

    if (provinceColIndex === -1) {
      throw new BadRequestException('未找到省份列');
    }
    if (priceColIndex === -1) {
      throw new BadRequestException('未找到价格列');
    }

    const provinces = await this.provinceService.getAll();
    const provinceNameMap = new Map(provinces.map((p) => [p.name, p.id]));
    const priceColumn = this.getPriceColumn(weightSpec) as string;

    const matchResults: any[] = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[provinceColIndex]) continue;

      const rawName = String(row[provinceColIndex]).trim();
      const rawPrice = parseFloat(row[priceColIndex]);
      if (isNaN(rawPrice)) continue;

      // Try to match province name
      let matchedProvinceId: number | null = null;
      let matchedProvinceName = '';

      // Exact match
      if (provinceNameMap.has(rawName)) {
        matchedProvinceId = provinceNameMap.get(rawName)!;
        matchedProvinceName = rawName;
      } else {
        // Fuzzy match - check if province name contains the raw name or vice versa
        for (const p of provinces) {
          if (p.name.includes(rawName) || rawName.includes(p.name) || p.shortName === rawName) {
            matchedProvinceId = p.id;
            matchedProvinceName = p.name;
            break;
          }
        }
      }

      matchResults.push({
        row: i + 1,
        rawName,
        rawPrice,
        matched: !!matchedProvinceId,
        provinceName: matchedProvinceName || rawName,
      });

      if (matchedProvinceId) {
        const detail = await this.detailRepository.findOne({
          where: { bookId: book.id, provinceId: matchedProvinceId },
        });
        if (detail) {
          (detail as any)[priceColumn] = rawPrice;
          await this.detailRepository.save(detail);
        }
      }
    }

    // Clean up uploaded file
    try {
      fs.unlinkSync(file.path);
    } catch {}

    return { matchResults };
  }

  async importFromOcr(
    bookId: number,
    userId: number,
    weightSpec: string,
    mappings: { provinceName: string; price: number }[],
  ) {
    const book = await this.findOne(bookId, userId);
    const provinces = await this.provinceService.getAll();
    const provinceNameMap = new Map(provinces.map((p) => [p.name, p.id]));
    const priceColumn = this.getPriceColumn(weightSpec) as string;

    const results: any[] = [];

    for (const item of mappings) {
      let matchedProvinceId: number | null = null;
      let matchedName = item.provinceName;

      if (provinceNameMap.has(item.provinceName)) {
        matchedProvinceId = provinceNameMap.get(item.provinceName)!;
      } else {
        for (const p of provinces) {
          if (
            p.name.includes(item.provinceName) ||
            item.provinceName.includes(p.name) ||
            p.shortName === item.provinceName
          ) {
            matchedProvinceId = p.id;
            matchedName = p.name;
            break;
          }
        }
      }

      results.push({
        provinceName: item.provinceName,
        price: item.price,
        matched: !!matchedProvinceId,
      });

      if (matchedProvinceId) {
        const detail = await this.detailRepository.findOne({
          where: { bookId: book.id, provinceId: matchedProvinceId },
        });
        if (detail) {
          (detail as any)[priceColumn] = item.price;
          await this.detailRepository.save(detail);
        }
      }
    }

    return { results };
  }

  async parsePriceFile(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('请上传文件');
    }

    const workbook = XLSX.readFile(file.path);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const allRows: any[] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    if (allRows.length < 2) {
      try { fs.unlinkSync(file.path); } catch {}
      throw new BadRequestException('文件为空或无数据行');
    }

    // ── 智能定位表头行 ──
    // 向前扫描，找到第一行看起来像表头的（含多个关键字列）
    let headerRowIdx = -1;
    let headerRow: string[] = [];
    for (let r = 0; r < Math.min(allRows.length, 10); r++) {
      const row = allRows[r];
      if (!row || !Array.isArray(row) || row.length < 2) continue;
      // 至少有一个单元格含中文关键字（省/单价/重量/kg 等）
      const cells = row.map((c: any) => String(c || '').trim());
      const hasProvince = cells.some((c: string) =>
        c.includes('省') || c.includes('地区') || c.includes('目的地'),
      );
      const hasPrice = cells.some((c: string) =>
        c.toLowerCase().includes('kg') || c.includes('公斤') || c.includes('价格') || c.includes('单价'),
      );
      if (hasProvince || hasPrice) {
        headerRowIdx = r;
        headerRow = row as string[];
        break;
      }
    }

    if (headerRowIdx === -1) {
      // 回退：取行数最多的那一行作为表头
      let maxLen = 0;
      for (let r = 0; r < Math.min(allRows.length, 10); r++) {
        if (Array.isArray(allRows[r]) && allRows[r].length > maxLen) {
          maxLen = allRows[r].length;
          headerRowIdx = r;
          headerRow = allRows[r] as string[];
        }
      }
    }

    if (headerRowIdx === -1 || headerRow.length === 0) {
      try { fs.unlinkSync(file.path); } catch {}
      throw new BadRequestException('无法识别表头');
    }

    // ── 1. 定位省份列 ──
    let provinceColIndex = -1;
    for (let i = 0; i < headerRow.length; i++) {
      const h = String(headerRow[i] || '').toLowerCase().trim();
      if (h.includes('省') || h.includes('地区') || h.includes('目的地')) {
        provinceColIndex = i;
        break;
      }
    }

    // 回退：第一个看起来像字符串的列（非纯数字、非价格关键词）
    if (provinceColIndex === -1) {
      for (let i = 0; i < headerRow.length; i++) {
        const v = String(headerRow[i] || '').trim();
        if (v && !/^\d/.test(v) && !v.toLowerCase().includes('kg') && !v.includes('公斤') && !v.includes('备注')) {
          provinceColIndex = i;
          break;
        }
      }
    }

    // 末次回退：找数据行中第一个看起来像省份名的列
    if (provinceColIndex === -1) {
      // 扫描数据行，找列中含"江西/广东/北京"等省名的列
      for (let r = headerRowIdx + 1; r < allRows.length; r++) {
        const row = allRows[r];
        if (!row || !Array.isArray(row)) continue;
        for (let c = 0; c < row.length; c++) {
          const cell = String(row[c] || '').trim();
          if (/^(江西|广东|湖北|湖南|安徽|上海|江苏|浙江|福建|北京|河南|山东|山西|天津|河北|广西|海南|贵州|陕西|四川|重庆|云南|辽宁|黑龙江|吉林|宁夏|甘肃|内蒙古|新疆|青海|西藏)$/.test(cell)) {
            provinceColIndex = c;
            break;
          }
        }
        if (provinceColIndex !== -1) break;
      }
    }

    if (provinceColIndex === -1) {
      try { fs.unlinkSync(file.path); } catch {}
      throw new BadRequestException('未找到省份列');
    }

    // ── 2. 定位价格列（优先精确匹配，避免续重/备注等干扰） ──
    let price3kgColIndex = -1;
    let price5kgColIndex = -1;
    let price10kgColIndex = -1;

    // 第一遍：精确匹配（列名为纯重量规格，不含额外说明）
    for (let i = 0; i < headerRow.length; i++) {
      const h = String(headerRow[i] || '').replace(/\n/g, '').toLowerCase().trim();
      if (h === '3kg' || h === '3公斤' || h === '3') { price3kgColIndex = i; }
      if (h === '5kg' || h === '5公斤' || h === '5') { price5kgColIndex = i; }
      if (h === '10kg' || h === '10公斤' || h === '10') { price10kgColIndex = i; }
    }
    // 第二遍：模糊匹配（精确未命中时使用）
    for (let i = 0; i < headerRow.length; i++) {
      const h = String(headerRow[i] || '').replace(/\n/g, '').toLowerCase().trim();
      // 排除包含"续重"、"备注"、"说明"的列
      if (h.includes('续重') || h.includes('备注') || h.includes('说明')) continue;
      if (price3kgColIndex === -1 && (h.includes('3kg') || h.includes('3公斤'))) price3kgColIndex = i;
      if (price5kgColIndex === -1 && (h.includes('5kg') || h.includes('5公斤'))) price5kgColIndex = i;
      if (price10kgColIndex === -1 && (h.includes('10kg') || h.includes('10公斤'))) price10kgColIndex = i;
    }

    // ── 3. 若都未找到，尝试按数值位置推断 ──
    if (price3kgColIndex === -1 || price5kgColIndex === -1 || price10kgColIndex === -1) {
      // 取第一行数据来查找数值列
      const firstDataRow = allRows.slice(headerRowIdx + 1).find((r: any) =>
        Array.isArray(r) && r.length > 1 && r.some((c: any) => typeof c === 'number' || (!isNaN(Number(c)) && c !== '' && c !== null)),
      );

      if (firstDataRow) {
        // 如果价格列数量 >= 3，按顺序分配
        const numCols: number[] = [];
        for (let i = 0; i < firstDataRow.length; i++) {
          if (i === provinceColIndex) continue;
          const val = firstDataRow[i];
          if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val))) {
            numCols.push(i);
          }
        }

        // 如果找到 >= 3 个数值列，尝试匹配位置
        if (numCols.length >= 3) {
          // 跳过可能存在的"1.5KG"列（值通常比较小）和其他非目标列
          // 3kg 通常在第2或第3个位置
          if (price3kgColIndex === -1) price3kgColIndex = numCols[Math.min(1, numCols.length - 1)];
          if (price5kgColIndex === -1) price5kgColIndex = numCols[Math.min(2, numCols.length - 1)];
          if (price10kgColIndex === -1) price10kgColIndex = numCols[Math.min(numCols.length - 2, numCols.length - 1)];
        } else if (numCols.length >= 1) {
          // 只有一个数值列，三列都填相同值
          const col = numCols[0];
          if (price3kgColIndex === -1) price3kgColIndex = col;
          if (price5kgColIndex === -1) price5kgColIndex = col;
          if (price10kgColIndex === -1) price10kgColIndex = col;
        }
      }
    }

    if (price3kgColIndex === -1 || price5kgColIndex === -1 || price10kgColIndex === -1) {
      try { fs.unlinkSync(file.path); } catch {}
      throw new BadRequestException('未找到足够的价格列（需要3kg/5kg/10kg的列）');
    }

    // ── 4. 提取数据行（跳过表头、备注/说明行） ──
    const parsedRows: {
      provinceName: string;
      price3kg: number | null;
      price5kg: number | null;
      price10kg: number | null;
    }[] = [];

    let lastProvince = ''; // 用于回填空单元格（合并单元格场景）

    for (let i = headerRowIdx + 1; i < allRows.length; i++) {
      const row = allRows[i];
      if (!row || !Array.isArray(row) || row.length === 0) continue;

      // 跳过明显的备注/说明行：只有1-2列且含"备注/说明/注"关键词
      if (row.length <= 2) {
        const full = row.map((c: any) => String(c || '').trim()).join('');
        if (full.includes('备注') || full.includes('说明') || full.includes('注：') || full.includes('、')) {
          continue;
        }
      }

      const raw = String(row[provinceColIndex] || '').trim();
      let provinceName = raw;

      // 处理合并单元格：当前列为空时，使用上一个有效省名
      if (!provinceName) {
        // 尝试从其他列寻找省份名
        for (let c = 0; c < row.length; c++) {
          if (c === provinceColIndex) continue;
          const cell = String(row[c] || '').trim();
          if (/^(江西|广东|湖北|湖南|安徽|上海|江苏|浙江|福建|北京|河南|山东|山西|天津|河北|广西|海南|贵州|陕西|四川|重庆|云南|辽宁|黑龙江|吉林|宁夏|甘肃|内蒙古|新疆|青海|西藏)$/.test(cell)) {
            provinceName = cell;
            break;
          }
        }
        // 回填空值
        if (!provinceName) {
          provinceName = lastProvince;
        }
      }

      if (!provinceName) continue;

      // 过滤非省份的行（如始发地/备注等）
      if (provinceName.includes('赣州') || provinceName.includes('始发') || provinceName.includes('备注') ||
          provinceName.includes('说明') || provinceName.includes('注：') || provinceName.includes('、') ||
          provinceName.match(/^\d/)) {
        continue;
      }

      const getPrice = (colIndex: number): number | null => {
        if (colIndex === -1 || colIndex >= row.length) return null;
        const val = row[colIndex];
        if (val === undefined || val === null || val === '') return null;
        const num = Number(val);
        return isNaN(num) ? null : num;
      };

      parsedRows.push({
        provinceName,
        price3kg: getPrice(price3kgColIndex),
        price5kg: getPrice(price5kgColIndex),
        price10kg: getPrice(price10kgColIndex),
      });

      lastProvince = provinceName;
    }

    // 5. Clean up uploaded file
    try { fs.unlinkSync(file.path); } catch {}

    return { rows: parsedRows };
  }

  async importParsed(
    bookId: number,
    userId: number,
    mappings: {
      provinceName: string;
      price3kg?: number;
      price5kg?: number;
      price10kg?: number;
    }[],
  ) {
    const book = await this.findOne(bookId, userId);
    const provinces = await this.provinceService.getAll();
    const provinceNameMap = new Map(provinces.map((p) => [p.name, p.id]));

    const results: {
      provinceName: string;
      matched: boolean;
      updated3kg: boolean;
      updated5kg: boolean;
      updated10kg: boolean;
    }[] = [];
    let updatedTotal = 0;
    let unmatchedTotal = 0;

    for (const item of mappings) {
      // Match province
      let matchedProvinceId: number | null = null;
      let matchedName = item.provinceName;

      if (provinceNameMap.has(item.provinceName)) {
        matchedProvinceId = provinceNameMap.get(item.provinceName)!;
      } else {
        for (const p of provinces) {
          if (
            p.name.includes(item.provinceName) ||
            item.provinceName.includes(p.name) ||
            p.shortName === item.provinceName
          ) {
            matchedProvinceId = p.id;
            matchedName = p.name;
            break;
          }
        }
      }

      const resultEntry = {
        provinceName: item.provinceName,
        matched: !!matchedProvinceId,
        updated3kg: false,
        updated5kg: false,
        updated10kg: false,
      };

      if (matchedProvinceId) {
        const detail = await this.detailRepository.findOne({
          where: { bookId: book.id, provinceId: matchedProvinceId },
        });

        if (detail) {
          if (item.price3kg != null) {
            detail.price3kg = item.price3kg;
            resultEntry.updated3kg = true;
          }
          if (item.price5kg != null) {
            detail.price5kg = item.price5kg;
            resultEntry.updated5kg = true;
          }
          if (item.price10kg != null) {
            detail.price10kg = item.price10kg;
            resultEntry.updated10kg = true;
          }
          await this.detailRepository.save(detail);
        }
        updatedTotal++;
      } else {
        unmatchedTotal++;
      }

      results.push(resultEntry);
    }

    return {
      totalMappings: mappings.length,
      updatedTotal,
      unmatchedTotal,
      results,
    };
  }

  async lockPrices(
    bookId: number,
    userId: number,
    column: string,
    locked: boolean,
  ) {
    // Lock status is currently stored client-side via the response.
    // The server acknowledges the operation and stores nothing persistent.
    await this.findOne(bookId, userId);
    return { column, locked };
  }

  async externalMatch(
    file: Express.Multer.File,
    sourceBookId: number,
    userId: number,
  ) {
    if (!file) {
      throw new BadRequestException('请上传文件');
    }

    // ── Step 1: Get source book pricing data, build three priceMaps ──
    const sourceBook = await this.findOne(sourceBookId, userId);
    const sourceDetails = await this.getDetails(sourceBook.id, userId);

    const priceMap3kg = new Map<string, number>();
    const priceMap5kg = new Map<string, number>();
    const priceMap10kg = new Map<string, number>();

    // Also build a "normalized name" map to handle all variants
    const normProvinceMap = new Map<string, string>(); // normalized -> canonical province name
    const allCanonicalNames = new Set<string>();

    for (const d of sourceDetails) {
      const name = d.provinceName;
      allCanonicalNames.add(name);
      // Also index by shortName and normalized form
      if (d.price3kg != null && d.price3kg > 0) priceMap3kg.set(name, d.price3kg);
      if (d.price5kg != null && d.price5kg > 0) priceMap5kg.set(name, d.price5kg);
      if (d.price10kg != null && d.price10kg > 0) priceMap10kg.set(name, d.price10kg);
    }

    const provinces = await this.provinceService.getAll();
    const provinceByShort = new Map(provinces.map((p) => [p.shortName, p.name]));

    // ── Normalize province name: strip 省/市/自治区/壮族自治区 etc., handle special names ──
    const normalizeProvince = (raw: string): string => {
      let n = raw
        .replace(/省$/g, '')
        .replace(/市$/g, '')
        .replace(/壮族自治区$/g, '')
        .replace(/回族自治区$/g, '')
        .replace(/维吾尔自治区$/g, '')
        .replace(/自治区$/g, '')
        .replace(/特别行政区$/g, '')
        .replace(/省.*$/g, '') // 江西省XX区 → 江西
        .trim();
      // Handle common aliases
      if (n === '广西') n = '广西';
      if (n === '内蒙') n = '内蒙古';
      return n;
    };

    // Build normalized lookup
    for (const p of provinces) {
      normProvinceMap.set(normalizeProvince(p.name), p.name);
      if (p.shortName) normProvinceMap.set(normalizeProvince(p.shortName), p.name);
    }
    // Also add raw names
    for (const p of provinces) {
      normProvinceMap.set(p.name, p.name);
    }

    // ── Step 2: Parse uploaded Excel with smart header positioning ──
    const workbook = XLSX.readFile(file.path);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const allRows: any[] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    if (allRows.length < 2) {
      try { fs.unlinkSync(file.path); } catch {}
      throw new BadRequestException('文件为空或无数据行');
    }

    let headerRowIdx = -1;
    let headerRow: string[] = [];
    for (let r = 0; r < Math.min(allRows.length, 10); r++) {
      const row = allRows[r];
      if (!row || !Array.isArray(row) || row.length < 2) continue;
      const cells = row.map((c: any) => String(c || '').trim());
      const hasProvince = cells.some((c: string) =>
        c.includes('省') || c.includes('地区') || c.includes('目的地') || c.includes('地址') || c.includes('收件'),
      );
      const hasWeight = cells.some((c: string) =>
        c.toLowerCase().includes('kg') || c.includes('公斤') || c.includes('斤') || c.includes('重量') || c.includes('规格') || c.includes('计费'),
      );
      if (hasProvince || hasWeight) {
        headerRowIdx = r;
        headerRow = row as string[];
        break;
      }
    }

    if (headerRowIdx === -1) {
      let maxLen = 0;
      for (let r = 0; r < Math.min(allRows.length, 10); r++) {
        if (Array.isArray(allRows[r]) && allRows[r].length > maxLen) {
          maxLen = allRows[r].length;
          headerRowIdx = r;
          headerRow = allRows[r] as string[];
        }
      }
    }

    if (headerRowIdx === -1 || headerRow.length === 0) {
      try { fs.unlinkSync(file.path); } catch {}
      throw new BadRequestException('无法识别表头');
    }

    // ── Step 3: Identify province column ──
    let provinceColIdx = -1;
    let provinceFromAddress = false; // true: province extracted from address text per row

    const isNonProvinceCol = (h: string) =>
      h.includes('电话') || h.includes('手机') || h.includes('tel') ||
      h.includes('姓名') || h.includes('名称') || h.includes('编号') || h.includes('订单') || h.includes('运单');

    // Priority 1: 含"省份"关键词的列
    for (let i = 0; i < headerRow.length; i++) {
      const h = String(headerRow[i] || '').toLowerCase().trim();
      if ((h.includes('省份') || h.includes('目的地省份') || h.includes('目的地省')) && !isNonProvinceCol(h)) {
        provinceColIdx = i;
        break;
      }
    }
    // Priority 2: 含"省"或"地区"或"目的地"
    if (provinceColIdx === -1) {
      for (let i = 0; i < headerRow.length; i++) {
        const h = String(headerRow[i] || '').toLowerCase().trim();
        if ((h.includes('省') || h.includes('地区') || h.includes('目的地')) && !isNonProvinceCol(h)) {
          provinceColIdx = i;
          break;
        }
      }
    }
    // Priority 3: "收件地址"类似列（排除姓名/手机/名称）
    if (provinceColIdx === -1) {
      for (let i = 0; i < headerRow.length; i++) {
        const h = String(headerRow[i] || '').toLowerCase().trim();
        if ((h.includes('地址') || h.includes('收件')) && !isNonProvinceCol(h)) {
          provinceColIdx = i;
          provinceFromAddress = true; // 此列是地址列，需从文本提取省份
          break;
        }
      }
    }
    // Priority 4: 扫描数据行找已知省份名
    if (provinceColIdx === -1) {
      for (let i = 0; i < headerRow.length; i++) {
        const v = String(headerRow[i] || '').trim();
        if (v && !/^\d/.test(v) && !v.includes('kg') && !v.includes('公斤') && !v.includes('斤') && !v.includes('备注') && !isNonProvinceCol(v)) {
          provinceColIdx = i;
          break;
        }
      }
    }
    if (provinceColIdx === -1) {
      for (let r = headerRowIdx + 1; r < allRows.length; r++) {
        const row = allRows[r];
        if (!row || !Array.isArray(row)) continue;
        for (let c = 0; c < row.length; c++) {
          const cell = String(row[c] || '').trim();
          const norm = normalizeProvince(cell);
          if (normProvinceMap.has(norm)) { provinceColIdx = c; break; }
        }
        if (provinceColIdx !== -1) break;
      }
    }
    // Priority 5: 最后的回退 — 找"地址"列从文本提取省份
    if (provinceColIdx === -1) {
      // 找"地址"列（放宽条件，因为此时确实没有更好的列了）
      for (let i = 0; i < headerRow.length; i++) {
        const h = String(headerRow[i] || '').toLowerCase().trim();
        if (h.includes('地址')) { provinceColIdx = i; provinceFromAddress = true; break; }
      }
    }
    if (provinceColIdx === -1) {
      try { fs.unlinkSync(file.path); } catch {}
      throw new BadRequestException('未找到省份列');
    }

    // ── Helper: extract province from address text ──
     const extractProvinceFromAddress = (addr: string): string => {
       if (!addr) return '';
       // Try to find known province names in the address text
       for (const pn of allCanonicalNames) {
         if (addr.includes(pn)) return pn;
       }
       // Direct match with known 31 province patterns (bare names without suffix)
       const patterns = [
         '江西', '广东', '湖北', '湖南', '安徽', '上海', '江苏', '浙江', '福建',
         '北京', '河南', '山东', '山西', '天津', '河北', '广西', '海南', '贵州',
         '陕西', '四川', '重庆', '云南', '辽宁', '黑龙江', '吉林', '宁夏', '甘肃',
         '内蒙古', '新疆', '青海', '西藏',
       ];
       for (const p of patterns) {
         if (addr.includes(p)) return p;
       }
       // Try normalized
       const allProvNames = [...normProvinceMap.keys()];
       for (const normKey of allProvNames) {
         if (normKey.length >= 2 && addr.includes(normKey)) {
           return normProvinceMap.get(normKey)!;
         }
       }
       // ── Fallback: city name → province mapping ──
       // Common Chinese cities that appear without province prefix in addresses
       const cityToProvince: Record<string, string> = {
         '南京': '江苏', '苏州': '江苏', '无锡': '江苏', '南通': '江苏', '常州': '江苏',
         '徐州': '江苏', '扬州': '江苏', '盐城': '江苏', '镇江': '江苏', '泰州': '江苏',
         '宿迁': '江苏', '淮安': '江苏', '连云港': '江苏', '江阴': '江苏', '张家港': '江苏',
         '昆山': '江苏', '启东': '江苏', '宜兴': '江苏', '太仓': '江苏',
         '杭州': '浙江', '宁波': '浙江', '温州': '浙江', '嘉兴': '浙江', '湖州': '浙江',
         '绍兴': '浙江', '金华': '浙江', '台州': '浙江', '衢州': '浙江', '舟山': '浙江',
         '丽水': '浙江', '义乌': '浙江', '慈溪': '浙江', '临平': '浙江', '余杭': '浙江',
         '广州': '广东', '深圳': '广东', '东莞': '广东', '佛山': '广东', '惠州': '广东',
         '珠海': '广东', '中山': '广东', '汕头': '广东', '江门': '广东', '湛江': '广东',
         '茂名': '广东', '肇庆': '广东', '揭阳': '广东', '清远': '广东', '韶关': '广东',
         '武汉': '湖北', '宜昌': '湖北', '襄阳': '湖北', '荆州': '湖北', '黄冈': '湖北',
         '长沙': '湖南', '株洲': '湖南', '湘潭': '湖南', '衡阳': '湖南', '岳阳': '湖南',
         '郴州': '湖南', '常德': '湖南', '益阳': '湖南', '永州': '湖南', '邵阳': '湖南',
         '合肥': '安徽', '芜湖': '安徽', '蚌埠': '安徽', '安庆': '安徽', '马鞍山': '安徽',
         '阜阳': '安徽', '亳州': '安徽', '宿州': '安徽', '滁州': '安徽', '六安': '安徽',
         '南昌': '江西', '九江': '江西', '上饶': '江西', '宜春': '江西', '吉安': '江西',
         '赣州': '江西', '抚州': '江西', '景德镇': '江西', '萍乡': '江西',
         '福州': '福建', '厦门': '福建', '泉州': '福建', '漳州': '福建', '莆田': '福建',
         '龙岩': '福建', '三明': '福建', '南平': '福建', '宁德': '福建',
         '济南': '山东', '青岛': '山东', '烟台': '山东', '潍坊': '山东', '淄博': '山东',
         '临沂': '山东', '济宁': '山东', '泰安': '山东', '聊城': '山东', '德州': '山东',
         '威海': '山东', '日照': '山东', '滨州': '山东', '枣庄': '山东', '菏泽': '山东',
         '郑州': '河南', '洛阳': '河南', '开封': '河南', '新乡': '河南', '南阳': '河南',
         '安阳': '河南', '商丘': '河南', '许昌': '河南', '焦作': '河南', '平顶山': '河南',
         '石家庄': '河北', '唐山': '河北', '秦皇岛': '河北', '邯郸': '河北', '保定': '河北',
         '廊坊': '河北', '张家口': '河北', '承德': '河北', '沧州': '河北', '邢台': '河北',
         '太原': '山西', '大同': '山西', '运城': '山西', '临汾': '山西', '晋城': '山西',
         '西安': '陕西', '宝鸡': '陕西', '咸阳': '陕西', '榆林': '陕西', '延安': '陕西',
         '成都': '四川', '绵阳': '四川', '德阳': '四川', '南充': '四川', '宜宾': '四川',
         '泸州': '四川', '达州': '四川', '乐山': '四川', '广元': '四川', '遂宁': '四川',
         '昆明': '云南', '曲靖': '云南', '玉溪': '云南', '大理': '云南', '丽江': '云南',
         '贵阳': '贵州', '遵义': '贵州', '毕节': '贵州', '安顺': '贵州', '铜仁': '贵州',
         '南宁': '广西', '柳州': '广西', '桂林': '广西', '北海': '广西', '玉林': '广西',
         '海口': '海南', '三亚': '海南', '儋州': '海南', '文昌': '海南',
         '兰州': '甘肃', '天水': '甘肃', '白银': '甘肃',
         '银川': '宁夏', '吴忠': '宁夏', '石嘴山': '宁夏',
         '西宁': '青海', '乌兰察布': '内蒙古', '呼和浩特': '内蒙古', '包头': '内蒙古', '赤峰': '内蒙古',
         '沈阳': '辽宁', '大连': '辽宁', '鞍山': '辽宁', '锦州': '辽宁', '营口': '辽宁',
         '长春': '吉林', '吉林': '吉林', '延吉': '吉林', '四平': '吉林',
         '哈尔滨': '黑龙江', '齐齐哈尔': '黑龙江', '大庆': '黑龙江', '牡丹江': '黑龙江',
         '乌鲁木齐': '新疆', '克拉玛依': '新疆', '伊犁': '新疆', '喀什': '新疆',
         '拉萨': '西藏', '日喀则': '西藏', '林芝': '西藏',
         '浦东': '上海', '徐汇': '上海', '闵行': '上海', '松江': '上海', '宝山': '上海',
         '嘉定': '上海', '静安': '上海', '普陀': '上海', '虹口': '上海', '杨浦': '上海',
         '奉贤': '上海', '崇明': '上海', '青浦': '上海', '长宁': '上海', '金山': '上海',
         '朝阳': '北京', '海淀': '北京', '丰台': '北京', '东城': '北京', '西城': '北京',
         '昌平': '北京', '通州': '北京', '大兴': '北京', '顺义': '北京', '房山': '北京',
         '渝北': '重庆', '渝中': '重庆', '江北': '重庆', '沙坪坝': '重庆', '南岸': '重庆',
         '九龙坡': '重庆', '万州': '重庆', '涪陵': '重庆', '永川': '重庆',
         '和平': '天津', '滨海': '天津', '南开': '天津', '河西': '天津', '河东': '天津',
         '河北': '天津', '红桥': '天津', '西青': '天津', '北辰': '天津', '武清': '天津',
       };
       for (const [city, province] of Object.entries(cityToProvince)) {
         if (addr.includes(city)) return province;
       }
       return '';
     };

    // ── Step 4: Identify weight column ──
    let weightColIdx = -1;
    for (let i = 0; i < headerRow.length; i++) {
      if (i === provinceColIdx) continue;
      const h = String(headerRow[i] || '').replace(/\n/g, '').toLowerCase().trim();
      if ((h.includes('kg') || h.includes('公斤') || h.includes('斤') || h.includes('重量') ||
           h.includes('计费') || h === '商品信息' || h === '产品信息') &&
          !h.includes('数量') && !h.includes('件数')) {
        weightColIdx = i;
        break;
      }
    }
    if (weightColIdx === -1) {
      for (let i = 0; i < headerRow.length; i++) {
        if (i === provinceColIdx) continue;
        const h = String(headerRow[i] || '').toLowerCase().trim();
        if ((h.includes('kg') || h.includes('斤') || h.includes('公斤') || h.includes('重量') || h.includes('千克') ||
             h.includes('规格') || h.includes('产品') || h.includes('商品')) &&
            !h.includes('数量') && !h.includes('件数') && !h.includes('编号') && !h.includes('子订单')) {
          weightColIdx = i;
          break;
        }
      }
    }
    // Fallback: scan data rows for cells containing weight units
    if (weightColIdx === -1) {
      for (let r = headerRowIdx + 1; r < Math.min(allRows.length, headerRowIdx + 10); r++) {
        const row = allRows[r];
        if (!row || !Array.isArray(row)) continue;
        for (let c = 0; c < row.length; c++) {
          if (c === provinceColIdx) continue;
          const cell = String(row[c] || '').trim();
          if (/^\d+\s*(公斤|kg|斤|KG|Kg|千克)/i.test(cell) ||
              /^\d\.?\d*\s*(公斤|kg|斤|KG|Kg|千克)/i.test(cell)) {
            weightColIdx = c;
            break;
          }
        }
        if (weightColIdx !== -1) break;
      }
    }

    // ── Parse weight: "5公斤" → 5, "10斤" → 5 (convert 斤 to kg) ──
    const parseWeightKg = (raw: string): number | null => {
      if (!raw) return null;
      const s = String(raw).trim();
      // Match: number + optional space + unit
      const m = s.match(/^(\d+\.?\d*)\s*(公斤|kg|KG|Kg)/i);
      if (m) return parseFloat(m[1]);
      const m2 = s.match(/^(\d+\.?\d*)\s*斤/);
      if (m2) return parseFloat(m2[1]) / 2; // 斤 → kg
      // Also try pure number (assume kg)
      const m3 = s.match(/^(\d+\.?\d*)$/);
      if (m3) return parseFloat(m3[1]);
      return null;
    };

    // ── Map weight kg to spec column ──
    const mapKgToSpec = (kg: number): '3kg' | '5kg' | '10kg' => {
      // Bucket logic: <=3 → 3kg, >3 and <=5 → 5kg, >5 → 10kg
      if (kg <= 3) return '3kg';
      if (kg <= 5) return '5kg';
      return '10kg';
    };

    // ── Step 5: Match province name with normalization ──
    const matchProvinceName = (rawName: string): string | null => {
      let name = rawName;
      // Try normalized
      const norm = normalizeProvince(name);
      if (normProvinceMap.has(norm)) return normProvinceMap.get(norm)!;
      // Try shortName
      if (provinceByShort.has(name)) return provinceByShort.get(name)!;
      // Try fuzzy: does any canonical name contain this name, or vice versa?
      for (const pn of allCanonicalNames) {
        if (pn.includes(name) || name.includes(pn)) return pn;
      }
      // Try normalized fuzzy
      for (const [normKey, canonical] of normProvinceMap.entries()) {
        if (normKey.includes(norm) || norm.includes(normKey)) return canonical;
      }
      return null;
    };

    const getPriceFromMap = (provinceName: string, spec: '3kg' | '5kg' | '10kg'): number | null => {
      const map = spec === '3kg' ? priceMap3kg : spec === '5kg' ? priceMap5kg : priceMap10kg;
      return map.get(provinceName) ?? null;
    };

    // ── Step 6: Build output rows ──
    const newHeader = [
      ...(headerRow as string[]),
      '识别规格',
      '匹配单价',
    ];
    const outputRows: any[][] = [newHeader];
    const specLabelCol = headerRow.length;
    const matchedPriceCol = headerRow.length + 1;

    let matchedRows = 0;
    let unmatchedRows = 0;
    let lastProvince = '';
    const unmatchedDetails: string[] = [];

    for (let i = headerRowIdx + 1; i < allRows.length; i++) {
      const row = allRows[i];
      if (!row || !Array.isArray(row) || row.length === 0) continue;

      // Skip notes/remarks rows
      if (row.length <= 2) {
        const full = row.map((c: any) => String(c || '').trim()).join('');
        if (full.includes('备注') || full.includes('说明') || full.includes('注：') || full.includes('、')) {
          continue;
        }
      }

      const cellVal = row[provinceColIdx];
      let rawName = '';
      if (provinceFromAddress) {
        // Extract province from full address text
        rawName = extractProvinceFromAddress(String(cellVal || ''));
      } else {
        rawName = String(cellVal || '').trim();
      }

      // Handle merged cells / unknown province for address-based extraction
      if (!rawName) {
        for (let c = 0; c < row.length; c++) {
          if (c === provinceColIdx) continue;
          const cell = String(row[c] || '').trim();
          const norm = normalizeProvince(cell);
          if (normProvinceMap.has(norm)) { rawName = cell; break; }
        }
        if (!rawName && provinceFromAddress) {
          // Try other columns for address info
          for (let c = 0; c < row.length; c++) {
            if (c === provinceColIdx) continue;
            const cell = String(row[c] || '').trim();
            const extracted = extractProvinceFromAddress(cell);
            if (extracted) { rawName = extracted; break; }
          }
        }
        if (!rawName) rawName = lastProvince;
      }

      if (!rawName) {
        // For address-based extraction: still keep the row, mark as unmatched
        if (provinceFromAddress) {
          rawName = '(未识别)';
        } else {
          continue;
        }
      }

      // Filter out non-province rows
      if (rawName.includes('赣州') || rawName.includes('始发') || rawName.includes('备注') ||
          rawName.includes('说明') || rawName.match(/^\d/)) continue;

      lastProvince = rawName;

      // Match province
      const canonicalProv = matchProvinceName(rawName);

      // Parse weight if weight column exists
      let matchedPrice: number | null = null;
      let matchedSpec: string = '';
      let weightKg: number | null = null;

      if (weightColIdx !== -1 && canonicalProv) {
        const weightRaw = String(row[weightColIdx] || '').trim();
        weightKg = parseWeightKg(weightRaw);
        if (weightKg !== null) {
          const spec = mapKgToSpec(weightKg);
          matchedSpec = spec;
          matchedPrice = getPriceFromMap(canonicalProv, spec);
        }
      }

      // Fallback: if no weight column or weight parsing failed, try all three maps
      if (matchedPrice === null && canonicalProv) {
        // Check all three specs, take the first match
        for (const spec of ['3kg', '5kg', '10kg'] as const) {
          const p = getPriceFromMap(canonicalProv, spec);
          if (p !== null) {
            matchedPrice = p;
            matchedSpec = spec;
            break;
          }
        }
      }

      if (matchedPrice !== null) {
        matchedRows++;
      } else {
        unmatchedRows++;
        unmatchedDetails.push(`${rawName}${weightKg !== null ? '(' + weightKg + 'kg)' : ''}`);
      }

      outputRows.push([
        ...row,
        matchedSpec || '',
        matchedPrice ?? '',
      ]);
    }

    // ── Step 7: Add summary row ──
    outputRows.push(new Array(newHeader.length).fill(''));

    const dataRowsForSum = outputRows.slice(1, -1);
    const sumPrice = dataRowsForSum.reduce(
      (s, r) => s + ((r[matchedPriceCol] as number) || 0), 0,
    );

    const sumRow: any[] = new Array(newHeader.length).fill('');
    sumRow[provinceColIdx] = '合计';
    sumRow[matchedPriceCol] = sumPrice;
    outputRows.push(sumRow);

    // ── Step 8: Write result ──
    const newWorkbook = XLSX.utils.book_new();
    const newSheet = XLSX.utils.aoa_to_sheet(outputRows);

    // Style totals
    const sumRowIndex = outputRows.length - 1;
    const styleCell = (r: number, c: number, isPrice: boolean) => {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (newSheet[ref]) {
        newSheet[ref].s = {
          font: { bold: true, sz: 14, color: { rgb: 'E65100' } },
          fill: { fgColor: { rgb: 'FFF3E0' } },
          ...(isPrice ? { numFmt: '0.00' } : { alignment: { horizontal: 'center' } }),
        };
      }
    };
    styleCell(sumRowIndex, provinceColIdx, false);
    styleCell(sumRowIndex, matchedPriceCol, true);

    // Column widths
    if (!newSheet['!cols']) (newSheet as any)['!cols'] = [];
    const colsArr = (newSheet as any)['!cols'] as any[];
    colsArr[matchedPriceCol] = { wch: 18 };

    XLSX.utils.book_append_sheet(newWorkbook, newSheet, '匹配结果');

    const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

    const resultFileName = `match-result-${Date.now()}.xlsx`;
    const resultPath = path.join(uploadsDir, resultFileName);
    XLSX.writeFile(newWorkbook, resultPath);

    try { fs.unlinkSync(file.path); } catch {}

    return {
      totalRows: matchedRows + unmatchedRows,
      matchedRows,
      unmatchedRows,
      unmatchedDetails,
      downloadUrl: resultPath,
    };
  }
}
