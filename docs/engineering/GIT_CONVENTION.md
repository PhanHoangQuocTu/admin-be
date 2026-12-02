# Git và Conventional Commits

MUST kiểm tra Git trước task, phân biệt changes có sẵn và changes của agent; repo đầu vào chưa có commit nên mọi source untracked vẫn là dữ liệu người dùng.

Format: `type(scope): imperative subject`, lowercase subject, không dấu chấm cuối. Types: feat, fix, refactor, perf, test, docs, style, chore, build, ci, revert. Scope cụ thể: auth, users, database, config, api, testing, docker, ci, architecture. Ví dụ `fix(auth): reject replayed refresh token`.

Breaking changes cần được chấp thuận, dùng `!` và footer `BREAKING CHANGE:` giải thích migration. Nếu được yêu cầu branch: `feat/auth-session-rotation`, `fix/users-email-conflict`; không tự chuyển/tạo branch.

Không commit/push/amend/rebase/reset/clean/force push/tag/release/merge khi chưa được yêu cầu. Không stage unrelated changes bằng `git add .`; nếu được yêu cầu commit, stage file cụ thể và review `git diff --cached` sau verification. Không commit `.env`, tokens hoặc generated artifacts.

Enforcement: `commit-msg` chạy local commitlint; `pre-commit` chạy lint-staged chỉ file staged; CI chạy checks độc lập với hooks. Husky cần dev dependencies; install script bỏ qua CI/production/no Git. Hooks không thay thế review và không tự commit.
