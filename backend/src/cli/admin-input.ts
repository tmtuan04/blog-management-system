import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAdminUserDto } from '../modules/users/dto/create-admin-user.dto';

export type AdminField = 'fullName' | 'email' | 'password';
export type AdminInput = Record<AdminField, string>;

/** Dùng chung ràng buộc và chuẩn hóa (trim, email chữ thường) với UC01, UC14 */
export function toAdminDto(input: Partial<AdminInput>): CreateAdminUserDto {
  return plainToInstance(CreateAdminUserDto, { ...input, role: 'super_admin' });
}

/** Lỗi đầu tiên của từng trường. Rỗng = hợp lệ */
export async function adminInputErrors(
  input: Partial<AdminInput>,
): Promise<Partial<Record<AdminField, string>>> {
  const errors = await validate(toAdminDto(input), { stopAtFirstError: true });
  return Object.fromEntries(
    errors.map((error) => [
      error.property,
      Object.values(error.constraints ?? {})[0],
    ]),
  );
}

/** Giá trị đặt sẵn qua biến môi trường, thiếu biến nào thì hỏi trên terminal */
export function adminInputFromEnv(env: NodeJS.ProcessEnv): Partial<AdminInput> {
  return {
    fullName: env.ADMIN_NAME || undefined,
    email: env.ADMIN_EMAIL || undefined,
    password: env.ADMIN_PASSWORD || undefined,
  };
}
