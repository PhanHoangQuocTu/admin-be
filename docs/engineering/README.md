# Engineering source of truth

Codex và Claude Code MUST đọc các tài liệu sau trước khi sửa code; root instructions chỉ là entrypoint, không tự thực thi kiểm tra.

| Tài liệu                                             | Phạm vi                                            |
| ---------------------------------------------------- | -------------------------------------------------- |
| [ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md) | SOLID/DRY/KISS, strict typing, ownership và config |
| [ARCHITECTURE.md](ARCHITECTURE.md)                   | Module boundaries và request/data flow             |
| [DEVELOPMENT_WORKFLOW.md](DEVELOPMENT_WORKFLOW.md)   | Inspect → implement → verify → report              |
| [GIT_CONVENTION.md](GIT_CONVENTION.md)               | Conventional Commits, hooks và bảo toàn changes    |
| [TESTING_STANDARDS.md](TESTING_STANDARDS.md)         | Các lớp test, negative cases, isolation, evidence  |
| [SECURITY_STANDARDS.md](SECURITY_STANDARDS.md)       | Secrets, auth, HTTP, persistence, logging          |
| [DECISIONS.md](DECISIONS.md)                         | Quyết định kiến trúc và trade-offs                 |

**MUST** là bắt buộc; **SHOULD** là mặc định, ngoại lệ phải giải thích; **MAY** là tuỳ chọn theo use case. Khi architecture/API/env/security thay đổi, MUST cập nhật tài liệu chuẩn và rà soát cả `AGENTS.md` lẫn `CLAUDE.md`. CI và hooks cung cấp enforcement kỹ thuật; instructions không tự chứng minh correctness.
