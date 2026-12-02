# Thiết lập local

Prerequisites: Node 26, pnpm 12.16.1, Git, Docker Engine/Desktop đang chạy và Compose v2. Pin pnpm theo `packageManager`; không tạo lockfile npm/yarn thứ hai.

1. `pnpm install --frozen-lockfile`.
2. `pnpm run env:init`: tạo/điền `.env` với local secrets, không in giá trị, giữ custom values hiện có. Đối chiếu `.env.example` để edit env hiện hữu.
3. `docker compose up -d postgres` (Redis đã tắt ở Phase 1); `docker compose ps`, chờ healthy.
4. `pnpm run build` trước compiled migration CLI, rồi `pnpm run db:migrate:show`, `pnpm run db:migrate`, `pnpm run db:migrate:show`.
5. Seed (local/test): đặt `ENABLE_DEV_SEED=true` trong `.env`, rồi `pnpm run db:seed` (12 categories + SUPER_ADMIN bootstrap), hoặc từng phần `db:seed:categories`, `db:seed:admin`, `db:seed:dev` (thêm learner/admin mẫu/từ vựng mẫu). Seed idempotent: không ghi đè mật khẩu/role/trạng thái đã đổi.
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
docker compose exec postgres createdb -U <DB_USERNAME> nestjs_boilerplate_test
```

Trong terminal PowerShell test riêng:

```powershell
$env:NODE_ENV = 'test'
$env:DB_DATABASE = 'nestjs_boilerplate_test'
$env:RUN_INFRA_TESTS = 'true'
pnpm --env-file .env run test:integration
pnpm --env-file .env run test:e2e:infra
```

POSIX: `NODE_ENV=test DB_DATABASE=nestjs_boilerplate_test RUN_INFRA_TESTS=true pnpm --env-file .env run test:integration`; thay script cuối bằng `test:e2e:infra` cho real HTTP suite. `--env-file .env` cấp DB_USERNAME/DB_PASSWORD tường minh cho safety guard, còn biến shell test override giá trị file. Không chỉ set tên DB mà bỏ NODE_ENV hoặc credentials. Dùng terminal riêng và đóng/reset các biến test trước khi quay về development.

Schema migrations/cleanup chỉ trên DB test có guard; không bỏ guard. Mock-boundary E2E: `pnpm run test:e2e`; report phân biệt suite thật và mocked.

## Tạo migration khi entity thay đổi

```sh
pnpm run build
pnpm run db:migrate:generate src/database/migrations/MeaningfulName
pnpm run build
```

Lệnh dùng compiled DataSource, nên build trước để entity metadata mới nhất; review SQL rồi build lại để đưa migration mới vào artifact. Nếu không có schema diff, TypeORM báo `No changes in database schema were found` và exit1, không tạo file: đây là kết quả no-drift mong đợi, không phải migration apply failure. Chỉ generate/revert trên DB local/disposable đã xác định.

Quality: format:check, lint, typecheck, build, test. `pnpm run format` ghi files, không dùng làm CI check. Các lệnh service/migrations chỉ được coi verified khi report có output tương ứng.

## Tài khoản SUPER_ADMIN bootstrap (chỉ local/test)

`db:seed:admin` (cần `ENABLE_DEV_SEED=true`, bị từ chối khi `NODE_ENV=production`) tạo SUPER_ADMIN `tuphan694@gmail.com` (đổi bằng `BOOTSTRAP_ADMIN_EMAIL`) với mật khẩu phát triển `admin123@` (hoặc `BOOTSTRAP_ADMIN_PASSWORD` nếu đặt), băm Argon2id và `mustChangePassword=true`. Đăng nhập → `requiresPasswordChange=true` → gọi `POST /api/v1/admin/auth/change-password` (mật khẩu mới ≥ 12 ký tự) → đăng nhập lại. Mật khẩu này chỉ để bootstrap dev, không được đưa vào cấu hình production. Production: đặt `BOOTSTRAP_ADMIN_PASSWORD` mạnh (≥ 12 ký tự, khác mặc định), `ENABLE_DEV_SEED` phải `false`, chạy `db:seed:admin` một lần rồi gỡ biến khỏi môi trường.
