# Deployment và rollback

Runbook dành cho operator; task không deploy production, migrate production hay tạo cloud resources.

1. Pin image digest/review advisories. Cấp NODE_ENV=production, JWT keys ngẫu nhiên riêng, DB least privilege/TLS certificate validated, exact CORS; Swagger luôn disabled production. Trust proxy chỉ với topology đã xác định.
2. Verify backup/restore và connection đúng environment. Review migration SQL/locks/duration, expand-contract compatibility. `down` migration không phải restore dữ liệu.
3. Chạy **một migration job**: `node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js`. Không mỗi replica tự migrate; synchronize/migrationsRun false.
4. Run image với env, init/signal forwarding, resource limits, private data network, reverse proxy TLS. CMD `node dist/main.js`.
5. Probe `/api/v1/health/live` và `/api/v1/health/ready`, smoke auth/protected routes bằng test account operator; unauthorized=401, forbidden=403.
6. Theo dõi structured logs/requestId/duration và Observe khi đã kết nối. Không thu bodies/auth headers.

Rollback app bằng image trước chỉ khi schema compatible. Destructive/data migration dùng expand-contract + forward-fix hoặc restore đã duyệt; không tự revert production/xoá volumes.

Docker healthcheck là liveness; readiness kiểm tra Postgres. Không có dependency Redis ở Phase 1. Graceful stop 30s local; operator chọn timeout theo workload.

Rate limits theo instance; nhiều replicas cần gateway/distributed store. Không claim HA/capacity nếu chưa load test deployment. CI checks quality/unit/integration/E2E/migrations trên disposable services và Docker artifact build; không publish/deploy/production secret. Advisory report non-blocking để triage; owner phải đánh giá critical/high trước release, exception có thời hạn nếu chấp nhận.

Seed production: không bao giờ chạy `db:seed:dev`; cấp SUPER_ADMIN đầu tiên bằng `BOOTSTRAP_ADMIN_PASSWORD` mạnh + `db:seed:admin` một lần (config parser từ chối `ENABLE_DEV_SEED=true`, mật khẩu mặc định `admin123@` hoặc mật khẩu < 12 ký tự khi `NODE_ENV=production`). Chạy seed từ image runtime: `node dist/database/seeds/seed.js <all|admin|categories>`.
Frontend khác origin: `APP_CORS_ORIGINS` chính xác + `APP_CORS_CREDENTIALS=true`, `AUTH_COOKIE_SAME_SITE` phù hợp (`none` bắt buộc HTTPS/Secure). Login throttling bền vững trong PostgreSQL nên đúng với nhiều replica; throttler toàn cục vẫn là in-memory theo từng instance.
