# Admin Console API

Prefix mặc định `/api/v1`. Swagger UI `/docs` và JSON `/docs-json` khả dụng khi bật ngoài production. Health checks gồm `/health`, `/api/v1/health/live` và `/api/v1/health/ready`.

## Hợp đồng HTTP

```json
{
  "success": true,
  "statusCode": 200,
  "code": "SUCCESS",
  "message": "Thao tác thành công.",
  "data": {},
  "meta": null,
  "errors": [],
  "requestId": "request-id",
  "timestamp": "2026-12-02T09:00:00.000Z"
}
```

- Danh sách phân trang trả mảng trong `data` và các trường `pagination`, `sorting`, `filters` trong `meta`. `limit` hỗ trợ 10, 20, 50, 100 và mặc định 20.
- Lỗi trả `success=false`, `data=null`, mã ổn định trong `code` và lỗi theo trường trong `errors[]` với `field`, `code`, `message`. Các lỗi kiểm tra dùng `422 VALIDATION_FAILED`, ví dụ `REQUIRED_FIELD`, `INVALID_EMAIL`, `VALUE_TOO_SHORT`. JSON hỏng và mã định danh sai định dạng trả 400.
- `X-Request-Id` chấp nhận 1–64 ký tự chữ, số, dấu gạch dưới hoặc dấu gạch ngang. Server tự sinh mã nếu thiếu hoặc không hợp lệ.
- Thời gian trả theo ISO 8601 UTC. Lưu trữ tài khoản và đăng xuất trả 200 cùng envelope.

## Phiên quản trị và kích hoạt tài khoản

| Method | Resource                      | Request và kết quả                                                                                                                            |
| ------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/admin/auth/login`           | `{ email, password }`. Trả token Bearer, metadata phiên, tài khoản, quyền và `requiresPasswordChange`. Đặt cookie refresh.                    |
| POST   | `/admin/auth/refresh`         | Đổi refresh token trong cookie lấy phiên mới. Dùng lại token cũ thu hồi cả chuỗi phiên.                                                       |
| POST   | `/admin/auth/logout`          | Thu hồi phiên theo cookie và xóa cookie. Có thể gọi lặp lại.                                                                                  |
| POST   | `/admin/auth/logout-all`      | Bearer. Thu hồi mọi phiên của tài khoản hiện tại.                                                                                             |
| GET    | `/admin/auth/me`              | Bearer. Đọc hồ sơ, quyền, trạng thái kích hoạt và lần đăng nhập cuối.                                                                         |
| PATCH  | `/admin/auth/me`              | Bearer. Cập nhật `{ fullName }` của tài khoản hiện tại sau khi kích hoạt.                                                                     |
| POST   | `/admin/auth/change-password` | Bearer. Nhận `currentPassword`, `newPassword`, `confirmPassword` và `fullName` khi chờ kích hoạt. Thu hồi mọi phiên và yêu cầu đăng nhập lại. |

- Khi `requiresPasswordChange=true`, phiên chỉ được đọc hồ sơ, hoàn tất kích hoạt, refresh hoặc đăng xuất. API quản trị trả `403 PASSWORD_CHANGE_REQUIRED`. Thiếu `fullName` khi kích hoạt trả `422 VALIDATION_FAILED` với lỗi `REQUIRED_FIELD`.
- Họ tên được chuẩn hóa Unicode và khoảng trắng, dài 2–150 ký tự. Mật khẩu mới dài 12–128 ký tự. Server kiểm tra mật khẩu hiện tại, xác nhận khớp, độ mạnh và dữ liệu cá nhân. Họ tên, mật khẩu, trạng thái kích hoạt, thu hồi phiên và audit được xử lý trong một giao dịch.
- Access token mặc định hết hạn sau 900 giây. Refresh token nằm trong cookie `HttpOnly` tại `/api/v1/admin/auth`. Cookie dùng `SameSite=Strict` mặc định và `Secure` ở production. Cấu hình origin phải khớp với frontend.
- Sai thông tin đăng nhập trả `401 AUTH_INVALID_CREDENTIALS`. Tài khoản bị khóa hoặc lưu trữ được báo sau khi xác minh mật khẩu. Quá giới hạn trả `429 AUTH_TOO_MANY_ATTEMPTS` cùng `Retry-After`.

## Vai trò và quyền

`GET /admin/roles` yêu cầu `roles:read` và trả `[{ role, permissions }]` từ chính chính sách backend.

| Vai trò       | Phạm vi                                                                                |
| ------------- | -------------------------------------------------------------------------------------- |
| `SUPER_ADMIN` | Quản lý người dùng và quản trị viên. Có quyền tạo và cấp hoặc thu hồi vai trò `ADMIN`. |
| `ADMIN`       | Xem tổng quan, ma trận quyền, quản lý người dùng và xem hoạt động người dùng.          |
| `LEARNER`     | Mã API tương thích cho người dùng thông thường. Tài khoản này không có phiên quản trị. |

Backend kiểm tra quyền theo vai trò và trạng thái hiện tại. Quản trị viên thường nhận 404 khi truy cập ID tài khoản quản trị viên khác.

## Tài khoản

Tài nguyên chung `/admin/users`.

| Method | Resource       | Quyền và dữ liệu                                                                                                          |
| ------ | -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/`            | `users:read`. Lọc theo `accountType=admin\|user`, `role`, `status` hoặc `search` (họ tên/email).                          |
| POST   | `/`            | `users:create`. `SUPER_ADMIN` có thể tạo `ADMIN` với mật khẩu tạm thời.                                                   |
| GET    | `/:id`         | `users:read`. Đọc hồ sơ và thông tin hoạt động.                                                                           |
| PATCH  | `/:id`         | `users:update`. Cập nhật `fullName` hoặc `email`.                                                                         |
| PATCH  | `/:id/status`  | `users:update`. Đặt `ACTIVE` hoặc `INACTIVE`, tùy chọn `reason`.                                                          |
| PATCH  | `/:id/role`    | `admins:assign-role`. Cấp `ADMIN` hoặc chuyển về người dùng. Có thể kèm `initialPassword` khi tài khoản chưa có mật khẩu. |
| DELETE | `/:id`         | `users:archive`. Lưu trữ mềm và thu hồi phiên.                                                                            |
| POST   | `/:id/restore` | `users:archive`. Khôi phục. Quản trị viên phải kích hoạt lại.                                                             |
| POST   | `/bulk-status` | `users:update`. Cập nhật trạng thái tối đa 100 `userIds` duy nhất trong một giao dịch.                                    |

