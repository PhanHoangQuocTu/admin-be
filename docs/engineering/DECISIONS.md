# Quyết định và trade-offs

| ID      | Quyết định                                                                          | Lý do / Giới hạn                                                                                              |
| ------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ADR-001 | Giữ NestJS 12, ESM/NodeNext, Vitest, Oxlint                                         | Preserve runtime/tooling đầu vào; không đổi CJS/Jest/ESLint để chữa CLI                                       |
| ADR-002 | Feature-first modular monolith, layers vừa đủ                                       | Boilerplate cần reuse thực tế, tránh empty architecture                                                       |
| ADR-003 | Config/parser chung cho Nest và CLI                                                 | Tránh precedence/validation drift; scripts ngoài runtime có env boundary riêng                                |
| ADR-004 | Explicit migration job, synchronize/migrationsRun false                             | Tránh schema race khi rollout nhiều replicas                                                                  |
| ADR-005 | Access Bearer; refresh opaque trong cookie HttpOnly                                 | **Thay thế** quyết định cũ (refresh trong body). CSRF: SameSite + Origin allow-list; spec §6.6 yêu cầu cookie |
| ADR-006 | Redis tắt ở Phase 1; auth/session/import ở Postgres                                 | Spec §4: không phụ thuộc Redis. Config/compose/CI comment lại để bật khi cần cache/queue phân tán             |
| ADR-007 | In-memory rate limit cho từng instance                                              | Multi-replica cần gateway/distributed throttle; không claim distributed                                       |
| ADR-008 | Docker local loopback ports, named volumes                                          | Không expose data services công khai, không xoá volumes tự động                                               |
| ADR-009 | Governance SSOT, root entrypoints song song                                         | Tránh Codex/Claude divergence; hooks/CI là checks kỹ thuật                                                    |
| ADR-010 | Commit theo milestone khi người dùng yêu cầu                                        | Task Phase 1 cho phép Conventional Commits trên `main`, stage file cụ thể, không commit `.env`/artifacts      |
| ADR-011 | Envelope mới (success/statusCode/code/message/data/meta/errors/requestId/timestamp) | Spec §13; thay envelope boilerplate, mã lỗi ổn định + thông điệp tiếng Việt, 422 cho validation               |
| ADR-012 | Loại bỏ `/auth/register`, `/users/me`, `/auth/*` cũ; admin auth ở `/admin/auth/*`   | Spec §5.8: không đăng ký công khai/student flow. Thay đổi hợp đồng có chủ đích                                |
| ADR-013 | Roles SUPER_ADMIN/ADMIN/LEARNER; permission matrix tập trung; guard fail-closed     | LEARNER không có phiên admin; ADMIN chỉ quản lý learner; SUPER_ADMIN không gán/gỡ qua API                     |
| ADR-014 | Access token mang `authVersion`; principal dựng lại từ DB mỗi request               | Đổi role/status/mật khẩu có hiệu lực ngay; chi phí: 2 query nhẹ/request                                       |
| ADR-015 | Login throttling bền trong Postgres (cặp email+IP, IP, email)                       | Không khóa vĩnh viễn; đúng với nhiều instance; cleanup bằng cron                                              |
| ADR-016 | Sense/Example xóa mềm; unique index partial `WHERE archived_at IS NULL`             | Giữ id ổn định cho Lesson/Quiz tương lai; thêm lại nghĩa đã xóa tạo bản ghi mới                               |
| ADR-017 | PUT aggregate + `version` + khai báo xóa tường minh (`removed*Ids`)                 | Chống mất dữ liệu do payload thiếu; 409 khi stale                                                             |
| ADR-018 | Import đồng bộ, staging Postgres, confirm 2 pha (claim → write) + savepoint         | Không queue/Redis; idempotent; revalidate với DB hiện tại; tối đa 5 MB/2.000 dòng                             |
| ADR-019 | `exceljs` cho XLSX; CSV parser, ZIP guard, cookie parser tự viết                    | Ít dependency; kiểm soát giới hạn tài nguyên; formula không bao giờ được thực thi                             |

Khi implementation thay đổi policy, cập nhật dòng liên quan với evidence. Không coi quyết định là bằng chứng test pass.

Nguồn API chính thức: [Nest configuration](https://docs.nestjs.com/techniques/configuration), [Nest rate limiting](https://docs.nestjs.com/security/rate-limiting), [TypeORM migrations](https://typeorm.io/docs/advanced-topics/migrations/), [Husky CI/production](https://typicode.github.io/husky/how-to.html).
