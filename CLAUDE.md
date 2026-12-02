# CLAUDE.md

## Contract bắt buộc cho Claude Code

Trước mỗi task MUST đọc `AGENTS.md` (bao gồm Observe production guidance) và các SSOT sau, không chỉ dựa vào link:

- `docs/engineering/README.md`
- `docs/engineering/ENGINEERING_STANDARDS.md`
- `docs/engineering/ARCHITECTURE.md`
- `docs/engineering/DEVELOPMENT_WORKFLOW.md`
- `docs/engineering/GIT_CONVENTION.md`
- `docs/engineering/TESTING_STANDARDS.md`
- `docs/engineering/SECURITY_STANDARDS.md`
- `docs/engineering/DECISIONS.md`

NestJS 12, TypeScript strict ESM/NodeNext, pnpm, Vitest/Oxlint; modular monolith feature-first. MUST kiểm tra Git, đọc code/data flow/tests và patterns, lập acceptance cases trước edit. Nếu `.codegraph/` hiện hữu, dùng CodeGraph trước text search/read code.

MUST giữ domain boundaries, SOLID/DRY/KISS, config typed tập trung (không `process.env` trong feature), validation DTO, envelope/error chuẩn, secure defaults và contracts hiện hữu. Không duplicate/over-engineer hoặc thay business logic bằng mock.

MUST bổ sung unit/integration/E2E/regression theo behavior, chạy lint/format:check/typecheck/build/tests tương ứng và review diff/untracked; cập nhật docs/env, báo cáo tiếng Việt với bằng chứng thật/blockers. Không tuyên bố check pass nếu chưa chạy.

Conventional Commits `type(scope): subject`; không commit/push/branch switch/deploy production nếu chưa được yêu cầu. Không reset changes, leak secrets, xoá dữ liệu/volumes hoặc âm thầm đổi API/env contract. Shared docs là một SSOT cho cả hai agents; thay rules phải rà soát cả hai entrypoints. Hooks/CI mới cung cấp enforcement kỹ thuật.
