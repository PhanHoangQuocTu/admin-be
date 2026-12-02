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
    'Bạn cần thay đổi mật khẩu mặc định trước khi tiếp tục sử dụng hệ thống.',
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
  // Vocabulary
  VOCABULARY_NOT_FOUND: define(404, 'Không tìm thấy từ vựng.'),
  VOCABULARY_ALREADY_EXISTS: define(
    409,
    'Từ vựng này đã tồn tại trong hệ thống.',
  ),
  VOCABULARY_ARCHIVED: define(
    409,
    'Từ vựng đã được lưu trữ. Vui lòng khôi phục trước khi chỉnh sửa.',
  ),
  VOCABULARY_INVALID_STATUS: define(
    422,
    'Không thể chuyển từ vựng sang trạng thái này.',
  ),
  VOCABULARY_SENSE_DUPLICATE: define(
    422,
    'Nghĩa của từ bị trùng (cùng loại từ và nghĩa tiếng Việt).',
  ),
  VOCABULARY_EXAMPLE_DUPLICATE: define(
    422,
    'Câu ví dụ bị trùng trong cùng một nghĩa.',
  ),
  VOCABULARY_SENSE_REQUIRED: define(
    422,
    'Mỗi từ vựng phải có ít nhất một nghĩa.',
  ),
  VOCABULARY_EXAMPLE_REQUIRED: define(
    422,
    'Mỗi nghĩa của từ vựng phải có ít nhất một câu ví dụ.',
  ),
  VOCABULARY_CATEGORY_NOT_FOUND: define(
    422,
    'Chủ đề được chọn chưa tồn tại trong hệ thống.',
  ),
  VOCABULARY_CATEGORY_INACTIVE: define(
    422,
    'Chủ đề được chọn đang không hoạt động nên không thể gán mới.',
  ),
  RESOURCE_VERSION_CONFLICT: define(
    409,
    'Dữ liệu đã được cập nhật bởi một thao tác khác. Vui lòng tải lại trước khi lưu.',
  ),
  // Categories
  CATEGORY_NOT_FOUND: define(404, 'Không tìm thấy chủ đề.'),
  CATEGORY_ALREADY_EXISTS: define(409, 'Chủ đề này đã tồn tại trong hệ thống.'),
  CATEGORY_SLUG_ALREADY_EXISTS: define(
    409,
    'Slug của chủ đề đã tồn tại trong hệ thống.',
  ),
  CATEGORY_IN_USE: define(409, 'Chủ đề đang được sử dụng.'),
  CATEGORY_ARCHIVED: define(
    409,
    'Chủ đề đã được lưu trữ. Vui lòng khôi phục trước khi chỉnh sửa.',
  ),
  CATEGORY_INVALID_STATUS: define(
    422,
    'Không thể chuyển chủ đề sang trạng thái này.',
  ),
  // Imports
  IMPORT_FILE_REQUIRED: define(400, 'Vui lòng chọn một tệp CSV hoặc XLSX.'),
  IMPORT_INVALID_FILE_TYPE: define(
    415,
    'Định dạng tệp không được hỗ trợ. Chỉ chấp nhận .csv hoặc .xlsx.',
  ),
  IMPORT_FILE_TOO_LARGE: define(413, 'Tệp vượt quá dung lượng cho phép.'),
  IMPORT_FILE_CORRUPTED: define(
    422,
    'Tệp bị lỗi hoặc không thể đọc an toàn. Vui lòng kiểm tra lại tệp.',
  ),
  IMPORT_EMPTY_FILE: define(422, 'Tệp không có dữ liệu để nhập.'),
  IMPORT_ROW_LIMIT_EXCEEDED: define(
    422,
    'Tệp vượt quá số dòng dữ liệu tối đa cho phép.',
  ),
  IMPORT_REQUIRED_COLUMN_MISSING: define(
    422,
    'Tệp thiếu cột bắt buộc. Vui lòng kiểm tra tiêu đề cột.',
  ),
  IMPORT_INVALID_MAPPING: define(422, 'Ánh xạ cột không hợp lệ.'),
  IMPORT_INVALID_ROW: define(422, 'Dòng dữ liệu không hợp lệ.'),
  IMPORT_DUPLICATE_ROW: define(422, 'Dòng dữ liệu bị trùng.'),
  IMPORT_CONFLICT: define(
    409,
    'Dữ liệu nhập không khớp với nghĩa từ vựng đã tồn tại. Vui lòng kiểm tra phiên âm hoặc trình độ CEFR.',
  ),
  IMPORT_BATCH_NOT_FOUND: define(404, 'Không tìm thấy lô nhập dữ liệu.'),
  IMPORT_BATCH_EXPIRED: define(
    409,
    'Lô nhập dữ liệu đã hết hạn. Vui lòng tải tệp lên lại.',
  ),
  IMPORT_BATCH_ALREADY_CONFIRMED: define(
    409,
    'Lô nhập dữ liệu đã được xác nhận trước đó.',
  ),
  IMPORT_NOT_VALIDATED: define(
    409,
    'Lô nhập dữ liệu chưa được kiểm tra hợp lệ ở trạng thái hiện tại.',
  ),
  IMPORT_CONFIRMATION_FAILED: define(
    500,
    'Không thể hoàn tất nhập dữ liệu. Dữ liệu chưa được thay đổi.',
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
