# Báo cáo hoàn thành – Phase 1 Backend (English Learning Platform)

Đặc tả: [BACKEND_IMPLEMENTATION_SPEC.md](../BACKEND_IMPLEMENTATION_SPEC.md). Kết quả dưới đây là output thật của các lệnh đã chạy trên commit `4c77abf` (HEAD) trên máy phát triển (Windows, Node 26.13, pnpm 12.16.1, PostgreSQL 18 disposable trong Docker tại `127.0.0.1:55433`). Không có Redis nào được dùng.

## 1. Đánh giá repository

- Stack có sẵn: NestJS 12, TypeScript strict ESM/NodeNext, TypeORM + PostgreSQL, Zod config, Vitest/Supertest, Oxlint, Husky/commitlint, Observe. Giữ nguyên toàn bộ; không đổi ORM/package manager/framework.
- Tái sử dụng: config boundary, logger, throttler, ValidationPipe, bootstrap, health, harness test schema-isolated, CI/Docker.
- Điều chỉnh kiến trúc có chủ đích (ghi ở [DECISIONS.md](../engineering/DECISIONS.md) ADR-005/006/010–019): envelope mới; bỏ `/auth/register`, `/users/me`, `/auth/*` cũ (spec §5.8); refresh token chuyển từ body sang cookie HttpOnly; bảng `users`/`auth_sessions` được ALTER bằng migration (giữ dữ liệu cũ); `JWT_REFRESH_SECRET` bị loại bỏ.
- Dependency mới: `exceljs` (XLSX), `@types/multer` (dev). CSV parser, ZIP guard, cookie parser tự viết.

## 2. Tính năng đã triển khai

Authentication (login, refresh rotation + replay-revoke family, logout, logout-all, me, change-password, ép đổi mật khẩu lần đầu, throttling PostgreSQL), RBAC (SUPER_ADMIN/ADMIN/LEARNER, permission matrix tập trung, guard fail-closed), User management (list/search/filter/sort/paginate, create, update, status, role, archive/restore, bulk, last-SUPER_ADMIN), Categories (CRUD, slug, status, archive/restore, usage counts, seed 12 chủ đề), Vocabulary (Entry→Sense→Example, create atomic, PUT với version + xóa tường minh, status/archive/restore/bulk, filter Sense-level, options), Dashboard (5 endpoint, aggregate SQL), Templates CSV/XLSX, Import (upload→mapping→validate→preview→confirm, history, rows, error-report, expiry/retention), Audit log transactional, Swagger, Health, seeders.

Endpoint chính (prefix `/api/v1`): xem [API.md](../api/API.md). Tổng 51 route (42 path OpenAPI), tag: Admin Authentication, Admin Users, Admin Dashboard, Vocabulary, Vocabulary Categories, Vocabulary Imports, Health.

## 3. Database

Migrations (`src/database/migrations`): `1793700000000` (có sẵn), `1793800000000-AdminAuthFoundation` (ALTER users/auth_sessions), `…001-AuditAndLoginAttempts`, `…002-VocabularyCatalog`, `…003-VocabularyImports`. Bảng mới: `audit_logs`, `auth_login_attempts`, `vocabulary_categories`, `vocabulary_entries`, `vocabulary_senses`, `vocabulary_examples`, `vocabulary_sense_categories`, `vocabulary_import_batches`, `vocabulary_import_rows`. Ràng buộc: unique `normalized_email`/`normalized_word`/slug/tên category/`token_hash`; unique **partial** `WHERE archived_at IS NULL` (md5) cho identity Sense/Example; CHECK enum/version/sort/archived-consistency; mọi FK nội dung `RESTRICT` (chỉ session và staging rows `CASCADE`); index theo spec §9.5. Migration không import code từ `src` (snapshot bất biến, chạy được dưới mọi runner).

Seeders: `pnpm run db:seed | db:seed:admin | db:seed:categories | db:seed:dev` (chạy từ `dist`). Idempotent; bootstrap SUPER_ADMIN `tuphan694@gmail.com` chỉ khi `ENABLE_DEV_SEED=true` ngoài production (hash Argon2id, `mustChangePassword=true`, không ghi đè tài khoản đã có); production từ chối `ENABLE_DEV_SEED`, mật khẩu `admin123@`/yếu, và bắt buộc `BOOTSTRAP_ADMIN_PASSWORD` mạnh.

## 4. Redis

