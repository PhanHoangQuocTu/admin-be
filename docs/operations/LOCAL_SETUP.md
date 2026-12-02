# Thiết lập local

Prerequisites: Node 26, pnpm 12.16.1, Git, Docker Engine/Desktop đang chạy và Compose v2. Pin pnpm theo `packageManager`; không tạo lockfile npm/yarn thứ hai.

1. `pnpm install --frozen-lockfile`.
2. `pnpm run env:init`: tạo/điền `.env` với local secrets, không in giá trị, giữ custom values hiện có. Đối chiếu `.env.example` để edit env hiện hữu.
3. `docker compose up -d postgres` (Redis đã tắt ở Phase 1); `docker compose ps`, chờ healthy.
4. `pnpm run build` trước compiled migration CLI, rồi `pnpm run db:migrate:show`, `pnpm run db:migrate`, `pnpm run db:migrate:show`.
5. Cấp tài khoản đầu tiên qua `pnpm run db:seed:admin`. Seed giữ nguyên mật khẩu, vai trò và trạng thái của một email đã tồn tại.
6. `pnpm run start:dev`. GET `/api/v1/health/live`, `/api/v1/health/ready`; Swagger `/docs` ngoài production nếu enabled.

| Caller              | DB_HOST                | Port                                  |
| ------------------- | ---------------------- | ------------------------------------- |
| App trên host       | localhost              | Host DB_PORT                          |
| App Compose profile | postgres               | 5432 nội bộ, Compose override         |
| Production          | Environment deployment | Không publish data services công khai |

APP_HOST=0.0.0.0 cần trong container. Không bật trust proxy nếu chưa có trusted reverse-proxy topology.

## Test isolation

Integration và infra E2E opt-in RUN_INFRA_TESTS=true, DB suffix `_test`; không trỏ DB chứa dữ liệu quan trọng. Tạo test database với username đúng `.env`:

```sh
docker compose exec postgres createdb -U <DB_USERNAME> admin_console_test
```

Trong terminal PowerShell test riêng:

```powershell
$env:NODE_ENV = 'test'
$env:DB_DATABASE = 'admin_console_test'
$env:RUN_INFRA_TESTS = 'true'
pnpm --env-file .env run test:integration
pnpm --env-file .env run test:e2e:infra
```

POSIX: `NODE_ENV=test DB_DATABASE=admin_console_test RUN_INFRA_TESTS=true pnpm --env-file .env run test:integration`; thay script cuối bằng `test:e2e:infra` cho real HTTP suite. `--env-file .env` cấp DB_USERNAME/DB_PASSWORD tường minh cho safety guard, còn biến shell test override giá trị file. Không chỉ set tên DB mà bỏ NODE_ENV hoặc credentials. Dùng terminal riêng và đóng/reset các biến test trước khi quay về development.

Schema migrations/cleanup chỉ trên DB test có guard; không bỏ guard. Mock-boundary E2E: `pnpm run test:e2e`; report phân biệt suite thật và mocked.

## Tạo migration khi entity thay đổi

```sh
pnpm run build
pnpm run db:migrate:generate src/database/migrations/MeaningfulName
pnpm run build
```

Lệnh dùng compiled DataSource. Build trước khi tạo migration, review SQL rồi đăng ký class mới trong `src/database/database.options.ts` và build lại. TypeORM trả `No changes in database schema were found` với exit code 1 khi schema đã khớp. Chỉ generate/revert trên DB local hoặc database test đã xác định.

Quality: format:check, lint, typecheck, build, test. `pnpm run format` ghi files, không dùng làm CI check. Các lệnh service/migrations chỉ được coi verified khi report có output tương ứng.

## Cấp tài khoản SUPER_ADMIN đầu tiên

Đặt `BOOTSTRAP_ADMIN_EMAIL` và `BOOTSTRAP_ADMIN_PASSWORD` trong cấu hình riêng tư. Local/test cần `ENABLE_DEV_SEED=true`. Production bắt buộc `ENABLE_DEV_SEED=false` và mật khẩu bootstrap phải đạt chính sách độ mạnh. Seeder dùng Argon2id và đánh dấu tài khoản chờ kích hoạt. Admin nhập họ tên và đổi mật khẩu ở lần đăng nhập đầu. Hệ thống lưu hai thay đổi trong một giao dịch rồi yêu cầu đăng nhập lại. Gỡ mật khẩu bootstrap khỏi môi trường sau khi chạy seed.
