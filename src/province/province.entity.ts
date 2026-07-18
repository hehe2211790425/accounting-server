import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('province')
export class Province {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column()
  shortName: string;

  @Column({ default: 0 })
  sortOrder: number;
}
