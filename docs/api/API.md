# Admin API – English Learning Platform (Phase 1)

Prefix `/api/v1` (health: `/health`, `/api/v1/health/*`). Swagger UI `/docs`, JSON `/docs-json` (tắt khi `NODE_ENV=production`). Đặc tả nghiệp vụ gốc: [BACKEND_IMPLEMENTATION_SPEC.md](../BACKEND_IMPLEMENTATION_SPEC.md); kết quả verification: [FINAL_REPORT.md](../implementation/FINAL_REPORT.md).

## 1. Response envelope (mọi JSON)

```json
{
  "success": true,
  "statusCode": 200,
  "code": "SUCCESS",
  "message": "Thao tác thành công.",
  "data": {},
  "meta": null,
  "errors": [],
  "requestId": "…",
  "timestamp": "2026-11-03T10:00:00.000Z"
}
```

- List: `data` là mảng, `meta = { pagination: { page, limit, totalItems, totalPages, hasNextPage, hasPreviousPage }, sorting, filters }`. `limit` ∈ {10, 20, 50, 100}, mặc định 20.
- Lỗi: `success=false`, `data=null`, `errors[] = { field, code, message }` với `field` lồng như `senses[1].examples[0].exampleEn`. Validation → **422 `VALIDATION_FAILED`**; id sai định dạng/JSON hỏng → 400.
- File download (template CSV/XLSX, error report) trả **bytes + `Content-Disposition: attachment`**, không bọc JSON; lỗi sinh file vẫn là envelope.
- `requestId` lấy từ header `X-Request-Id` (chỉ nhận `[A-Za-z0-9_-]{1,64}`) hoặc sinh mới.
- 204 không dùng: archive/logout trả 200 + envelope.

Mã lỗi ổn định (spec §29) nằm ở `src/common/http/error-codes.ts`; mọi mã có status HTTP và thông điệp tiếng Việt.

## 2. Authentication

| Method | Endpoint                      | Ghi chú                                                                                                                                              |
| ------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/admin/auth/login`           | Public. `{ email, password }` → `accessToken`, `tokenType`, `expiresIn`, `requiresPasswordChange`, `user`, `permissions`; set cookie `refresh_token` |
| POST   | `/admin/auth/refresh`         | Cookie `refresh_token`; rotation; trả access token mới + cookie mới                                                                                  |
| POST   | `/admin/auth/logout`          | Idempotent; thu hồi session theo cookie, xóa cookie (cho phép khi đang bắt đổi mật khẩu)                                                             |
| POST   | `/admin/auth/logout-all`      | Bearer; thu hồi mọi session + tăng `authVersion` (vô hiệu access token cũ)                                                                           |
| GET    | `/admin/auth/me`              | Bearer; profile + `permissions` + `mustChangePassword`                                                                                               |
| POST   | `/admin/auth/change-password` | Bearer; `{ currentPassword, newPassword, confirmPassword }`; thu hồi **mọi** session, phải login lại                                                 |

Quy tắc frontend:

1. Gửi `Authorization: Bearer <accessToken>`; access token TTL mặc định 900 s. Refresh token **không bao giờ** nằm trong JSON: cookie `HttpOnly`, `Path=/api/v1/admin/auth`, `SameSite` theo `AUTH_COOKIE_SAME_SITE` (mặc định `strict`), `Secure` khi production. Khác origin: `credentials: 'include'` + backend `APP_CORS_CREDENTIALS=true` và `APP_CORS_ORIGINS` chính xác. Các endpoint dùng cookie từ chối `Origin` không thuộc allow-list (`403 ACCESS_FORBIDDEN`).
2. `requiresPasswordChange=true` (tài khoản bootstrap/admin mới tạo/khôi phục): chỉ `GET /admin/auth/me`, `POST /admin/auth/change-password`, `POST /admin/auth/logout` được phép; mọi API khác → `403 PASSWORD_CHANGE_REQUIRED`. Sau khi đổi mật khẩu tất cả token bị thu hồi → login lại.
3. Refresh bị dùng lại (token đã rotate) ⇒ `401 AUTH_REFRESH_TOKEN_REUSED`, **cả family session bị thu hồi** (không có grace window): đăng nhập lại. Hai tab refresh song song cùng một token ⇒ chỉ một thành công (tab còn lại bị coi là replay).
4. Login sai: `401 AUTH_INVALID_CREDENTIALS` (cùng thông điệp cho email lạ/sai mật khẩu/không phải admin). Trạng thái chỉ lộ **sau khi** mật khẩu đúng: `403 ACCOUNT_INACTIVE|ACCOUNT_ARCHIVED`. Quá giới hạn: `429 AUTH_TOO_MANY_ATTEMPTS` + `Retry-After` (cửa sổ 15 phút, lưu PostgreSQL, theo cặp email+IP, IP, và email).
5. Mật khẩu mới ≥ 12 ký tự, ≤ 128, không nằm trong danh sách phổ biến, không chứa dữ liệu cá nhân; cho phép passphrase/ký tự đặc biệt. Login KHÔNG áp chính sách độ mạnh (mật khẩu bootstrap dev ngắn vẫn đăng nhập được).

## 3. Phân quyền

| Vai trò     | Quyền                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------ |
| SUPER_ADMIN | Tất cả, gồm tạo/đổi vai trò ADMIN (`admins:*`)                                             |
| ADMIN       | `dashboard:read`, `users:*` (**chỉ LEARNER**), `vocabulary:*`, `categories:*`, `imports:*` |
| LEARNER     | Không có quyền admin; không thể đăng nhập admin                                            |

Permission string: `dashboard:read`, `users:read|create|update|archive`, `admins:read|create|assign-role`, `vocabulary:read|create|update|archive`, `categories:read|manage`, `imports:create|read`. Route không khai báo quyền bị từ chối (fail-closed). Bản ghi quản trị viên đối với ADMIN “không tồn tại” (404), không lộ qua filter/ID.

## 4. Users – `/admin/users`

| Method | Endpoint       | Quyền / ghi chú                                                                                                                                              |
| ------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/`            | `users:read`; `page,limit,search(fullName/email),status,role,sortBy,sortOrder`; archived ẩn mặc định                                                         |
| POST   | `/`            | `users:create`; ADMIN chỉ tạo LEARNER; tạo ADMIN cần SUPER_ADMIN + `initialPassword` mạnh (ép đổi lần đầu); không tạo SUPER_ADMIN; LEARNER không có mật khẩu |
| POST   | `/bulk-status` | `users:update`; `{ userIds (≤100, không trùng), status: ACTIVE\|INACTIVE, reason? }`; all-or-nothing                                                         |
| GET    | `/:id`         | `users:read`                                                                                                                                                 |
| PATCH  | `/:id`         | `users:update`; chỉ `fullName`, `email`                                                                                                                      |
| PATCH  | `/:id/status`  | `users:update`; ACTIVE↔INACTIVE (+`reason`); thu hồi session khi INACTIVE                                                                                    |
| PATCH  | `/:id/role`    | `admins:assign-role` (SUPER_ADMIN); LEARNER↔ADMIN; không gán/bỏ SUPER_ADMIN; không tự đổi                                                                    |
| DELETE | `/:id`         | `users:archive`; soft delete; thu hồi session                                                                                                                |
| POST   | `/:id/restore` | `users:archive`; admin khôi phục ở INACTIVE + ép đổi mật khẩu                                                                                                |

