# AGENTS.md

## Contrat bắt buộc cho Codex

Repository là NestJS 12 modular monolith, TypeScript strict ESM/NodeNext, pnpm và Vitest/Oxlint. Trước mỗi task MUST đọc:

- `docs/engineering/README.md`
- `docs/engineering/ENGINEERING_STANDARDS.md`
- `docs/engineering/ARCHITECTURE.md`
- `docs/engineering/DEVELOPMENT_WORKFLOW.md`
- `docs/engineering/GIT_CONVENTION.md`
- `docs/engineering/TESTING_STANDARDS.md`
- `docs/engineering/SECURITY_STANDARDS.md`
- `docs/engineering/DECISIONS.md`

Đây là SSOT dùng chung với Claude Code; không giả định các link tự load. MUST kiểm tra `git status`, đọc code/data flow/tests và patterns trước edit; lập acceptance plan vừa đủ. Nếu `.codegraph/` tồn tại, dùng CodeGraph trước search/read code; không tự index.

Trong implementation MUST giữ module boundaries/SOLID/DRY/KISS, typed centralized config (không rải `process.env`), DTO validation, response/error contract thống nhất, secure defaults và backward compatibility. Không tạo skeleton được báo hoàn thành, duplicate logic hoặc abstraction dự đoán.

Sau edit MUST test unit/integration/E2E/regression theo rủi ro, chạy lint/format:check/typecheck/build/checks phù hợp, đọc diff và untracked files, cập nhật docs/env. Báo cáo tiếng Việt, command/evidence đúng thực tế và blockers; không fake PASS.

Git dùng Conventional Commits `type(scope): subject`; không commit/push/branch switch/deploy production nếu chưa được yêu cầu. Không reset/clean changes người dùng, xoá volumes/data, leak secrets hoặc âm thầm thay API/env contract. Hooks/CI enforce checks; instructions không tự validate code.

## Production data: NestJS Observe

This app reports its traces, errors, logs and metrics to [NestJS Observe](https://observe.nestjs.com) through `ObserveModule` in `src/app.module.ts`. Its key pair comes from `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in `.env`, which `npx @nestjs/observe link` writes.

When a task depends on how the app behaves in production - an error users hit, a slow endpoint, a failing job, whether a release made things worse - work from that data, not from the code alone:

- The Observe MCP server answers those questions directly: errors with their traces and logs, slow operations, jobs, and what a release changed (`find_regressions`, `diff_release`). It is included on the Pro plan and above. In Claude Code: `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp`, and the client opens a browser to approve. Other clients: https://www.observe.nestjs.com/documentation/mcp
- Without it, the user can open the request or error in the Observe dashboard and click **Copy agent prompt**, which hands over that page's trace, stack and logs as text.
