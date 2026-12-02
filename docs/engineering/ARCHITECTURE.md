# Kiến trúc và ownership

Modular Monolith + feature-first, giữ NestJS 12, Express, TypeScript strict ESM/NodeNext. Tách domain thuần chỉ khi có invariants đáng kể; CRUD không cần domain layer giả.

```mermaid
flowchart LR
  H[HTTP request] --> G[Auth/Roles guards + DTO pipe]
  G --> C[Feature controller]
  C --> S[Application service]
  S --> R[Repository / adapter]
  R --> P[(Postgres)]
  S --> M[Response mapper]
  M --> I[Success interceptor]
  I --> O[HTTP response]
```

| Owner                               | Trách nhiệm                                                  | Không chứa                          |
| ----------------------------------- | ------------------------------------------------------------ | ----------------------------------- |
| `src/config`                        | Zod parser, typed namespaces, bootstrap/CLI bridge           | Business rules                      |
| `src/common`                        | HTTP envelope/filter/decorators và technical shared concerns | User/auth persistence               |
| `src/database`                      | DataSource, persistence entities, reviewed migrations        | Automatic production migration      |
| `src/infrastructure`                | Logger I/O lifecycle (cache/Redis disabled in Phase 1)       | Cross-domain business policy        |
| `src/modules/users`                 | Admin user policies, visibility, status/role/archive, bulk   | Raw credential response             |
| `src/modules/auth`                  | Login/refresh rotation/logout, password policy, throttling   | Client-assigned role                |
| `src/modules/audit`                 | Append-only audit trail (transactional)                      | Business rules                      |
| `src/modules/vocabulary`            | Entry → Sense → Example aggregate, queries, persistence      | Category policy                     |
| `src/modules/vocabulary-categories` | Category lifecycle, usage counts, assignment rules           | Vocabulary writes                   |
| `src/modules/vocabulary-imports`    | Template/upload/mapping/validation/plan/confirm/history      | Direct vocabulary persistence rules |
| `src/modules/dashboard`             | Aggregate-only read model                                    | Writes                              |
| `src/modules/authorization`         | Authentication/Roles guards và decorators                    | Password/token persistence          |
| `src/modules/health`                | Liveness/readiness                                           | Infrastructure secrets/version dump |
| `test`                              | Unit/integration/E2E fixtures và disposable services         | Developer/production data cleanup   |

Module chỉ expose providers cần thiết; giao tiếp qua exported service/public contract. Tránh deep import private implementation. Config/parser và DB options dùng chung cho runtime lẫn migration CLI; không bootstrap Nest chỉ để chạy migration. Migrations không tự chạy trên mọi replica.

Refresh rotation kiểm tra/revoke state atomic trong Postgres (khóa hàng session). Phase 1 không dùng Redis; throttling đăng nhập lưu PostgreSQL, throttler toàn cục in-memory chỉ giới hạn từng instance, cần gateway/distributed store khi nhiều replicas. Route `/admin/vocabulary/*` tĩnh (categories, templates) được đăng ký trước `GET :id` bằng thứ tự import trong `AppModule`.

Hành vi cụ thể và verification được ghi trong [FINAL_REPORT.md](../implementation/FINAL_REPORT.md); tài liệu này không thay thế test evidence.
