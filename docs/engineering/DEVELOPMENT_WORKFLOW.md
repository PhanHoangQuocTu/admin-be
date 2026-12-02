# Quy trình phát triển

1. MUST đọc root instructions và toàn bộ engineering SSOT, kiểm tra `git status --short --branch`, source/tests/config liên quan và patterns hiện có. Nếu `.codegraph/` tồn tại, dùng CodeGraph trước text search để hiểu code. Không index tự động.
2. MUST nêu acceptance cases và plan vừa đủ; ghi milestone cho thay đổi lớn. Preserve user changes, contracts và source đang hoạt động.
3. MUST implement incrementally, chạy targeted test mỗi major change và sửa failure; không dừng ở skeleton/docs. Không hỏi thông tin lấy được từ source.
4. MUST chạy scripts thực có trong package: lint, format:check, typecheck, build, unit, integration/E2E phù hợp; DB test chỉ disposable. Không dùng formatter write như check CI.
5. MUST review diff và untracked files, migrations, docs/env đồng bộ, secret leakage, focused/skipped tests và dead code. Dùng `git diff --check`, ghi giới hạn với untracked baseline.
6. MUST báo bằng tiếng Việt: thay đổi, lý do, verification thực tế, blockers/risk và next commands. Không nói PASS cho command chưa chạy; final report đầy đủ theo spec cho task boilerplate.

Không thao tác production, cloud/cost, destructive data, commit/push/tag/release/merge/branch switch nếu chưa có yêu cầu. Nếu thiếu Docker/network, hoàn thành phần độc lập và ghi BLOCKED cùng cách tái chạy.
