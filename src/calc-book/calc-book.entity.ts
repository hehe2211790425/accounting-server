import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('calc_book')
export class CalcBook {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column()
  userId: number;

  @Column({ default: false })
  isLocked: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('calc_book_detail')
export class CalcBookDetail {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  bookId: number;

  @Column()
  provinceId: number;

  @Column({ default: 0 })
  quantity3kg: number;

  @Column({ default: 0 })
  quantity5kg: number;

  @Column({ default: 0 })
  quantity10kg: number;

  @Column({ default: 0 })
  sortOrder: number;

  @Column({ type: 'float', nullable: true })
  price3kg: number | null;

  @Column({ type: 'float', nullable: true })
  price5kg: number | null;

  @Column({ type: 'float', nullable: true })
  price10kg: number | null;
}
