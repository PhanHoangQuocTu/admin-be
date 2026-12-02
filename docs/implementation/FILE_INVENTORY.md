# File inventory (Phase 1)

Inventory của boilerplate cũ đã lỗi thời sau Phase 1 và được thay bằng bản đồ module. Danh sách file chính xác: `git ls-files`.

| Đường dẫn                                             | Vai trò                                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| `src/common/http`, `pagination`, `text`, `validation` | Envelope, error catalog, filter, validation 422, pagination, normalize       |
| `src/config`                                          | Zod env schema và runtime config                                             |
| `src/database`                                        | Entities, migrations, seeds (`seed.ts` CLI), data source                     |
| `src/modules/auth`, `authorization`                   | Login/refresh/logout/password, tokens, throttle, cookie, permissions, guards |
| `src/modules/users`, `audit`                          | Quản lý user admin + audit log                                               |
| `src/modules/vocabulary`                              | Aggregate Entry/Sense/Example, queries, persistence                          |
| `src/modules/vocabulary-categories`                   | Category lifecycle                                                           |
| `src/modules/vocabulary-imports`                      | Template, upload, parse, plan, confirm, history, maintenance                 |
| `src/modules/dashboard`, `health`                     | Read model, health                                                           |
| `test/infra-e2e`, `integration`, `unit`, `setup`      | Test thật (DB disposable), harness                                           |
| `scripts/smoke.mjs`, `init-env.mjs`                   | Smoke runtime, khởi tạo `.env`                                               |
