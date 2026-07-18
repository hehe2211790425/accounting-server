import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('account_book')
export class AccountBook {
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
}

@Entity('account_product')
export class AccountProduct {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ type: 'float', nullable: true })
  defaultPrice: number | null;

  @Column()
  userId: number;
}

@Entity('account_member')
export class AccountMember {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column()
  userId: number;
}

@Entity('account_record')
export class AccountRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  bookId: number;

  @Column()
  date: string;

  @Column()
  productName: string;

  @Column({ type: 'float' })
  price: number;

  @Column({ type: 'float' })
  quantity: number;

  @Column({ type: 'float' })
  totalPrice: number;

  @Column()
  memberName: string;

  @Column({ nullable: true })
  memberId: number;

  @Column()
  userId: number;
}
