import { ParseUUIDPipe, Param, type ValidationError } from '@nestjs/common';
import {
  UUID_LIST_CONSTRAINT,
  UUID_LIST_PREFIX,
} from '../validation/decorators.js';
import { AppException, type FieldError } from './app-exception.js';

/** Vietnamese labels used to build field-level messages for the admin UI. */
const FIELD_LABELS: Record<string, string> = {
  fullName: 'Họ và tên',
  email: 'Email',
  password: 'Mật khẩu',
  currentPassword: 'Mật khẩu hiện tại',
  newPassword: 'Mật khẩu mới',
  confirmPassword: 'Mật khẩu xác nhận',
  initialPassword: 'Mật khẩu khởi tạo',
  role: 'Vai trò',
  status: 'Trạng thái',
  reason: 'Lý do',
  word: 'Từ tiếng Anh',
  version: 'Phiên bản dữ liệu',
  partOfSpeech: 'Loại từ',
  ipaUS: 'Phiên âm IPA (Mỹ)',
  ipaUK: 'Phiên âm IPA (Anh)',
  meaningVi: 'Nghĩa tiếng Việt',
  cefrLevel: 'Trình độ CEFR',
  usageNote: 'Ghi chú sử dụng',
  categoryIds: 'Danh sách chủ đề',
  senses: 'Danh sách nghĩa',
  examples: 'Danh sách ví dụ',
  exampleEn: 'Câu ví dụ tiếng Anh',
  exampleVi: 'Bản dịch tiếng Việt',
  name: 'Tên',
  slug: 'Slug',
  description: 'Mô tả',
  sortOrder: 'Thứ tự',
  userIds: 'Danh sách người dùng',
  ids: 'Danh sách mã',
  page: 'Trang',
  limit: 'Số dòng mỗi trang',
  sortBy: 'Trường sắp xếp',
  sortOrderBy: 'Chiều sắp xếp',
};

interface Rule {
  code: string;
  message: (label: string) => string;
}

const RULES: Record<string, Rule> = {
  isNotEmpty: {
    code: 'REQUIRED_FIELD',
    message: (label) => `${label} không được để trống.`,
  },
  isDefined: {
    code: 'REQUIRED_FIELD',
    message: (label) => `${label} không được để trống.`,
  },
  isEmail: {
    code: 'INVALID_EMAIL',
    message: () => 'Email không đúng định dạng.',
  },
  isUuid: {
    code: 'INVALID_UUID',
    message: (label) => `${label} không hợp lệ.`,
  },
  isEnum: {
    code: 'INVALID_VALUE',
    message: (label) =>
      `${label} không hợp lệ. Vui lòng chọn một giá trị được hỗ trợ.`,
  },
  isIn: {
    code: 'INVALID_VALUE',
    message: (label) =>
      `${label} không hợp lệ. Vui lòng chọn một giá trị được hỗ trợ.`,
  },
  isString: {
    code: 'INVALID_TYPE',
    message: (label) => `${label} phải là chuỗi ký tự.`,
  },
  isInt: {
    code: 'INVALID_TYPE',
    message: (label) => `${label} phải là số nguyên.`,
  },
  isBoolean: {
    code: 'INVALID_TYPE',
    message: (label) => `${label} phải là giá trị đúng/sai.`,
  },
  isArray: {
    code: 'INVALID_TYPE',
    message: (label) => `${label} phải là một danh sách.`,
  },
  min: {
    code: 'VALUE_TOO_SMALL',
    message: (label) => `${label} nhỏ hơn giá trị tối thiểu cho phép.`,
  },
  max: {
    code: 'VALUE_TOO_LARGE',
    message: (label) => `${label} vượt quá giá trị tối đa cho phép.`,
  },
  minLength: {
    code: 'VALUE_TOO_SHORT',
    message: (label) => `${label} quá ngắn.`,
  },
  maxLength: {
    code: 'VALUE_TOO_LONG',
    message: (label) => `${label} vượt quá độ dài cho phép.`,
  },
  arrayMinSize: {
    code: 'ARRAY_TOO_SHORT',
    message: (label) => `${label} phải có ít nhất một phần tử.`,
  },
  arrayMaxSize: {
    code: 'ARRAY_TOO_LONG',
    message: (label) => `${label} có quá nhiều phần tử.`,
  },
  arrayUnique: {
    code: 'ARRAY_DUPLICATE',
    message: (label) => `${label} chứa phần tử trùng lặp.`,
  },
  matches: {
    code: 'INVALID_FORMAT',
    message: (label) => `${label} không đúng định dạng.`,
  },
  whitelistValidation: {
    code: 'UNKNOWN_FIELD',
    message: () => 'Trường này không được hỗ trợ.',
  },
  noControlCharacters: {
    code: 'INVALID_CHARACTERS',
    message: (label) => `${label} chứa ký tự điều khiển không hợp lệ.`,
  },
};