Bảo vệ: không tự thay đổi trạng thái/archive chính mình; không vô hiệu hóa/archive SUPER_ADMIN cuối cùng (`409 LAST_SUPER_ADMIN_PROTECTED`, khóa hàng trong transaction).

## 5. Dashboard – `/admin/dashboard` (`dashboard:read`)

`GET /overview` (totalUsers/activeUsers/inactiveUsers = learner chưa archive; entries/senses chưa archive; `unassignedCefrSenses`; `archivedVocabularyEntries`), `/cefr-distribution` (đủ PRE_A1…C2 + `UNASSIGNED`, zero-fill), `/category-distribution?limit` (`senseCount` vs `entryCount` DISTINCT), `/recent-users?limit`, `/recent-vocabulary?limit` (limit 1–50).

## 6. Categories – `/admin/vocabulary/categories`

`GET /` (`categories:read`; `search,status,sortBy,sortOrder`, kèm `senseCount`, `entryCount`), `POST /`, `GET /:id`, `PATCH /:id` (name/slug/description/sortOrder; đổi tên giữ id), `PATCH /:id/status` (ACTIVE↔INACTIVE), `DELETE /:id` (archive, giữ liên kết), `POST /:id/restore` (`categories:manage`). Slug sinh từ tên (`Food & Drink` → `food-drink`) hoặc nhập tay (`^[a-z0-9]+(-[a-z0-9]+)*$`); trùng slug/tên → 409. Category INACTIVE/ARCHIVED không gán mới được (`422 VOCABULARY_CATEGORY_INACTIVE`), liên kết cũ được giữ.

Usage: `senseCount` = Sense chưa archive của Entry chưa archive trong category; `entryCount` = số Entry khác nhau sở hữu các Sense đó.

## 7. Vocabulary – `/admin/vocabulary`

Mô hình: Entry (word) → nhiều Sense (POS, `ipaUS` bắt buộc, `ipaUK`, `meaningVi`, `cefrLevel` thủ công hoặc null, `usageNote`, categories n-n) → nhiều Example (`exampleEn`, `exampleVi`).

