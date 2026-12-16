/**
 * Tạo tài khoản Super Admin (phase 5 doc mục 3.2): `npm run build && npm run admin:create`.
 * Production không seed tài khoản nào nên cần script này để có Super Admin đầu tiên.
 * Đọc ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD nếu có, thiếu thì hỏi trên terminal.
 * Email đã tồn tại thì báo lỗi, không ghi đè.
 */
import { NestFactory } from '@nestjs/core';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { AppModule } from '../app.module';
import { AppException } from '../common/errors';
import { AdminUsersService } from '../modules/users/admin-users.service';
import {
  type AdminField,
  type AdminInput,
  adminInputErrors,
  adminInputFromEnv,
  toAdminDto,
} from './admin-input';

const LABELS: Record<AdminField, string> = {
  fullName: 'Họ tên',
  email: 'Email',
  password: 'Mật khẩu',
};
const FIELDS = Object.keys(LABELS) as AdminField[];

/** Hỏi một dòng. `hidden`: không hiện ký tự đang gõ (mật khẩu) */
function ask(label: string, hidden = false): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk: Buffer, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.on('SIGINT', () => {
      process.stdout.write('\nĐã hủy.\n');
      process.exit(130);
    });
    rl.question(`${label}: `, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });
    muted = hidden;
  });
}

async function askField(field: AdminField): Promise<string> {
  const hidden = field === 'password';
  for (;;) {
    const value = await ask(LABELS[field], hidden);
    const error = (await adminInputErrors({ [field]: value }))[field];
    if (error) {
      console.error(`  ${error}`);
    } else if (hidden && (await ask('Nhập lại mật khẩu', true)) !== value) {
      console.error('  Mật khẩu xác nhận không khớp.');
    } else {
      return value;
    }
  }
}

async function collectInput(): Promise<AdminInput> {
  const input = adminInputFromEnv(process.env);
  for (const field of FIELDS.filter((name) => input[name] === undefined)) {
    if (!process.stdin.isTTY) {
      throw new Error(
        'Không có terminal để hỏi. Đặt đủ ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD.',
      );
    }
    input[field] = await askField(field);
  }
  const errors = Object.entries(await adminInputErrors(input));
  if (errors.length > 0) {
    throw new Error(
      errors
        .map(([field, message]) => `${LABELS[field as AdminField]}: ${message}`)
        .join('\n'),
    );
  }
  return input as AdminInput;
}

async function main(): Promise<void> {
  const input = await collectInput();
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
    abortOnError: false,
  });
  try {
    // actorId 0: chạy từ dòng lệnh, không có người dùng nào đang đăng nhập
    const user = await app
      .get(AdminUsersService, { strict: false })
      .create(toAdminDto(input), 0);
    console.log(`Đã tạo Super Admin ${user.email} (id ${user.id}).`);
  } finally {
    await app.close();
  }
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    const detail = error instanceof AppException ? error.errors : undefined;
    console.error(
      detail?.length
        ? detail.map((item) => item.message).join('\n')
        : (error as Error).message,
    );
    process.exit(1);
  },
);
