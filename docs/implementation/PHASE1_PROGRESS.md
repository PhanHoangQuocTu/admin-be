# Phase 1 backend – tiến độ triển khai

Nguồn yêu cầu: [../BACKEND_IMPLEMENTATION_SPEC.md](../BACKEND_IMPLEMENTATION_SPEC.md). Tệp này theo dõi milestone để phục hồi ngữ cảnh; kết quả verification cuối cùng nằm ở báo cáo cuối.

## Quyết định đã chốt

- Git: commit trực tiếp trên `main`, mỗi milestone một Conventional Commit, chỉ stage file cụ thể (không `.env`, `dist`, `coverage`, `.agents`, `.claude`, `skills-lock.json`, file spec).
- Envelope mới theo spec (§13) thay envelope boilerplate cũ; `/auth/register`, `/users/me`, `/auth/*` cũ bị loại bỏ (spec §5.8).
- Refresh token: opaque random 256-bit, lưu sha256 trong Postgres, cookie HttpOnly; `JWT_REFRESH_SECRET` bị loại bỏ.
- Redis: comment toàn bộ wiring; không còn `import ... from 'redis'` active.
- Dependencies mới: `exceljs` (XLSX), `@types/multer` (dev). CSV parser, zip pre-check, cookie parsing tự viết.
- DB test: container `phase1-test-pg` (postgres:18) tại `127.0.0.1:55433`, DB `nestjs_boilerplate_test`.

## Milestone

| #   | Milestone             | Trạng thái |
| --- | --------------------- | ---------- |
| 1   | Repository assessment | done       |
| 2   | Common infrastructure | done       |
| 3   | Redis disablement     | done       |
| 4   | Database foundation   | done       |
| 5   | Authentication & RBAC | done       |
| 6   | User management       | done       |
| 7   | Category management   | done       |
| 8   | Vocabulary core       | done       |
| 9   | Dashboard             | done       |
| 10  | Template generation   | done       |
| 11  | Import workflow       | done       |
| 12  | Security review       | done       |
| 13  | Full QA               | done       |
