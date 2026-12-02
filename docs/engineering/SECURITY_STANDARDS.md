# Chuẩn bảo mật

- MUST secrets qua env/secret manager, fail-fast invalid/placeholder credentials, không log giá trị schema input. `.env` bị ignore; chỉ examples giả trong docs/tests.
- MUST Argon2id, password min 12/max 128 cho admin, role gán ở server (không self-signup, không mass assignment, không lưu password/refresh token thô). Bootstrap SUPER_ADMIN chỉ khi `ENABLE_DEV_SEED=true` ngoài production hoặc bằng `BOOTSTRAP_ADMIN_PASSWORD` mạnh có chủ đích; production từ chối seed dev/mật khẩu mặc định; luôn `mustChangePassword=true`.
- MUST access JWT (HS256 allowlist, issuer/audience/exp, claims `sid`/`role`/`authVersion`); refresh là token opaque 256-bit chỉ lưu sha256 trong Postgres, rotation + replay-revoke family atomic. Refresh qua cookie `HttpOnly`/`Secure`(production)/`SameSite`/`Path` hẹp; endpoint dùng cookie chặn `Origin` ngoài allow-list (CSRF). Không access token trong cookie/query.
- MUST authorize ở server, phân biệt 401/403, scoped self update, ADMIN guards. Không cache credential hoặc quyền nhạy cảm với stale invalidation.
- MUST Helmet, CORS exact allowlist, DTO transform/whitelist/forbid extra fields, body/pagination limits, throttle auth. Trust proxy default off, chỉ bật với topology đáng tin.
- MUST response DTO exclude hashes/internal fields; global errors che SQL/stack/path và diagnostics giữ request ID. Không log body, Authorization, Cookie, password/token/PII.
- MUST least privilege DB, parameterized query, constraints, explicit transactions/migrations. Không expose PG public; local ports bind loopback.
- MUST Swagger production disable/protect; liveness không query critical dependency, readiness không leak details.
- SHOULD TLS ở reverse proxy và DB TLS đã xác minh ở môi trường thực. Không dùng rejectUnauthorized=false để bỏ qua certificate validation.

Threat assumptions và operator actions ở [operations/SECURITY.md](../operations/SECURITY.md). Không tự chạy security scan có network/production side effects hoặc tạo cloud infrastructure.

- MUST mọi route admin khai báo quyết định phân quyền (`@Public()` hoặc `@RequirePermissions()`; thiếu = 403, có test quét metadata); quyền kiểm lại theo trạng thái DB mỗi request (không tin claim cũ).
- MUST import: loại file theo nội dung, giới hạn kích thước/dòng/cột/cell, ZIP-bomb guard, không evaluate công thức, CSV/XLSX xuất ra vô hiệu hóa formula, không lưu file nhị phân, không log nội dung file.
- MUST audit log append-only, ghi cùng transaction với thay đổi, sanitize (không password/token/hash/cookie).
