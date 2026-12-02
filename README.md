# NestJS Backend Boilerplate

Backend modular monolith với NestJS 12, TypeScript strict ESM/NodeNext, PostgreSQL/TypeORM migrations, JWT/Argon2id, RBAC, CSV/XLSX import và OpenAPI (không dùng Redis ở Phase 1). Giữ Hello World hiện có; chuẩn hoá HTTP contract, config typed và Vitest/Supertest.

## Khởi động nhanh

Cần Node 26, pnpm 12.16.1, Git và Docker Compose. Lệnh hạ tầng phụ thuộc môi trường; [report](docs/implementation/FINAL_REPORT.md) ghi verification thực tế.

```sh
pnpm install --frozen-lockfile
pnpm run env:init
docker compose up -d postgres
docker compose ps
pnpm run build
pnpm run db:migrate
# Chỉ local/test: bật seed (ENABLE_DEV_SEED=true trong .env) rồi tạo categories + SUPER_ADMIN bootstrap
pnpm run db:seed
pnpm run start:dev
```

`env:init` tạo `.env` local với secrets ngẫu nhiên mà không in ra log; bảo toàn giá trị custom hiện có và điền secrets còn trống/placeholder. Đọc `.env.example` để cấu hình đúng môi trường. Không dùng credentials local trong production.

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

| Tài liệu                                                       | Nội dung                                         |
| -------------------------------------------------------------- | ------------------------------------------------ |
| [Local setup](docs/operations/LOCAL_SETUP.md)                  | Tools, secrets, service addresses, tests         |
| [API](docs/api/API.md)                                         | Admin API: auth, RBAC, users, vocabulary, import |
| [Docker](docs/operations/DOCKER.md)                            | Compose, volumes, production image               |
| [Deployment](docs/operations/DEPLOYMENT.md)                    | Migration job, rollout, smoke, rollback          |
| [Security](docs/operations/SECURITY.md)                        | Threat model, secrets, operator responsibilities |
| [Troubleshooting](docs/operations/TROUBLESHOOTING.md)          | Config, Postgres, ESM, Docker                    |
| [Engineering SSOT](docs/engineering/README.md)                 | Chuẩn dùng chung Codex/Claude                    |
| [Implementation plan](docs/implementation/BOILERPLATE_PLAN.md) | Phases và acceptance gates                       |
| [Final report](docs/implementation/FINAL_REPORT.md)            | Inventory, versions, tests, blockers             |

## Observe và Git

Giữ NestJS Observe instrumentation. Kết nối tài khoản là tuỳ chọn; operator chạy `npx @nestjs/observe link` để cấu hình `OBSERVE_APP_KEY`/`OBSERVE_APP_SECRET`. Không đưa credentials vào Git; điều tra production theo [AGENTS.md](AGENTS.md).

Commit dùng Conventional Commits như `feat(auth): add refresh token rotation`. Hooks kiểm tra staged files/message, không tự commit/push. License ứng dụng giữ `UNLICENSED` trong package đầu vào.
