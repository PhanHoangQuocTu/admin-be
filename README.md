# Admin Console API

`admin-be` là backend NestJS và PostgreSQL của Admin Console. API quản lý người dùng, quản trị viên, vai trò, phiên đăng nhập và hoạt động tài khoản. OpenAPI mô tả hợp đồng HTTP dùng chung với `admin-fe`.

## Khởi động nhanh

Cần Node 26, pnpm 12.16.1, Git và Docker Compose. Lệnh hạ tầng phụ thuộc môi trường; [report](docs/implementation/FINAL_REPORT.md) ghi verification thực tế.

```sh
pnpm install --frozen-lockfile
pnpm run env:init
docker compose up -d postgres
docker compose ps
pnpm run build
pnpm run db:migrate
# Local: thiết lập BOOTSTRAP_ADMIN_EMAIL và BOOTSTRAP_ADMIN_PASSWORD trong .env.
# Bật ENABLE_DEV_SEED=true trước khi tạo SUPER_ADMIN.
pnpm run db:seed:admin
pnpm run start:dev
```

`env:init` tạo `.env` local với secrets ngẫu nhiên mà không in ra log; bảo toàn giá trị custom hiện có và điền secrets còn trống/placeholder. Đọc `.env.example` để cấu hình đúng môi trường. Không dùng credentials local trong production.

Khi cổng PostgreSQL mặc định bị chiếm, đặt `DB_PORT=55432` trong `.env` trước khi chạy Compose. Chạy `admin-fe` ở cổng `3001` và mở `/vi/auth`. Lần đăng nhập đầu yêu cầu nhập họ tên, đổi mật khẩu và đăng nhập lại. Sau khi cấp tài khoản, gỡ mật khẩu bootstrap khỏi cấu hình và đặt lại `ENABLE_DEV_SEED=false`.

## Tài khoản và hoạt động

- `SUPER_ADMIN` quản lý người dùng và quản trị viên. `ADMIN` quản lý người dùng. `GET /api/v1/admin/roles` trả ma trận quyền do backend áp dụng.
- `SUPER_ADMIN` có quyền `audit:read` để xem danh sách và chi tiết qua `GET /api/v1/admin/audit-logs` và `GET /api/v1/admin/audit-logs/:id`. Danh sách dùng `nextCursor`, mặc định 50 sự kiện mỗi lần. Bộ lọc thời gian dùng khoảng `[from, to)`. Bộ lọc `targetId` bao gồm cả thay đổi hàng loạt.
- Chạy migration trước khi phát hành để tạo chỉ mục GIN cho danh sách ID trong thao tác hàng loạt. PostgreSQL dựng chỉ mục trong transaction theo quy ước của dự án. Với bảng audit lớn, chọn khung giờ ít ghi vì thao tác tạo chỉ mục có thể chặn ghi cho đến khi transaction hoàn tất.
- `GET /api/v1/admin/users` hỗ trợ lọc theo loại tài khoản và sắp xếp theo lần cập nhật hoặc đăng nhập gần nhất. Các cột thời gian trả về UTC.
- User Tracking thống kê đăng nhập theo cửa sổ 30 hoặc 60 phút và tài khoản mới theo ngày. Số đăng nhập người dùng sẽ xuất hiện khi ứng dụng người dùng tích hợp nguồn xác thực.
- Database nâng cấp từ phiên bản cũ dùng migration mới để gỡ module từ vựng. Xem quy trình kiểm tra dữ liệu và rollback trong [Deployment](docs/operations/DEPLOYMENT.md).

Health tổng hợp: `http://localhost:3000/health`; liveness `/api/v1/health/live`, readiness `/api/v1/health/ready`. Cron tự kiểm tra vào phút 00 mỗi giờ và ghi structured logs; chi tiết [Health checks](docs/operations/HEALTH.md). Swagger: `http://localhost:3000/docs` khi enabled ngoài production.

```sh
pnpm run format:check
pnpm run lint
pnpm run typecheck
pnpm run build
pnpm run test
pnpm run test:e2e
```

Smoke trên instance local/disposable đang chạy: `node scripts/smoke.mjs http://127.0.0.1:3000`. Script tạo account thử ngẫu nhiên và kiểm tra auth/profile/RBAC/rotation/logout; không hướng script vào production trong task này.

Integration/infra E2E cần PostgreSQL disposable có tên DB kết thúc `_test` và `RUN_INFRA_TESTS=true` (không cần Redis); đọc [LOCAL_SETUP](docs/operations/LOCAL_SETUP.md) để không dùng nhầm dữ liệu dev.

## Tài liệu

| Tài liệu                                              | Nội dung                                         |
| ----------------------------------------------------- | ------------------------------------------------ |
| [Local setup](docs/operations/LOCAL_SETUP.md)         | Tools, secrets, service addresses, tests         |
| [API](docs/api/API.md)                                | Auth, tài khoản, phân quyền, theo dõi hoạt động  |
| [Docker](docs/operations/DOCKER.md)                   | Compose, volumes, production image               |
| [Deployment](docs/operations/DEPLOYMENT.md)           | Migration job, rollout, smoke, rollback          |
| [Security](docs/operations/SECURITY.md)               | Threat model, secrets, operator responsibilities |
| [Troubleshooting](docs/operations/TROUBLESHOOTING.md) | Config, Postgres, ESM, Docker                    |
| [Engineering SSOT](docs/engineering/README.md)        | Chuẩn dùng chung Codex/Claude                    |

## Observe và Git

Giữ NestJS Observe instrumentation. Kết nối tài khoản là tuỳ chọn; operator chạy `npx @nestjs/observe link` để cấu hình `OBSERVE_APP_KEY`/`OBSERVE_APP_SECRET`. Không đưa credentials vào Git; điều tra production theo [AGENTS.md](AGENTS.md).

Commit dùng Conventional Commits như `feat(auth): add refresh token rotation`. Hooks kiểm tra staged files/message, không tự commit/push. License ứng dụng giữ `UNLICENSED` trong package đầu vào.
