# Chuẩn kỹ thuật

- MUST giữ modular monolith, feature-first, Pragmatic Clean Architecture. Controller nhận DTO/gọi service; service giữ policy; repository giữ query. Không đưa HTTP object vào domain thuần.
- MUST áp dụng SRP, SOLID và dependency injection có mục đích; exported provider là contract giữa modules. Không dùng `forwardRef()` để che dependency cycle.
- SHOULD dùng giải pháp đơn giản nhất đáp ứng use case: DRY cho logic thực sự chung, KISS/YAGNI cho abstraction. Không dựng generic BaseService/BaseRepository, nhiều layer hoặc microservices dự đoán.
- MUST giữ strict TypeScript và ESM/NodeNext; import nội bộ dùng `.js`. Narrow `unknown`; không `any`, `@ts-ignore` hoặc assertion để che lỗi. Public boundaries SHOULD có explicit return types.
- MUST giữ một config boundary validated bằng Zod và typed configuration. Không đọc `process.env` ở feature/controller/repository. CLI trước Nest tái sử dụng cùng parser; test/tooling có environment riêng.
- MUST phân biệt request DTO, response DTO và ORM entity. Validation tại boundary không thay database constraints. Map field tường minh; không mass assignment và không trả password/token hash.
- MUST dùng một success/error envelope, pagination policy, stable error codes và UTC ISO-8601. Không double-wrap health/file/stream responses; ghi ngoại lệ contract.
- MUST dùng migrations, `synchronize: false`, explicit deploy migration; transaction giữ invariants nhiều writes. Không query collection không limit, không dựng repository chỉ proxy nguyên ORM API.
- MUST đặt logic theo owner: `common` chỉ technical cross-domain; Users/Auth rules ở module tương ứng. Không duplicate validator/mapper/policy.
- SHOULD dùng kebab-case cho file/folder, PascalCase cho class/type, camelCase cho method/variable, UPPER_SNAKE_CASE cho env và global constant, snake_case cho database.
- MUST thêm dependency có vai trò thực tế, đúng dev/runtime scope, peer compatible và lockfile đồng bộ. Không dùng force/legacy-peer-deps che lỗi; không đổi runner/linter/module system ngoài phạm vi.
- MUST cập nhật `.env.example`, OpenAPI và runbook cùng behavior change; không để TODO/mock implementation được báo hoàn thành.

Verification: đọc diff, lint, format:check, typecheck, build và test tương ứng; ghi đúng output và giới hạn trong report.