| Method | Endpoint       | Ghi chú                                                                                                                                   |
| ------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/`            | `search` (word hoặc nghĩa), `partOfSpeech`, `categoryIds`, `cefrLevels` (+`UNASSIGNED`), `status`, sort `word/createdAt/updatedAt/status` |
| POST   | `/`            | Tạo aggregate atomic; ≥1 sense, mỗi sense ≥1 example; trùng word (kể cả archived) → 409                                                   |
| GET    | `/options`     | Nhãn POS/CEFR, trạng thái, category active                                                                                                |
| POST   | `/bulk-status` | `{ ids (≤100), status }` all-or-nothing                                                                                                   |
| GET    | `/:id`         | Aggregate đầy đủ + `version`                                                                                                              |
| PUT    | `/:id`         | Cập nhật aggregate với optimistic concurrency                                                                                             |
| PATCH  | `/:id/status`  | ACTIVE↔INACTIVE                                                                                                                           |
| DELETE | `/:id`         | Archive (soft)                                                                                                                            |
| POST   | `/:id/restore` | Khôi phục                                                                                                                                 |

- Filter Sense-level (`partOfSpeech` + `categoryIds` + `cefrLevels`) phải đúng trên **cùng một** Sense (NOUN@A1 + VERB@B2 không khớp `VERB`+`A1`).
- **PUT**: gửi `version` đã đọc (stale → `409 RESOURCE_VERSION_CONFLICT`). Child đã lưu giữ nguyên id (gửi `id`); child mới bỏ `id`. Child bị xóa **phải khai báo** `removedSenseIds` / `senses[i].removedExampleIds` (soft archive); child đang tồn tại mà vắng mặt và không khai báo ⇒ `422 UNDECLARED_*_REMOVAL`, nên payload thiếu không bao giờ xóa dữ liệu ngầm. Id thuộc Entry khác ⇒ `422 FOREIGN_*`. Thêm lại nghĩa đã xóa tạo bản ghi mới. PUT không thay đổi gì thì không tăng version.
- Chuẩn hóa dùng chung (CRUD/search/import): NFC, gộp khoảng trắng, lowercase; dấu tiếng Việt được giữ.

## 8. Import

`GET /admin/vocabulary/templates/csv|xlsx` (`imports:create`) → file thật. Cột: `word, ipa_us, ipa_uk, part_of_speech, meaning_vi, cefr_level, categories (ngăn bằng |), usage_note, example_en, example_vi, status`. Mỗi dòng = một Example; cùng word+POS+nghĩa gộp thành một Sense.

| Bước | Endpoint                                                           | Ghi chú                                                                                                                     |
| ---- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 1    | `POST /admin/vocabulary-imports/uploads`                           | multipart `file` (+`sheet`); ≤ 5 MB / 2.000 dòng (cấu hình); loại file kiểm theo **nội dung**; không ghi vocabulary         |
| 2    | `PUT /:id/mapping`                                                 | `{ mapping: { word: "Header", … } }`; bắt buộc `word, ipa_us, part_of_speech, meaning_vi, example_en, example_vi`           |
| 3    | `POST /:id/validate`                                               | Lưu findings từng dòng, đếm; không ghi vocabulary                                                                           |
| 3b   | `GET /:id/preview`                                                 | Tóm tắt + nhóm Entry/Sense/Example + rows phân trang (read-only)                                                            |
| 4    | `POST /:id/confirm`                                                | Idempotent; **kiểm tra lại với DB hiện tại**; tạo Entry/Sense/Example mới, thêm Example vào Sense tương thích; không ghi đè |
|      | `GET /`, `/:id`, `/:id/rows`, `/:id/error-report?format=csv\|xlsx` | Lịch sử, chi tiết, kết quả dòng, báo cáo lỗi (formula được vô hiệu hóa)                                                     |

Trạng thái batch: `UPLOADED → MAPPED → VALIDATED → IMPORTING → COMPLETED | PARTIALLY_COMPLETED | FAILED`, hoặc `EXPIRED` (24 h chưa xác nhận). Số dòng (`totalRows/validRows/invalidRows/duplicateRows/conflictRows`) khác số thực thể (`newEntries/newSenses/newExamples`). Xác nhận hai lần trả kết quả đã lưu; xác nhận đồng thời chỉ chạy một lần (409 khi đang xử lý). Chỉ người tạo hoặc SUPER_ADMIN thao tác trên batch; mọi admin có `imports:read` xem được lịch sử.

Quy tắc reconcile (xác định): ô tùy chọn trống không xóa dữ liệu; giá trị khác nhau giữa các dòng của cùng một Sense (IPA/CEFR/ghi chú) ⇒ `CONFLICT` cho cả nhóm; chủ đề của các dòng cùng Sense được gộp; Sense đã tồn tại giữ nguyên IPA/CEFR/chủ đề (khác biệt ⇒ CONFLICT hoặc WARNING “bị bỏ qua”); Entry đã archived ⇒ CONFLICT (cần khôi phục).

## 9. Health

`GET /health`, `/api/v1/health/live` (không chạm DB), `/api/v1/health/ready`: chỉ PostgreSQL; không Redis; không lộ chi tiết hạ tầng.
