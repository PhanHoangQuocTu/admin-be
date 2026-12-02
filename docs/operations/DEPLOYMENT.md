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

Cấp SUPER_ADMIN đầu tiên với `ENABLE_DEV_SEED=false`, `BOOTSTRAP_ADMIN_EMAIL` và mật khẩu bootstrap mạnh. Chạy `node dist/database/seeds/seed.js admin` từ image runtime. Gỡ mật khẩu bootstrap khỏi môi trường sau khi cấp tài khoản.

## Gỡ schema cũ

1. Dừng phiên bản cũ trước khi chạy `RemoveVocabulary1793800000004` để tránh yêu cầu đồng thời vào các API đã gỡ.
2. Tạo bản sao lưu đã kiểm tra. Migration khóa và kiểm tra tất cả 7 bảng cũ trong một giao dịch. Nếu có bản ghi, migration sẽ dừng. Operator cần xuất và xác nhận lưu giữ dữ liệu trước khi dọn các bảng và chạy lại.
3. Khởi động phiên bản mới, kiểm tra auth, danh sách tài khoản và vai trò. Migration giữ lịch sử đã áp dụng, tài khoản, phiên đăng nhập và audit log.
4. Nếu cần khôi phục phiên bản cũ, `db:migrate:revert` khôi phục cấu trúc bảng đã gỡ. Khôi phục dữ liệu cũ từ bản sao lưu khi cần.
   Frontend khác origin: `APP_CORS_ORIGINS` chính xác + `APP_CORS_CREDENTIALS=true`, `AUTH_COOKIE_SAME_SITE` phù hợp (`none` bắt buộc HTTPS/Secure). Login throttling bền vững trong PostgreSQL nên đúng với nhiều replica; throttler toàn cục vẫn là in-memory theo từng instance.