/** Field-specific wording mandated by the spec, keyed by `property.constraint`. */
const OVERRIDES: Record<string, Rule> = {
  'ipaUS.isNotEmpty': {
    code: 'REQUIRED_FIELD',
    message: () => 'Phiên âm IPA (Mỹ) là trường bắt buộc.',
  },
  'examples.arrayMinSize': {
    code: 'VOCABULARY_EXAMPLE_REQUIRED',
    message: () => 'Mỗi nghĩa của từ vựng phải có ít nhất một câu ví dụ.',
  },
  'senses.arrayMinSize': {
    code: 'VOCABULARY_SENSE_REQUIRED',
    message: () => 'Mỗi từ vựng phải có ít nhất một nghĩa.',
  },
  'cefrLevel.isEnum': {
    code: 'INVALID_CEFR_LEVEL',
    message: () =>
      'Trình độ CEFR không hợp lệ. Vui lòng chọn một giá trị được hỗ trợ.',
  },
};

const PRIORITY = ['isNotEmpty', 'isDefined', 'whitelistValidation'];

function pathOf(prefix: string, property: string): string {
  if (/^\d+$/.test(property)) return `${prefix}[${property}]`;
  return prefix ? `${prefix}.${property}` : property;
}

function flatten(
  errors: ValidationError[],
  prefix: string,
  into: FieldError[],
): void {
  for (const error of errors) {
    const field = pathOf(prefix, error.property);
    const constraints = error.constraints ?? {};
    const keys = Object.keys(constraints);
    if (keys.length > 0) {
      const key = PRIORITY.find((item) => keys.includes(item)) ?? keys[0]!;
      const label = FIELD_LABELS[error.property] ?? 'Trường này';
      const rule = OVERRIDES[`${error.property}.${key}`] ?? RULES[key];
      if (key === UUID_LIST_CONSTRAINT) {
        // One error per invalid index ("userIds[1]"), or the whole field when it is not a list.
        const indexes = (constraints[key] ?? '')
          .slice(UUID_LIST_PREFIX.length)
          .split(',')
          .filter(Boolean);
        const message = `${label} không hợp lệ.`;
        if (indexes.length === 0)
          into.push({ field, code: 'INVALID_UUID', message });
        for (const index of indexes)
          into.push({
            field: `${field}[${index}]`,
            code: 'INVALID_UUID',
            message,
          });
        if (error.children?.length) flatten(error.children, field, into);
        continue;
      }
      into.push({
        field,
        code: rule?.code ?? 'INVALID_VALUE',
        // Messages declared on decorators win; the table supplies localized defaults.
        message:
          rule?.message(label) ?? constraints[key] ?? 'Giá trị không hợp lệ.',
      });
    }
    if (error.children?.length) flatten(error.children, field, into);
  }
}

/** ValidationPipe exceptionFactory: precise field paths like `senses[1].examples[0].exampleEn`. */
export function validationExceptionFactory(
  errors: ValidationError[],
): AppException {
  const fieldErrors: FieldError[] = [];
  flatten(errors, '', fieldErrors);
  return new AppException('VALIDATION_FAILED', { errors: fieldErrors });
}

/** `:id` style UUID parameter that fails with the standard error envelope. */
export const UuidParam = (name = 'id') =>
  Param(
    name,
    new ParseUUIDPipe({
      exceptionFactory: () =>
        new AppException('BAD_REQUEST', {
          errors: [
            {
              field: name,
              code: 'INVALID_UUID',
              message: 'Mã định danh không hợp lệ.',
            },
          ],
        }),
    }),
  );
