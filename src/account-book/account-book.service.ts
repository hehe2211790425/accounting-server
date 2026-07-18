import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import {
  AccountBook,
  AccountProduct,
  AccountMember,
  AccountRecord,
} from './account-book.entity';

@Injectable()
export class AccountBookService {
  constructor(
    @InjectRepository(AccountBook)
    private readonly bookRepository: Repository<AccountBook>,
    @InjectRepository(AccountProduct)
    private readonly productRepository: Repository<AccountProduct>,
    @InjectRepository(AccountMember)
    private readonly memberRepository: Repository<AccountMember>,
    @InjectRepository(AccountRecord)
    private readonly recordRepository: Repository<AccountRecord>,
  ) {}

  // --- Book CRUD ---

  async create(userId: number, name: string) {
    if (!name || !name.trim()) {
      throw new BadRequestException('名称不能为空');
    }
    const book = this.bookRepository.create({ name: name.trim(), userId });
    return this.bookRepository.save(book);
  }

  async findAll(userId: number) {
    const books = await this.bookRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });

    const result: any[] = [];
    for (const book of books) {
      const memberCount = await this.memberRepository.count({
        where: { userId },
      });
      const recordCount = await this.recordRepository.count({
        where: { bookId: book.id, userId },
      });
      result.push({
        ...book,
        memberCount,
        recordCount,
        createdAt: book.createdAt.toISOString(),
      });
    }
    return result;
  }

  async findOne(id: number, userId: number) {
    const book = await this.bookRepository.findOne({ where: { id, userId } });
    if (!book) {
      throw new NotFoundException('记账本不存在');
    }
    return book;
  }

  async update(id: number, userId: number, dto: { name?: string }) {
    const book = await this.findOne(id, userId);
    if (book.isLocked) throw new BadRequestException('记账本已锁定，无法重命名');
    if (dto.name !== undefined) {
      if (!dto.name || !dto.name.trim()) {
        throw new BadRequestException('名称不能为空');
      }
      book.name = dto.name.trim();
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
    if (book.isLocked) throw new BadRequestException('记账本已锁定，无法删除');
    await this.recordRepository.delete({ bookId: book.id, userId });
    await this.bookRepository.remove(book);
  }

  // --- Records ---

  async getRecords(
    bookId: number,
    userId: number,
    startDate?: string,
    endDate?: string,
    memberId?: number,
  ) {
    await this.findOne(bookId, userId);

    const where: any = { bookId, userId };
    if (startDate && endDate) {
      where.date = Between(startDate, endDate);
    } else if (startDate) {
      where.date = MoreThanOrEqual(startDate);
    } else if (endDate) {
      where.date = LessThanOrEqual(endDate);
    }
    if (memberId !== undefined) where.memberId = memberId;

    return this.recordRepository.find({
      where,
      order: { date: 'DESC', id: 'DESC' },
    });
  }

  async createRecord(bookId: number, userId: number, body: any) {
    await this.findOne(bookId, userId);

    if (!body.date || !body.productName || body.price == null || body.quantity == null || !body.memberName) {
      throw new BadRequestException('缺少必填字段');
    }

    const totalPrice = Math.round(Number(body.price) * Number(body.quantity) * 100) / 100;

    const record = this.recordRepository.create({
      bookId,
      date: body.date,
      productName: body.productName,
      price: Number(body.price),
      quantity: Number(body.quantity),
      totalPrice,
      memberName: body.memberName,
      memberId: body.memberId || null,
      userId,
    });

    return this.recordRepository.save(record);
  }

  async updateRecord(bookId: number, recordId: number, userId: number, body: any) {
    await this.findOne(bookId, userId);

    const record = await this.recordRepository.findOne({
      where: { id: recordId, bookId, userId },
    });
    if (!record) {
      throw new NotFoundException('记录不存在');
    }

    if (body.date !== undefined) record.date = body.date;
    if (body.productName !== undefined) record.productName = body.productName;
    if (body.price !== undefined) record.price = Number(body.price);
    if (body.quantity !== undefined) record.quantity = Number(body.quantity);
    if (body.memberName !== undefined) record.memberName = body.memberName;
    if (body.memberId !== undefined) record.memberId = body.memberId;

    // Recalculate totalPrice
    record.totalPrice = Math.round(record.price * record.quantity * 100) / 100;

    return this.recordRepository.save(record);
  }

  async deleteRecord(bookId: number, recordId: number, userId: number) {
    await this.findOne(bookId, userId);

    const record = await this.recordRepository.findOne({
      where: { id: recordId, bookId, userId },
    });
    if (!record) {
      throw new NotFoundException('记录不存在');
    }

    await this.recordRepository.remove(record);
  }

  // --- Products ---

  async getProducts(bookId: number, userId: number) {
    // Products are user-scoped, not book-scoped
    return this.productRepository.find({ where: { userId }, order: { id: 'ASC' } });
  }

  async createProduct(
    bookId: number,
    userId: number,
    body: { name: string; defaultPrice?: number },
  ) {
    const product = this.productRepository.create({
      name: body.name,
      defaultPrice: body.defaultPrice ?? null,
      userId,
    });
    return this.productRepository.save(product);
  }

  async updateProduct(
    bookId: number,
    productId: number,
    userId: number,
    body: { name?: string; defaultPrice?: number },
  ) {
    const product = await this.productRepository.findOne({
      where: { id: productId, userId },
    });
    if (!product) {
      throw new NotFoundException('产品不存在');
    }

    if (body.name !== undefined) product.name = body.name;
    if (body.defaultPrice !== undefined) product.defaultPrice = body.defaultPrice;

    return this.productRepository.save(product);
  }

  async deleteProduct(bookId: number, productId: number, userId: number) {
    const product = await this.productRepository.findOne({
      where: { id: productId, userId },
    });
    if (!product) {
      throw new NotFoundException('产品不存在');
    }
    await this.productRepository.remove(product);
  }

  // --- Members ---

  async getMembers(bookId: number, userId: number) {
    // Members are user-scoped, not book-scoped
    return this.memberRepository.find({ where: { userId }, order: { id: 'ASC' } });
  }

  async createMember(bookId: number, userId: number, body: { name: string }) {
    const member = this.memberRepository.create({
      name: body.name,
      userId,
    });
    return this.memberRepository.save(member);
  }

  async deleteMember(bookId: number, memberId: number, userId: number) {
    const member = await this.memberRepository.findOne({
      where: { id: memberId, userId },
    });
    if (!member) {
      throw new NotFoundException('成员不存在');
    }
    await this.memberRepository.remove(member);
  }
}
