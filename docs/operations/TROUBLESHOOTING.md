# Xử lý sự cố

| Triệu chứng                       | Kiểm tra / Cách xử lý                                                                                    |
| --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Config fail-fast                  | Đối chiếu tên biến với .env.example, thay placeholder/JWT keys. Không dump .env hoặc in secret vào issue |
| PG auth/role mismatch             | Volume giữ credentials lần init; kiểm tra logs/role có kiểm soát, không tự xoá volume                    |
| Connection refused                | Compose ps/health, port conflict, host vs container DB_HOST                                              |
| Redis không chạy                  | Không phải sự cố: Phase 1 không dùng Redis (ADR-006)                                                     |
| TypeORM ESM import error          | Đúng Node/pnpm, `.js` imports, build trước compiled CLI; không đổi CJS/decorator để né lỗi               |
| Migration pending                 | db:migrate:show rồi explicit migrate đúng DB, không bật synchronize                                      |
| Port conflict                     | Đổi host DB_PORT/APP_PORT; Compose app dùng internal DB 5432                                             |
| Docker named pipe/daemon denied   | Start Desktop Linux containers, kiểm tra quyền; ghi runtime checks BLOCKED                               |
| Swagger production404             | Gating bảo mật, inspect OpenAPI trong dev/test                                                           |
| 401 tokens                        | Kiểm tra type/issuer/audience/expiry/session; login lại, không log token                                 |
| Integration skipped/guard failure | RUN_INFRA_TESTS=true, DB suffix _test và services isolated; không bỏ guard                               |
| Frozen lockfile mismatch          | Đồng bộ package/lock pin version, review; không force/legacy-peer-deps                                   |
| Hook install permission           | Dev deps/Git cần sẵn; CI/HUSKY=0 bỏ hooks, sandbox có thể cấm Git config; report giới hạn                |

Production incident phải dùng Observe traces/logs/metrics theo AGENTS, không suy diễn từ source. Reproduction chỉ sanitized error/command/requestId.
