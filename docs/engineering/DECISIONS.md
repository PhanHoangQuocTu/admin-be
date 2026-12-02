# Quyết định và trade-offs

| ID      | Quyết định                                                            | Lý do / Giới hạn                                                                                              |
| ------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ADR-001 | Giữ NestJS 12, ESM/NodeNext, Vitest, Oxlint                           | Preserve runtime/tooling đầu vào; không đổi CJS/Jest/ESLint để chữa CLI                                       |
| ADR-002 | Feature-first modular monolith                                        | Keep domain rules with the module that owns them                                                              |
| ADR-003 | Config/parser chung cho Nest và CLI                                   | Tránh precedence/validation drift; scripts ngoài runtime có env boundary riêng                                |
| ADR-004 | Explicit migration job, synchronize/migrationsRun false               | Tránh schema race khi rollout nhiều replicas                                                                  |
| ADR-005 | Access Bearer; refresh opaque trong cookie HttpOnly                   | **Thay thế** quyết định cũ (refresh trong body). CSRF: SameSite + Origin allow-list; spec §6.6 yêu cầu cookie |
| ADR-006 | Auth and audit in PostgreSQL                                          | Redis is optional infrastructure, disabled by default                                                         |
| ADR-007 | In-memory rate limit cho từng instance                                | Multi-replica cần gateway/distributed throttle; không claim distributed                                       |
| ADR-008 | Docker local loopback ports, named volumes                            | Không expose data services công khai, không xoá volumes tự động                                               |
| ADR-009 | Governance SSOT, root entrypoints song song                           | Tránh Codex/Claude divergence; hooks/CI là checks kỹ thuật                                                    |
| ADR-010 | Conventional Commits                                                  | Commit only on request and keep secrets out of Git                                                            |
| ADR-011 | Standard HTTP envelope, including field errors                        | Stable error codes map to localized UIs and consistent HTTP status                                            |
| ADR-012 | Authentication APIs at `/admin/auth/*`                                | Account provisioning is restricted to authorized operators                                                    |
| ADR-013 | Centrally defined roles and permissions                               | `LEARNER` remains the API code for ordinary users                                                             |
| ADR-014 | Access token mang `authVersion`; principal dựng lại từ DB mỗi request | Đổi role/status/mật khẩu có hiệu lực ngay; chi phí: 2 query nhẹ/request                                       |
| ADR-015 | Login throttling bền trong Postgres (cặp email+IP, IP, email)         | Không khóa vĩnh viễn; đúng với nhiều instance; cleanup bằng cron                                              |
| ADR-020 | Actor-scoped account activity and first-time admin setup              | Track sign-in separately from profile edits. Commit name, password, audit and session revocation together.    |
| ADR-021 | Remove legacy content module with a forward migration                 | Preserve migration history and guard against deleting nonempty tables.                                        |

Khi implementation thay đổi policy, cập nhật dòng liên quan với evidence. Không coi quyết định là bằng chứng test pass.

Nguồn API chính thức: [Nest configuration](https://docs.nestjs.com/techniques/configuration), [Nest rate limiting](https://docs.nestjs.com/security/rate-limiting), [TypeORM migrations](https://typeorm.io/docs/advanced-topics/migrations/), [Husky CI/production](https://typicode.github.io/husky/how-to.html).
