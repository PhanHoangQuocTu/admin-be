# Security runbook

Threat assumptions: HTTPS sau reverse proxy operator quản lý, Postgres private network, operator quản lý secrets/migrations. Boilerplate không là full IAM, chưa chứng minh HA/capacity deployment.

Access JWT (HS256, 15 phút) qua Bearer header; refresh token là chuỗi ngẫu nhiên 256-bit **opaque**, chỉ lưu sha256 trong PostgreSQL, gửi qua cookie `HttpOnly` (`Path=/api/v1/admin/auth`, `SameSite` cấu hình, `Secure` khi production). CSRF: SameSite + từ chối `Origin` ngoài allow-list trên các endpoint dùng cookie (refresh/logout). Rotation tạo session mới cùng family; dùng lại token đã rotate ⇒ thu hồi cả family (không grace window). Cleanup session/login attempts chạy bằng cron PostgreSQL (`AuthMaintenanceService`).

Không có đăng ký công khai. SUPER_ADMIN bootstrap chỉ tạo khi `ENABLE_DEV_SEED=true` ngoài production (mật khẩu dev, `mustChangePassword=true`) hoặc bằng `BOOTSTRAP_ADMIN_PASSWORD` mạnh khi cấp phát có chủ đích; production từ chối seed dev và mật khẩu mặc định. ADMIN chỉ do SUPER_ADMIN tạo/gán với mật khẩu khởi tạo mạnh và ép đổi lần đầu. Mọi thay đổi vai trò/trạng thái thu hồi session và ghi audit.

Sinh `JWT_ACCESS_SECRET` ngẫu nhiên ít nhất 32 bytes, cấp qua secret manager (refresh token không dùng JWT secret). Đổi key vô hiệu token cũ; overlap cần key-ring feature riêng. Nghi lộ refresh: revoke sessions; lộ signing key: rotate key, revoke sessions, login lại. Không dán token/key vào ticket/log/report.

DB runtime least privilege, migration role riêng theo deployment policy; TLS certificate validated, không rejectUnauthorized=false. Redis đã tắt ở Phase 1.

Logger không body/auth/cookie/credentials. Unknown500 generic, không SQL/path/stack. Swagger production disabled, CORS không thay auth. Trust proxy có kiểm soát; throttler toàn cục in-memory chỉ một process (login brute-force dùng PostgreSQL nên dùng chung nhiều instance). CORS là allow-list chính xác theo request, không bao giờ wildcard với credentials. Upload import: kiểm loại file theo nội dung, giới hạn kích thước/dòng/cột/cell, ZIP-bomb guard, không thực thi công thức, file không lưu đĩa; CSV/XLSX báo cáo vô hiệu hóa formula.

Không xoá volumes/drop DB/revert schema/deploy production khi chưa được phép. Backup/restore, incident response, patch cadence, retention và penetration test là việc operator trước go-live.
