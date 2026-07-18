import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Province } from './province.entity';

const ORDERED_PROVINCES: { name: string; shortName: string }[] = [
  { name: '江西', shortName: '赣' },
  { name: '广东', shortName: '粤' },
  { name: '湖北', shortName: '鄂' },
  { name: '湖南', shortName: '湘' },
  { name: '安徽', shortName: '皖' },
  { name: '上海', shortName: '沪' },
  { name: '江苏', shortName: '苏' },
  { name: '浙江', shortName: '浙' },
  { name: '福建', shortName: '闽' },
  { name: '北京', shortName: '京' },
  { name: '河南', shortName: '豫' },
  { name: '山东', shortName: '鲁' },
  { name: '山西', shortName: '晋' },
  { name: '天津', shortName: '津' },
  { name: '河北', shortName: '冀' },
  { name: '广西', shortName: '桂' },
  { name: '海南', shortName: '琼' },
  { name: '贵州', shortName: '黔' },
  { name: '陕西', shortName: '陕' },
  { name: '四川', shortName: '川' },
  { name: '重庆', shortName: '渝' },
  { name: '云南', shortName: '滇' },
  { name: '辽宁', shortName: '辽' },
  { name: '黑龙江', shortName: '黑' },
  { name: '吉林', shortName: '吉' },
  { name: '宁夏', shortName: '宁' },
  { name: '甘肃', shortName: '甘' },
  { name: '内蒙古', shortName: '蒙' },
  { name: '新疆', shortName: '新' },
  { name: '青海', shortName: '青' },
  { name: '西藏', shortName: '藏' },
];

@Injectable()
export class ProvinceService implements OnModuleInit {
  constructor(
    @InjectRepository(Province)
    private readonly provinceRepository: Repository<Province>,
  ) {}

  async onModuleInit() {
    const count = await this.provinceRepository.count();
    if (count === 0) {
      const provinces = ORDERED_PROVINCES.map((p, index) => ({
        name: p.name,
        shortName: p.shortName,
        sortOrder: index,
      }));
      await this.provinceRepository.insert(provinces);
      console.log('Seeded 31 province records.');
    }
  }

  async getAll(): Promise<Province[]> {
    return this.provinceRepository.find({ order: { sortOrder: 'ASC' } });
  }
}
