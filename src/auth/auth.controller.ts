import { Controller, Post, Body, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from './auth.dto';
import { UserService } from '../user/user.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { Request } from 'express';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterDto) {
    return {
      code: 0,
      message: '注册成功',
      data: await this.authService.register(dto),
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto) {
    return {
      code: 0,
      message: '登录成功',
      data: await this.authService.login(dto),
    };
  }

  @Post('lock-status')
  @UseGuards(JwtAuthGuard)
  async lockStatus(@Req() req: Request) {
    const userId = (req as any).user.id;
    const has = await this.userService.hasLockPassword(userId);
    return { code: 0, hasPassword: has };
  }

  @Post('set-lock-password')
  @UseGuards(JwtAuthGuard)
  async setLockPassword(@Req() req: Request, @Body() body: { password: string }) {
    const userId = (req as any).user.id;
    await this.userService.setLockPassword(userId, body.password);
    return { code: 0, message: '密码设置成功' };
  }

  @Post('verify-lock-password')
  @UseGuards(JwtAuthGuard)
  async verifyLockPassword(@Req() req: Request, @Body() body: { password: string }) {
    const userId = (req as any).user.id;
    const ok = await this.userService.verifyLockPassword(userId, body.password);
    return { code: ok ? 0 : 1, message: ok ? '验证成功' : '密码错误' };
  }
}
