/**
 * Stable machine-readable error catalog (spec §29). Every entry owns its HTTP
 * status and default Vietnamese message so controllers/services only name the code.
 */
interface ErrorDefinition {
  readonly status: number;
  readonly message: string;
}

const define = (status: number, message: string): ErrorDefinition => ({
  status,
  message,
});

export const ERROR_CATALOG = {
  // Authentication
  AUTH_INVALID_CREDENTIALS: define(401, 'Email hoặc mật khẩu không chính xác.'),
  AUTH_UNAUTHORIZED: define(401, 'Vui lòng đăng nhập để tiếp tục.'),
  AUTH_TOKEN_EXPIRED: define(
    401,
    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  ),
  AUTH_INVALID_TOKEN: define(401, 'Mã xác thực không hợp lệ.'),
  AUTH_SESSION_REVOKED: define(
    401,
    'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.',
  ),
  AUTH_REFRESH_TOKEN_REUSED: define(
    401,
    'Phát hiện mã làm mới bị sử dụng lại. Vui lòng đăng nhập lại.',
  ),
  AUTH_TOO_MANY_ATTEMPTS: define(
    429,
    'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.',
  ),
  PASSWORD_CHANGE_REQUIRED: define(
    403,
    'Vui lòng hoàn tất hồ sơ và đổi mật khẩu trước khi tiếp tục.',
  ),
  PASSWORD_INCORRECT: define(422, 'Mật khẩu hiện tại không chính xác.'),
  PASSWORD_TOO_WEAK: define(
    422,
    'Mật khẩu mới chưa đủ mạnh. Vui lòng dùng tối thiểu 12 ký tự và tránh mật khẩu phổ biến.',
  ),
  PASSWORD_CONFIRMATION_MISMATCH: define(
    422,
    'Mật khẩu xác nhận không khớp với mật khẩu mới.',
  ),
  // Authorization
  ACCESS_FORBIDDEN: define(403, 'Bạn không có quyền thực hiện thao tác này.'),
  ROLE_ASSIGNMENT_FORBIDDEN: define(403, 'Bạn không có quyền gán vai trò này.'),
  ADMIN_PROTECTED: define(
    403,
    'Tài khoản quản trị được bảo vệ và không thể thay đổi bằng thao tác này.',
  ),
  LAST_SUPER_ADMIN_PROTECTED: define(
    409,
    'Không thể thay đổi Super Admin cuối cùng đang hoạt động của hệ thống.',
  ),
  ACCOUNT_INACTIVE: define(
    403,
    'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.',
  ),
  ACCOUNT_ARCHIVED: define(
    403,
    'Tài khoản này không còn được phép truy cập hệ thống.',
  ),
  // Users
  USER_NOT_FOUND: define(404, 'Không tìm thấy người dùng.'),
  USER_ALREADY_EXISTS: define(409, 'Người dùng đã tồn tại trong hệ thống.'),
  USER_EMAIL_ALREADY_EXISTS: define(409, 'Email này đã được sử dụng.'),
  USER_INVALID_STATUS: define(
    422,
    'Không thể chuyển người dùng sang trạng thái này.',
  ),
  USER_ROLE_CONFLICT: define(
    409,
    'Vai trò mới xung đột với trạng thái hiện tại.',
  ),
  USER_ARCHIVED: define(
    409,
    'Người dùng đã được lưu trữ. Vui lòng khôi phục trước khi thao tác.',
  ),
  USER_UPDATE_CONFLICT: define(
    409,
    'Không thể cập nhật người dùng do xung đột dữ liệu.',
  ),
  // General
  VALIDATION_FAILED: define(
    422,
    'Dữ liệu không hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.',
  ),
  BAD_REQUEST: define(400, 'Yêu cầu không hợp lệ.'),
  RESOURCE_NOT_FOUND: define(404, 'Không tìm thấy tài nguyên được yêu cầu.'),
  CONFLICT: define(409, 'Dữ liệu xung đột với dữ liệu hiện có.'),
  PAYLOAD_TOO_LARGE: define(413, 'Dữ liệu gửi lên quá lớn.'),
  UNSUPPORTED_MEDIA_TYPE: define(415, 'Định dạng dữ liệu không được hỗ trợ.'),
  RATE_LIMIT_EXCEEDED: define(
    429,
    'Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau.',
  ),
  INTERNAL_SERVER_ERROR: define(
    500,
    'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
  ),
  SERVICE_UNAVAILABLE: define(
    503,
    'Dịch vụ tạm thời chưa sẵn sàng. Vui lòng thử lại sau.',
  ),
} as const satisfies Record<string, ErrorDefinition>;

export type ErrorCode = keyof typeof ERROR_CATALOG;
export const ErrorCodes = Object.fromEntries(
  Object.keys(ERROR_CATALOG).map((code) => [code, code]),
) as { readonly [K in ErrorCode]: K };

/** Success codes returned as `code` in the envelope (kept next to the error catalog). */
export const DEFAULT_SUCCESS_CODE = 'SUCCESS';
export const DEFAULT_SUCCESS_MESSAGE = 'Thao tác thành công.';
