# Kế hoạch triển khai và acceptance gates

n> Đã được thay thế bởi Phase 1: xem [PHASE1_PROGRESS.md](PHASE1_PROGRESS.md) và [FINAL_REPORT.md](FINAL_REPORT.md). Giữ lại làm lịch sử.

Ngày audit: 03/11/2026. Repository chưa có commit, toàn bộ source đầu vào là untracked trên `master`; không được xem untracked là file có thể xoá. Không commit, push hoặc triển khai production.

## Baseline đã đọc

| Finding                | Existing state                                                                               | Action                                | Reason / Risk                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------ |
| Runtime/framework      | Nest 12, TypeScript 6, ESM/NodeNext; pnpm lockfile hiện hữu                                  | Giữ major và module system            | Import runtime cần `.js`; build rootDir src cho output dist/main.js và dist/database |
| Source                 | AppController/AppService Hello World; ObserveModule đã có                                    | Giữ route và Observe instrumentation  | Tránh regression hành vi có sẵn                                                      |
| Config                 | Bootstrap đọc PORT và Observe từ process.env; chưa có ConfigModule/Zod trong package đầu vào | Bổ sung boundary typed duy nhất       | Không giả định lời mô tả về config đã phản ánh source                                |
| Persistence/auth/cache | Chưa có                                                                                      | Implement thật cùng migrations/tests  | Không claim hoàn thành khi chỉ tạo cấu trúc                                          |
| Tests/tooling          | Vitest 4, Supertest, Oxlint, Prettier; strict TypeScript                                     | Giữ runner/linter, mở rộng checks     | Không thêm ESLint/Jest cạnh tranh                                                    |
| Git                    | No commits yet; mọi file đầu vào untracked                                                   | Bảo toàn; ghi inventory cuối          | git diff đơn thuần không bao phủ untracked                                           |
| Hạ tầng/docs           | README mặc định; AGENTS chứa Observe instructions; chưa Docker/CI                            | Hợp nhất governance, thêm runbooks/CI | Không xoá hướng dẫn Observe                                                          |

Baseline command outputs và verification cuối do tác nhân điều phối ghi trong [FINAL_REPORT.md](FINAL_REPORT.md); không coi việc đọc source là bằng chứng pass.

## Milestones

| Phase | Deliverable                  | Acceptance checks                                             | Progress                                                                          |
| ----- | ---------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 0     | Audit source/config/deps/Git | Đọc spec, inventory, versions, baseline checks                | PASS: audit/source/Git/baseline preserved                                         |
| 1     | Governance Codex + Claude    | Hai entrypoints cùng liên kết SSOT, giữ Observe               | PASS: Codex/Claude SSOT, Observe preserved, links checked                         |
| 2     | Architecture/tooling/hooks   | Feature-first; lint/format/typecheck; hooks đúng pnpm         | PASS: lint/typecheck/build/commitlint; hooks .husky/_ activated                   |
| 3     | Typed centralized config     | Zod fail-fast, precedence, safe env examples, tests           | PASS: config30 cases; safe parser and env setup verified                          |
| 4     | HTTP bootstrap/security      | Prefix, DTO validation, envelopes, safe errors/CORS/Helmet    | PASS: HTTP21 tests; DTO/envelopes/headers/CORS/limits                             |
| 5     | Postgres/TypeORM             | synchronize=false, migration CLI ESM, isolated tests          | PASS: real PG migrations/CLI apply/revert/idempotence/no drift                    |
| 6     | Health/logging/lifecycle     | live independent DB; ready bounded; structured logs; shutdown | PASS: real dependency outage, structured logs, SIGTERM shutdown                   |
| 7     | Users                        | Mapping, uniqueness, pagination, admin/self boundaries        | PASS: real admin CRUD/profile/pagination/constraint tests                         |
| 8     | Auth/RBAC                    | Argon2id, token rotation/revocation, negative tests           | PASS: real Argon2/JWT/rotation/replay/concurrency/logout/RBAC                     |
| 9     | Redis/cache                  | Namespace/TTL, lifecycle, outage policy, integration tests    | PASS: cache units + real Redis set/get/TTL/invalidation                           |
| 10    | OpenAPI                      | DTO/envelope/bearer spec + production gating                  | PASS: generated OpenAPI + production docs404                                      |
| 11    | Quality/CI                   | Unit/integration/E2E; safe disposable DB migration            | PASS: unit88, HTTP21, integration6, infraE2E8; CI configured (hosted run SKIPPED) |
| 12    | Docker/deploy                | Multi-stage/non-root, healthcheck, Compose/runbooks           | PASS: nonroot image build/smoke/security inspection/outage/shutdown               |
| 13    | Hardening/report             | Rerun gates, review files, full section 20 tables             | PASS: final gates, review, matrix, full inventory and section20 report            |

Mỗi phase đi qua implement → targeted tests → review → cập nhật trạng thái. Thiếu Docker/network/secret phải ghi BLOCKED với lệnh tái kiểm tra; không thay bằng PASS.
