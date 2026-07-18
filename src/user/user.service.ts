import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async findByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { username } });
  }

  async findById(id: number): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  async setLockPassword(id: number, password: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('用户不存在');
    user.lockPassword = password;
    return this.userRepository.save(user);
  }

  async verifyLockPassword(id: number, password: string): Promise<boolean> {
    const user = await this.findById(id);
    if (!user || !user.lockPassword) return false;
    return user.lockPassword === password;
  }

  async hasLockPassword(id: number): Promise<boolean> {
    const user = await this.findById(id);
    return !!(user?.lockPassword);
  }

  async create(username: string, passwordHash: string): Promise<User> {
    const user = this.userRepository.create({ username, passwordHash });
    return this.userRepository.save(user);
  }
}