Đã comment (giữ nguyên để bật lại): `src/infrastructure/cache/cache.service.ts` (toàn bộ), các spec Redis cũ, provider `CacheService` trong `InfrastructureModule`, biến `REDIS_*` trong `env.schema.ts`/`.env.example`, service `redis` + `depends_on` + volume trong `compose.yaml`, service Redis + biến trong `.github/workflows/ci.yml`. Logger không còn tham chiếu secret Redis; `JWT_REFRESH_SECRET` bỏ. Health chỉ kiểm PostgreSQL. Bằng chứng: `test/unit/redis-disabled.spec.ts` (không còn import/biến/service Redis active); ứng dụng thật khởi động và smoke 18/18 trong khi máy có một Redis khác của người dùng ở `127.0.0.1:6379` — `netstat` không thấy kết nối nào từ PID của app tới cổng 6379 và log không có `ECONNREFUSED`/redis. Package `redis` vẫn nằm trong `package.json` (không import) để bật lại không cần cài.

## 5. Kết quả verification (thực tế)

| Hạng mục                        | Lệnh                                         | Kết quả                                                                                                                                                                                                                                               |
| ------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cài dependency                  | `pnpm install --frozen-lockfile`             | PASS (lockfile up to date)                                                                                                                                                                                                                            |
| Typecheck                       | `pnpm run typecheck`                         | PASS                                                                                                                                                                                                                                                  |
| Lint                            | `pnpm run lint`                              | PASS, 0 warning                                                                                                                                                                                                                                       |
| Build                           | `pnpm run build`                             | PASS                                                                                                                                                                                                                                                  |
| Unit                            | `pnpm run test`                              | PASS – 20 file, 269 test                                                                                                                                                                                                                              |
| Integration (DB thật)           | `pnpm run test:integration`                  | PASS – 3 file, 30 test                                                                                                                                                                                                                                |
| HTTP E2E (biên stub)            | `pnpm run test:e2e`                          | PASS – 1 file, 22 test                                                                                                                                                                                                                                |
| Infra E2E (AppModule + DB thật) | `pnpm run test:e2e:infra`                    | PASS – 7 file, 213 test                                                                                                                                                                                                                               |
| Migration                       | `pnpm run db:migrate` (DB mới), chạy lại     | 5 migration thành công; lần 2 “No migrations are pending”                                                                                                                                                                                             |
| Migration revert/legacy         | integration test trên schema disposable      | PASS (up/down/re-apply, dữ liệu boilerplate cũ giữ lại)                                                                                                                                                                                               |
| Seed                            | `pnpm run db:seed` ×2                        | 12 categories + admin; lần 2 không đổi gì                                                                                                                                                                                                             |
| Smoke runtime                   | `node dist/main.js` + `scripts/smoke.mjs`    | PASS 18/18 (gồm 31 bước §41.2), Swagger `/docs` 200                                                                                                                                                                                                   |
| Hiệu năng import                | infra e2e                                    | 2.000 dòng: upload+map+validate ≈ 0,7 s, confirm ≈ 1,2 s                                                                                                                                                                                              |
| Format                          | `prettier --check` trên mọi file thuộc dự án | PASS; `pnpm run format:check` toàn repo báo lỗi chỉ ở file untracked có sẵn của người dùng (`.claude/`, `.agents/`, `skills-lock.json`, file spec) – không phải file tôi tạo                                                                          |
| Docker image                    | `docker build .`                             | **BLOCKED**: `pnpm install` trong container lỗi `invalid peer certificate: UnknownIssuer` (TLS interception của máy; cần build secret `registry_ca`, xem Dockerfile). Chạy lại: `docker build --secret id=registry_ca,src=<ca.pem> .` hoặc để CI chạy |

Mọi số liệu §5 chạy lại trên `4c77abf` sau commit `fix(security)`: build, db:migrate ×2 (lần 2 “No migrations are pending”), db:seed ×2, `node dist/main.js` + smoke 18/18, kiểm tra `netstat` (0 kết nối tới 6379 từ PID app) và log (0 dòng redis/ECONNREFUSED).

Review độc lập (2 subagent, read-only): code review + security review. Đã sửa trong `fix(security)` và `test(security)`; test hồi quy **tồn tại** cho: ZIP bomb header giả (unit), race đoán mật khẩu login (12 request song song → đúng 3 verdict), throttle change-password, miễn trừ account-cap cho thiết bị đã biết, bulk không phân biệt admin ẩn/id không tồn tại, hạ vai trò xóa credential, recheck category lúc confirm, giới hạn sense/example của planner (unit), cap upload song song, giữ thông điệp lỗi tùy biến (confirm batch FAILED, cap upload), text 2000/1000 ký tự ngẫu nhiên qua unique index md5 (đã chứng minh index btree thô cũ báo lỗi 54000 với đúng dữ liệu này). **Không có test riêng** cho: loại bỏ email trong thông điệp trùng, `FOR NO KEY UPDATE` (chống deadlock refresh↔mutation), `FOR SHARE` khi kiểm category, thứ tự khóa catalog toàn cục — các thay đổi này chỉ được các suite hiện có chạy qua, không được chứng minh riêng.

