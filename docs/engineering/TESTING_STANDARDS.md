# Chuẩn kiểm thử

Giữ Vitest + Supertest. MUST test behavior, không chỉ implementation details hoặc coverage; không mock logic đang được chứng minh, không sửa test để hợp thức hoá bug.

| Layer        | Phạm vi                                                               | Command                                               |
| ------------ | --------------------------------------------------------------------- | ----------------------------------------------------- |
| Unit         | Config, business invariants, mapper, token/cache failures             | `pnpm run test`                                       |
| Integration  | Postgres constraints/transactions/migrations/seeders (không Redis)    | `pnpm run test:integration`                           |
| HTTP E2E     | Real HTTP bootstrap/DTO/error/OpenAPI; external boundaries stubbed    | `pnpm run test:e2e`                                   |
| Infra E2E    | Actual AppModule/Postgres/auth/guards/rotation/concurrency/users/RBAC | `pnpm run test:e2e:infra`                             |
| Static/build | Formatting, linter, typing và ESM runtime artifact                    | `pnpm run format:check`, `lint`, `typecheck`, `build` |

MUST cân nhắc happy path, malformed/unknown input, boundary/duplicate, 404/409, 401/403, dependency outage và concurrent/replayed refresh. Regression test tái hiện lỗi trước fix. Deterministic fixtures; không shared mutable state hoặc external production network.

Integration DB MUST tách dev/prod, có tên test rõ và fixture cleanup giới hạn. Không drop developer DB, không `synchronize: true`, không migration revert trên dữ liệu người dùng. Apply schema bằng migrations, kiểm tra apply lần hai và revert trên disposable DB.

MUST chạy command trước khi báo PASS; log command, exit code, count/cases và blocker. Không gọi mocked E2E là real PostgreSQL integration. Thiếu service đánh dấu BLOCKED/SKIPPED kèm lý do. Không để `.only`/skip vô ý; coverage không phải correctness proof. [TEST_MATRIX.md](../implementation/TEST_MATRIX.md) giữ mapping scenarios/evidence.