Danh sách mặc định xếp theo `createdAt DESC` và ẩn tài khoản lưu trữ. Sắp xếp mới nhất dùng `sortBy=updatedAt` hoặc `sortBy=lastLoginAt` với `sortOrder=DESC`. Tài khoản chưa có lần đăng nhập nằm cuối danh sách. `updatedAt` theo dõi thay đổi tài khoản. `lastLoginAt` ghi đăng nhập thành công, còn `lastActiveAt` ghi hoạt động gần nhất theo phiên quản trị.

Backend ngăn tự đổi vai trò, tự khóa, tự lưu trữ và thao tác làm mất quản trị cấp cao cuối cùng. Vai trò `SUPER_ADMIN` được cấp qua bootstrap.

## Tổng quan và theo dõi

- `GET /admin/dashboard/overview` và `GET /admin/dashboard/recent-users?limit=5` yêu cầu `dashboard:read`. Tổng quan đếm người dùng hiện hành theo trạng thái, loại trừ quản trị viên và người dùng đã lưu trữ.
- `GET /admin/dashboard/user-tracking?windowMinutes=30\|60` yêu cầu `users:read`. Mặc định 30 phút. `login.uniqueUsers` đếm theo người dùng duy nhất trong toàn khoảng. `login.buckets` chia theo 5 phút và `login.recent` trả tối đa 20 lượt thành công của tài khoản còn là người dùng.
- `newUsers` trả số tài khoản tạo mỗi ngày trong 7 ngày theo `Asia/Bangkok`. Vai trò lúc tạo lấy từ audit. Bản ghi lịch sử thiếu audit dùng vai trò hiện tại.
- Admin Console theo dõi dữ liệu đăng nhập của các phiên quản trị. Khi ứng dụng người dùng có xác thực, dịch vụ xác thực cần ghi `lastLoginAt` và gọi `AuditService.recordSuccessfulLogin` cùng giao dịch tạo phiên để số liệu người dùng xuất hiện.