## 6. Hạn chế và việc còn lại

- Docker build chưa xác minh trên máy này (xem trên); CI vẫn chạy bước đó.
- Chưa kiểm: nhiều instance thật, TLS DB, hành vi cookie/CSRF trên trình duyệt thật (chỉ kiểm Origin/flags), hiệu năng ngoài 2.000 dòng/5 MB; không có `pg_trgm` nên tìm kiếm `ILIKE %x%` quét tuần tự khi dữ liệu rất lớn (ghi nhận, chưa cần ở Phase 1).
- Throttler toàn cục in-memory theo từng instance (đã ghi trong tài liệu); login/đổi mật khẩu dùng PostgreSQL nên dùng chung nhiều instance. Sau reverse proxy phải đặt `APP_TRUST_PROXY` đúng, nếu không mọi client chung một IP.
- Chính sách có chủ đích: SUPER_ADMIN có thể vô hiệu hóa/archive SUPER_ADMIN khác (không phải người cuối cùng, không tự thân); không có endpoint xem audit (spec không yêu cầu); `NODE_ENV` quyết định các guard production – deploy phải đặt `NODE_ENV=production`.
- Tìm kiếm Vocabulary theo từ và nghĩa; không tìm trong ví dụ (documented).
- Yêu cầu tích hợp frontend: `credentials: 'include'` cho refresh/logout, xử lý `PASSWORD_CHANGE_REQUIRED`, gửi `version` và khai báo `removedSenseIds/removedExampleIds` khi PUT, nhận file download qua `Content-Disposition` (được expose trong CORS).

### Phát hiện review chưa sửa / quyết định giữ nguyên

- Hai request change-password đồng thời cùng mật khẩu hiện tại đều thành công (khóa lấy sau bước verify).
- Lỗi `40P01`/`40001` vẫn trả 500; deadlock thoáng qua trong confirm import vẫn đánh dấu batch `FAILED` vĩnh viễn (không retry).
- `NODE_ENV` mặc định `development` và `env_file` của compose ghi đè giá trị của image: nếu deploy bằng template `.env.example`, các guard production (cookie Secure, tắt Swagger, từ chối seed dev) không bật. Phải đặt `NODE_ENV=production`.
- Email bootstrap mặc định `tuphan694@gmail.com` là địa chỉ cá nhân thật (spec yêu cầu); seed dev không bị giới hạn ở host loopback — đừng bật `ENABLE_DEV_SEED` trên máy tiếp xúc mạng.
- SUPER_ADMIN có thể archive/vô hiệu hóa SUPER_ADMIN khác (không phải người cuối); chính sách này chưa được xác nhận với chủ sản phẩm.
- Migration `1793800000002` đã được sửa sau commit đầu tiên của nó (index md5/hash). Chỉ DB disposable của tôi chạy bản cũ; ai đã chạy `db:migrate` ở commit trước `6e07b82` phải tạo lại DB.

## 7. Git

Commit trực tiếp trên `main` theo yêu cầu người dùng, mỗi milestone một Conventional Commit, chỉ stage file cụ thể (không `.env`, `dist`, `coverage`, `.agents`, `.claude`, `skills-lock.json`, file spec): `chore(redis)`, `refactor(common)`, `feat(database)`, `feat(auth)`, `feat(users)`, `feat(vocabulary)`, `feat(import)`, `test(database)`, `docs(api)`, `fix(security)`. Không push/tag/deploy.

`AGENTS.md` và `CLAUDE.md` đã được rà soát: chỉ là entrypoint trỏ tới `docs/engineering/*` (đã cập nhật) nên không cần đổi. `docs/BACKEND_IMPLEMENTATION_SPEC.md` vẫn untracked trong khi API.md/báo cáo này link tới nó — người dùng quyết định có commit hay không. Container test `phase1-test-pg` (postgres:18, `127.0.0.1:55433`) vẫn chạy; gỡ bằng `docker rm -f phase1-test-pg` khi không cần.

Tiến độ milestone: [PHASE1_PROGRESS.md](PHASE1_PROGRESS.md). Ma trận test: [TEST_MATRIX.md](TEST_MATRIX.md).
