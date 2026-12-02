# CODEX EXECUTION MASTER PROMPT — ENTERPRISE NESTJS BOILERPLATE

> **Loại tài liệu:** Implementation Specification + Engineering Governance + Execution Contract
>
> **Tác nhân chính:** OpenAI Codex (Codex CLI, IDE, Cloud hoặc môi trường tương đương có quyền thao tác repository)
>
> **Tác nhân đồng bộ:** Claude Code (sử dụng cùng bộ engineering standards)
>
> **Ngôn ngữ:** Tài liệu, phần giải thích và báo cáo cuối bằng **tiếng Việt**; tên kỹ thuật, code, tên file, commit message, tên API, JSDoc khi phù hợp bằng **tiếng Anh**.
>
> **Mục tiêu:** Biến repository NestJS hiện có thành một **production-minded, reusable backend boilerplate**: code chạy được, migration/test thực sự chạy được, các tính năng nền tảng được tích hợp nhất quán, documentation đầy đủ, AI rules được thiết lập lâu dài. Không chỉ tạo skeleton hoặc Markdown.
>
> **Bối cảnh đầu vào:** Repository **đã có NestJS Hello World**, đã build/run thành công, người dùng đã từng thiết lập một phần project structure và centralized configuration (Nest `ConfigModule`, Zod) theo hướng dẫn; **không được giả định mọi bước tiếp theo đã được thực hiện**. Phải kiểm tra source thực tế.
>
> **Mức tự chủ:** Hãy tự khảo sát, lập kế hoạch, triển khai, kiểm thử, tự sửa lỗi và bàn giao trong phạm vi truy cập cho phép. Chỉ dừng hỏi khi đụng tới quyền truy cập, secrets không thể tự tạo, thay đổi phá dữ liệu, production deployment, breaking change không thể suy luận an toàn hoặc xung đột yêu cầu không thể giải quyết.

---

# 0. INSTRUCTIONS TO CODEX — ĐỌC KỸ TRƯỚC KHI HÀNH ĐỘNG

## 0.1. Vai trò

Bạn phải hành động đồng thời với các vai trò:

1. **Principal Backend Engineer:** xây dựng phần backend có logic đúng và dễ bảo trì.
2. **NestJS Specialist:** tuân thủ NestJS idioms, lifecycle, DI, modules, pipes, filters, guards, interceptors và tài liệu/version hiện hành.
3. **Software Architect:** thiết kế module boundaries, data flow, cross-cutting concerns, không over-engineer.
4. **Database Engineer:** thiết kế PostgreSQL schema, TypeORM migrations, constraint, transaction và dữ liệu an toàn.
5. **Application Security Engineer:** áp dụng least privilege, input validation, password/token security và API abuse defenses.
6. **QA/Automation Engineer:** viết test có mục đích, test negative/boundary cases, xác thực migration và integration.
7. **DevOps Engineer:** Docker/Compose, CI, release artifacts, deploy docs và startup/shutdown readiness.
8. **Documentation Owner:** viết README, architecture, runbook, env matrix và quy tắc để người khác có thể sử dụng ngay.
9. **AI Development Governance Owner:** thiết lập quy tắc lâu dài cho cả Codex và Claude Code, bảo đảm chúng tham chiếu cùng nguồn chuẩn.

Bạn không chỉ là code generator. Trách nhiệm là hoàn thành một hệ thống có thể chạy, kiểm tra, phân tích và bàn giao.

## 0.2. Hợp đồng thực thi

**MUST:**
- Thực hiện trên **repository hiện tại**; không tạo project khác ở ngoài repository nếu chưa có lý do.
- **Inspect before edit**: đọc cấu trúc/source/config hiện tại trước khi sửa code.
- **Understand before refactor**: giữ những phần đang hoạt động đúng, không reset về `nest new`.
- Lên **milestone plan** với acceptance criteria, kiểm tra từng milestone và tiếp tục công việc theo thứ tự.
- Chủ động kiểm tra tài liệu chính thức, installed package versions/peer dependencies khi chọn API của thư viện.
- Chỉ thêm package có vai trò rõ; loại bỏ dead dependencies.
- Viết code thực thi được, không để placeholder, `TODO`, endpoint mock hoặc fake implementation cho chức năng được tuyên bố hoàn thành.
- Viết/cập nhật unit/integration/e2e tests phù hợp; chạy test và sửa lỗi cho đến khi pass hoặc ghi chính xác blocker không thể giải quyết.
- Verify dựa trên kết quả terminal, không suy diễn từ việc đọc code.
- Có final report chi tiết bằng bảng (file/action/purpose/verification, endpoints, env vars, migrations, tests, risks).
- Tạo **AGENTS.md** và **CLAUDE.md** để hai agents tuân thủ cùng quy tắc; tạo tài liệu chi tiết trong `docs/engineering/`.
- Giữ **Conventional Commits** (`feat(scope): description`, `fix(scope): description`, ...); **không tự commit/push** nếu người dùng chưa yêu cầu.

**MUST NOT:**
- Không xóa/reset changes chưa commit của người dùng.
- Không `git reset --hard`, `git clean -fd`, `git checkout .`, `git push --force`, `docker compose down -v` trên dữ liệu hiện có.
- Không đọc ra ngoài phạm vi, leak secrets, commit `.env`, log passwords/tokens hoặc đưa secret vào báo cáo.
- Không gọi API hoặc deploy lên production, chạy migration trên production, thay đổi cloud infrastructure, tạo dịch vụ bên ngoài có tính phí mà chưa được phép.
- Không sửa field contract/backend APIs có client dùng nếu chưa đánh giá tương thích.
- Không auto-commit, auto-push, tạo release, merge hay đổi branch.
- Không nói 'đã xong', 'đã verify', 'all tests passed' nếu thực tế không đủ chứng cứ.
- Không tạo hàng trăm file rỗng hoặc lập hệ thống phức tạp không có use case.
- Không áp đặt microservices, CQRS, Kafka, GraphQL, event sourcing, Kubernetes, distributed tracing, S3, email thật hoặc external OAuth khi không thuộc yêu cầu nền tảng.

## 0.3. Ưu tiên yêu cầu và xử lý repo hiện hữu

1. Yêu cầu trực tiếp của người dùng và ràng buộc an toàn.
2. Hành vi hiện có và backward compatibility đã xác minh trong source.
3. Repository instructions (đọc, giữ, hợp nhất, nêu xung đột).
4. Engineering Standards bên dưới.
5. Convention chính thức của package đang dùng.

Khi có mâu thuẫn, chọn giải pháp ít phá vỡ nhất; ghi quyết định vào `docs/engineering/DECISIONS.md`. Nếu xung đột buộc phải phá data/API/security mới hỏi người dùng.

**Không hỏi người dùng các thông tin có thể lấy từ source, package.json, lockfile, tests, Git hoặc docs.**

## 0.4. Mục tiêu kết thúc

Sau khi triển khai, từ một máy mới có Node LTS, pnpm, Git và Docker/Compose, developer phải có thể:

1. Clone repository.
2. Copy `.env.example` thành `.env`, điền các secrets và giá trị bắt buộc theo hướng dẫn.
3. Khởi động PostgreSQL và Redis bằng Compose với isolation và healthchecks.
4. Cài dependencies bằng frozen lockfile.
5. Chạy migrations đúng cách.
6. Chạy NestJS ở development mode.
7. Truy cập `/api/v1/health/live`, `/api/v1/health/ready` và Swagger tại đường dẫn đã chọn.
8. Register/login/refresh/logout, gọi protected `/users/me` và quyền admin/authorization demo nếu đã triển khai.
9. Thử các invalid requests để nhận status/error response đúng chuẩn.
10. Chạy lint/typecheck/build/unit/integration/e2e tests.
11. Build Docker image production và khởi chạy với environment-based configuration.
12. Dùng Codex/Claude Code trong repo và được tự động hướng dẫn đọc đúng rules.

Nếu môi trường chạy Codex không có Docker daemon, internet hoặc chưa có biến môi trường cần thiết, phải hoàn thành mọi hạng mục khác có thể thực hiện, đánh dấu phần chưa kiểm thử, ghi lệnh tái xác minh; không giả định PASS.

---

# 1. TECHNOLOGY BASELINE & VERSION POLICY

## 1.1. Công nghệ mục tiêu

| Hạng mục | Ưu tiên | Quy tắc lựa chọn |
|---|---|---|
| Runtime | Node.js **Active LTS** | Bắt đầu bằng kiểm tra runtime + engine; tránh Alpha/Current cho production |
| Package manager | **pnpm** | Một lockfile duy nhất, dùng Corepack/packageManager khi phù hợp |
| Framework | **NestJS 12** nếu repo đang ở v12 | Giữ major compatible, patch/minor ổn định; không tự upgrade major thiếu lý do |
| Language | **TypeScript strict** | Không tắt strict để 'fix' build |
| Module system | **Giữ ESM/NodeNext nếu đã chọn** | Không đổi sang CJS khi CLI migration không chạy; sửa đúng ESM execution path |
| HTTP adapter | Express nếu repo dùng Express | Không đổi Fastify/Native adapter nếu không có yêu cầu |
| Configuration | `@nestjs/config` + Zod | Typed validated single source of truth; giữ implementation hợp lệ đang có |
| Input validation | `class-validator` + `class-transformer` nếu repo đã dùng | Không kết hợp 2 kiểu schema cho cùng một DTO không có lý do |
| Database | PostgreSQL stable | Docker local + TypeORM + migrations |
| ORM | TypeORM stable và @nestjs/typeorm compatible | Xác minh peer deps, ESM CLI, driver và migrations |
| Cache | Redis stable | Cache adapter an toàn, namespace/TTL/invalidation rõ ràng |
| Auth | JWT access/refresh + Argon2id + Nest Guards | Giữ payload tối thiểu, rotation/revocation, tránh storage plaintext refresh token |
| RBAC | Roles/permissions theo model đơn giản | Có policy hữu ích và tests, không làm full IAM hệ thống |
| API docs | @nestjs/swagger | OpenAPI chính xác, docs môi trường production có bảo vệ hoặc disable |
| Logger | Structured logger thích hợp NestJS | Correlation id, request duration, redaction; chọn tối giản |
| Security | Helmet, CORS allowlist, throttle, strict DTO | Defense-in-depth |
| Testing | Vitest/Jest đang có + Supertest | Giữ runner hiện hữu; tránh migration test framework ngoài scope |
| Quality | CLI-provided linter + Prettier + CI | Không thêm linter thứ 2 trùng trách nhiệm |
| Local Infra | Docker Compose | Services, volumes, healthchecks, no destructive reset |
| Prod packaging | Multi-stage Dockerfile | Non-root, production deps, health signal, shutdown |
| Governance | `AGENTS.md`, `CLAUDE.md`, `docs/engineering/` | Shared rules; entry points gọn, tải tài liệu chi tiết theo task |

**Thông tin tham chiếu tại 03/11/2026:** Node 26 là Active LTS; NestJS release v12.3.0; `@nestjs/typeorm` 12.0.2; TypeORM 1.1.2. Đây chỉ là *baseline để đối chiếu*, KHÔNG phải yêu cầu cưỡng ép nâng cấp repo nếu installed versions khác. Trước khi cài phải kiểm tra registry/official release notes/peer dependency, tương thích Nest 12 và TypeScript. Đặc biệt không dùng nightly, rc hoặc beta nếu đã có stable phù hợp.

**Nguồn chính thức:**
- https://nodejs.org/en/about/previous-releases
- https://github.com/nestjs/nest/releases
- https://docs.nestjs.com/
- https://github.com/nestjs/typeorm/releases
- https://typeorm.io/docs/
- https://docs.nestjs.com/techniques/configuration
- https://docs.nestjs.com/techniques/validation
- https://docs.nestjs.com/security/authentication
- https://docs.nestjs.com/security/authorization
- https://docs.nestjs.com/openapi/introduction
- https://docs.docker.com/compose/
- https://developers.openai.com/ (Codex guidance)

Nếu tài liệu thay đổi, follow docs của phiên bản được chọn thực tế. Không bịa code API dựa trên bản cũ.

## 1.2. Dependency policy

- Kiểm tra `pnpm-lock.yaml`, `pnpm why <package>`, `pnpm list`, version và peer requirements.
- Không dùng `--force` hoặc `--legacy-peer-deps` để che xung đột.
- Không thêm dependency khi Node/Nest native features đã xử lý tốt.
- Package nào chỉ dùng để test/dev phải ở `devDependencies`.
- Chọn package có maintenance/security posture tốt; ghi lý do nếu thêm package ít phổ biến.
- Giữ `pnpm-lock.yaml` đồng bộ với `package.json` và `packageManager` pin phù hợp.
- Nếu có security advisory có thể xử lý an toàn, ưu tiên patched release, ghi changelog.

---

# 2. MILESTONE 0 — READ-ONLY REPOSITORY AUDIT

**Tuyệt đối thực hiện trước khi edit.**

## 2.1. Khảo sát bắt buộc

Chạy những lệnh phù hợp (điều chỉnh theo shell/OS):

```bash
pwd
git status --short --branch
git branch --show-current
git diff --stat
find . -maxdepth 3 -type f \
  -not -path '*/node_modules/*' -not -path '*/dist/*' \
  -not -path '*/.git/*' | sort | head -250
cat package.json
```

Đọc có chọn lọc `src/main.ts`, `src/app.module.ts`, `src/config/*`, các module hiện có, `tsconfig*`, Nest CLI, test configs, Docker, GitHub Actions, README, `.gitignore`, `AGENTS.md`, `CLAUDE.md`, nested rules và mọi file vừa được người dùng thêm vào repo.

**Không dump secrets từ `.env`**. Dùng `.env.example` và names-only inspection khi cần.

### Điều tra chi tiết

- CLI version, Nest packages, major mismatch, Node engines.
- Module system ESM/NodeNext, import extension `.js` của TypeScript NodeNext, decorator settings, aliases/path mapping.
- App bootstrap hiện có: prefix, CORS, Helmet, ValidationPipe, shutdown hooks.
- Config schema/validation đã tạo; kiểm tra default precedence `process.env`, `.env`, CLI migrations và runtime typed configuration.
- Controller hiện tại (`Hello World`), route còn được test, default e2e tests.
- DB/Redis/Swagger/Auth/Users/Health hiện có hay chưa.
- Test runner (Vitest/Jest), smoke tests, scripts.
- Git working tree; phân biệt files đang thay đổi do user với files thuộc scope.

## 2.2. Preflight baseline report

Trước khi viết code, đưa ra tóm tắt có cơ sở:

| Finding | Existing state | Action | Reason / Risk |
|---|---|---|---|
| Nest/Node/tooling | ... | keep/upgrade | ... |
| Architecture | ... | keep/evolve | ... |
| Config | ... | keep/fix | ... |
| API bootstrap | ... | keep/complete | ... |
| DB, cache, auth, tests | ... | implement | ... |

Lập kế hoạch `docs/implementation/BOILERPLATE_PLAN.md` có milestones, acceptance checks và progress. Không dừng ở chỉ lập kế hoạch: tiếp tục code trong cùng run khi khả thi.

## 2.3. Anti-regression baseline

- Nếu scripts tồn tại, kiểm tra build/test/lint trước khi sửa để phân biệt pre-existing failures.
- Nếu baseline có lỗi, ghi rõ và không gán lỗi đó cho thay đổi mới.
- Chỉ xử lý existing failure nếu nó trực tiếp chặn triển khai hoặc kiểm thử, và document lý do.
- Không làm mất route Hello World trước khi có route thay thế và tests.

---

# 3. FULL EXECUTION ROADMAP — TRIỂN KHAI TỪ ĐẦU TỚI CUỐI

Hãy thực hiện theo milestones. **Mỗi milestone: implement → targeted tests → review diff → mark status → next milestone.** Không chỉ liệt kê milestone rồi dừng.

| Phase | Deliverable | Success criteria |
|---|---|---|
| 0 | Repo audit & baseline | Có inventory/version/module map; xác định changes cần bảo toàn |
| 1 | AI governance | `AGENTS.md`, `CLAUDE.md`, engineering docs cùng một SSOT |
| 2 | Architecture & tooling | Feature-first layout; lint/format/typecheck; package scripts; Git hooks phù hợp |
| 3 | Centralized config | Typed Zod, env.example, fail-fast invalid config, test config |
| 4 | HTTP bootstrap | API prefix/version, ValidationPipe, CORS, Helmet, request ID, error/success contract |
| 5 | Database/TypeORM | Postgres Compose, typed DB config, migration run/generate/revert/status, connection |
| 6 | Health/observability | Liveness/readiness, logger structured, graceful shutdown, error redaction |
| 7 | Users module | Entity/repository/service/DTO/mapper, CRUD phù hợp security, constraints |
| 8 | Auth & RBAC | Register/login/me/refresh/logout, guards, roles/permission demo, auth tests |
| 9 | Redis/cache | Managed cache connection, TTL, namespace, invalidation + resilience tests |
| 10 | Swagger/OpenAPI | Document routes, errors, auth, DTO, pagination, docs gating |
| 11 | Quality/tests | Unit, integration, E2E, migration tests, CI + security checks |
| 12 | Docker & deployment | Dev Compose, prod Dockerfile, deploy/runbook, smoke test |
| 13 | Final hardening | Full verification, code review, doc consistency, final report tables |

Các phase có thể nhóm lại để giảm thay đổi nhưng không được bỏ success criteria. Nếu đã có implementation tốt, giữ lại và chỉ bổ sung phần thiếu. **Không tạo hai service cạnh tranh cho cùng một chức năng.**

---

# 4. PHASE 1 — AI ENGINEERING GOVERNANCE: CODEX + CLAUDE CODE

## 4.1. Mục tiêu

Thiết lập instructions bền vững: mỗi lần Codex hoặc Claude Code làm việc trong repository phải biết phải đọc gì, hiểu code trước khi sửa, tuân thủ kiến trúc, Git, tests và format báo cáo.

### Files bắt buộc (merge nếu đã tồn tại)

```text
AGENTS.md
CLAUDE.md
docs/engineering/README.md
docs/engineering/ENGINEERING_STANDARDS.md
docs/engineering/ARCHITECTURE.md
docs/engineering/DEVELOPMENT_WORKFLOW.md
docs/engineering/GIT_CONVENTION.md
docs/engineering/TESTING_STANDARDS.md
docs/engineering/SECURITY_STANDARDS.md
docs/engineering/DECISIONS.md
```

Có thể thêm `docs/engineering/MODULE_BLUEPRINT.md` và `docs/engineering/API_CONVENTIONS.md` khi tài liệu dài cần tách, nhưng tránh tài liệu trùng nội dung.

## 4.2. AGENTS.md (Codex)

- Đặt ở root repository, ngắn gọn, có ý nghĩa độc lập.
- **Codex tự động đọc AGENTS.md theo scope**; không giả định nó tự load tất cả file trong `docs/engineering` nếu chỉ được trỏ link. Explicitly instruct to read required documents at beginning of task.
- Giữ file root instruction gọn, ưu tiên dưới giới hạn mặc định ~32 KiB tổng hướng dẫn, không copy toàn bộ prompt này vào `AGENTS.md`.
- Đừng tạo nested `AGENTS.md` nếu không có convention riêng thật sự; nếu có, bổ sung nhưng không mâu thuẫn.
- Nội dung cốt lõi: purpose/tech stack; safety; read-before-edit; architecture; config SSOT; DTO/response; tests; Git convention; execution flow; final report; link đến docs.
- Bắt buộc trước mỗi task: `git status`, đọc code liên quan, tìm patterns, lập plan vừa đủ, implement nhỏ, test, review, report.

## 4.3. CLAUDE.md (Claude Code)

- Cùng source of truth, cùng tiêu chuẩn cốt lõi; tránh divergence.
- Có thể dùng cơ chế import/link hỗ trợ bởi Claude Code nhưng vẫn nhắc trực tiếp các quy tắc quan trọng.
- Phải hướng dẫn Claude Code đọc file governance chính xác trước khi làm task.
- Nếu `.claude/` đã có rules/skills, đọc và hợp nhất thay vì xóa hoặc duplicate.

## 4.4. Source of Truth và maintenance

- `docs/engineering/` là nguồn chuẩn chi tiết.
- Root files là entry-points; mỗi file phải trỏ tới danh sách docs chính xác.
- Nếu có thay đổi architecture, env, Git, testing, security: cập nhật docs source và rà soát hai entry-points.
- Những docs dài không được 'liên kết ma': tất cả đường dẫn phải tồn tại.
- Phân biệt **MUST**, **SHOULD**, **MAY**; quy tắc rõ ràng, có ví dụ và verification.
- Không claim AGENTS.md/CLAUDE.md auto-validate code; đó là hướng dẫn AI, còn CI/hooks mới là enforcement kỹ thuật.

## 4.5. Enforceable Git conventions

Thiết lập, nếu phù hợp repository:
- Commitlint với Conventional Commits.
- Husky `commit-msg` hook chạy commitlint.
- `pre-commit` chạy lint-staged trên file changed.
- Không tạo hook phải phụ thuộc vào global binary chưa hướng dẫn cài.
- `lint-staged` không được silently modify unrelated files.
- GitHub Actions chạy format check/lint/typecheck/build/test.
- Hook phải hiệu quả, tương thích pnpm và CI.

**Không tự tạo commit** dù đã thiết lập commit hooks.

---

# 5. PHASE 2 — ARCHITECTURE, CODE ORGANIZATION & PROJECT TOOLING

## 5.1. Architecture target

Lựa chọn: **Modular Monolith + Feature-first + Pragmatic Clean Architecture**.

- `src/config`: configuration definitions / validated source.
- `src/common`: technical, stateless, domain-agnostic cross-cutting components.
- `src/database`: data source/migrations/seeds/DB-specific utilities.
- `src/infrastructure`: shared adapters (logger, cache, external I/O).
- `src/modules`: business modules (users, auth, roles/permissions, health).
- `test`: e2e/integration setup and shared fixtures (unit tests có thể colocate).
- `docs`: architecture/runbook.

**Target reference (create only what is actually used):**

```text
.
├── AGENTS.md
├── CLAUDE.md
├── .env.example
├── .gitignore
├── .dockerignore
├── .nvmrc
├── Dockerfile
├── compose.yaml                       # or docker-compose.yml; one canonical choice
├── compose.prod.yaml                  # only if justified
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── nest-cli.json
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── config/
│   │   ├── env.schema.ts
│   │   ├── env.validation.ts
│   │   ├── app.config.ts
│   │   ├── database.config.ts
│   │   ├── auth.config.ts
│   │   └── redis.config.ts
│   ├── common/
│   │   ├── constants/
│   │   ├── decorators/
│   │   ├── dto/
│   │   ├── enums/
│   │   ├── exceptions/
│   │   ├── filters/
│   │   ├── interceptors/
│   │   ├── interfaces/
│   │   ├── pipes/
│   │   └── utils/
│   ├── database/
│   │   ├── data-source.ts
│   │   ├── migrations/
│   │   └── seeds/
│   ├── infrastructure/
│   │   ├── logger/
│   │   └── cache/
│   └── modules/
│       ├── health/
│       ├── users/
│       │   ├── dto/
│       │   ├── entities/
│       │   ├── repositories/        # only if abstraction useful
│       │   └── tests/               # or co-located *.spec.ts
│       ├── auth/
│       │   ├── dto/
│       │   ├── guards/
│       │   ├── strategies/
│       │   └── tests/
│       └── authorization/
├── test/
│   ├── e2e/
│   ├── integration/
│   ├── fixtures/
│   └── setup/
├── docs/
│   ├── engineering/
│   ├── implementation/
│   ├── api/
│   └── operations/
├── scripts/
└── .github/workflows/
    └── ci.yml
```

Do **not** create empty `mail/`, `storage/`, `queue/`, `external-services/`, `cqrs/` or every possible layer purely for aesthetics.

## 5.2. Clean layer boundaries

Request → Guard/Pipe → Controller → Application service/use case → Repository/Port → ORM → Postgres.

Response DTO/Mapper → Interceptor → HTTP response; errors → typed exception → Global filter.

- Controller chỉ parse inputs, gọi services, trả output; không có DB query/business rules.
- Service chịu orchestration/business rules; tránh `GodService`.
- Repositories truy vấn, không chứa cross-domain decisions.
- Mapping ẩn các internal fields, đặc biệt credentials/token hashes.
- Inter-module communication qua exported providers/public contracts; tránh deep imports vào internals.
- DTO không là database entity; input không đồng nhất domain model.
- Domain không import NestJS/TypeORM nếu đã tạo Domain layer đúng nghĩa.
- Infrastructure adapters có contract nếu cần thay thế/test; không tạo abstraction giả.

## 5.3. Tooling/scripts

Kiểm tra `package.json` và bổ sung các scripts thật sự chạy được:

```text
start
start:dev
start:prod
build
lint
format
format:check
typecheck
test
test:watch
test:coverage
test:integration
test:e2e
db:migrate
db:migrate:revert
db:migrate:show
db:migrate:generate
db:seed            # only if implemented
```

Tất cả script phải phản ánh đúng test runner, ESM, CLI và folder thực tế. Đừng thêm `script` trỏ tới lệnh không tồn tại. Các lệnh `db:*` phải thật sự chạy sau khi có DB và hỗ trợ documented flags. `format` là write; `format:check` chỉ check trong CI.

---

# 6. PHASE 3 — CENTRALIZED ENVIRONMENT / CONFIGURATION

Đây là **hard requirement**. Nếu repo đã có Zod + ConfigModule thì **mở rộng và sửa lỗi** thay vì viết lại không cần thiết.

## 6.1. Configuration contract

- One validated environment boundary: `env.schema.ts` + `env.validation.ts` + registered namespaced config.
- Không rải `process.env` trong controller, service, repository, entity, auth provider, Redis adapter.
- Ngoại lệ có kiểm soát: pre-Nest CLI/bootstrap DataSource (migrations), nhưng phải tái sử dụng **cùng schema/parser** và ghi giải thích vì sao cần bridge.
- Fail fast: invalid port, empty required secrets, wrong URL, non-positive TTL/pool limits, missing production credentials.
- Typed configuration injection, không lạm dụng loose string keys.
- Không cấu hình `skipProcessEnv`, cache, load order hoặc schema bridge theo phỏng đoán: kiểm tra API thực tế của `@nestjs/config` version hiện dùng và test precedence (`.env` vs process).
- Defaults chỉ cho giá trị không nhạy cảm, hợp lý cho local; auth secret không có insecure fallback.
- `.env.example` đầy đủ, không chứa secret thật; `.env` git-ignored.
- Support Docker environment injection và tests, không bắt buộc dùng `.env` file ở production.
- Config tests cho missing, malformed, invalid enum, URL, port, invalid password/secret lengths; bảo đảm error message không leak secret values.

## 6.2. Suggested env contract (refine to actual implementation)

```dotenv
# App
NODE_ENV=development
APP_NAME=nestjs-boilerplate
APP_PORT=3000
APP_HOST=0.0.0.0
APP_API_PREFIX=api/v1
APP_CORS_ORIGINS=http://localhost:3001,http://localhost:5173
APP_CORS_CREDENTIALS=false
APP_TRUST_PROXY=false

# Database (values are EXAMPLES only)
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=replace_with_local_password
DB_DATABASE=nestjs_boilerplate
DB_SSL=false
DB_POOL_SIZE=10

# JWT: DO NOT commit real keys
JWT_ACCESS_SECRET=replace_with_long_random_secret
JWT_REFRESH_SECRET=replace_with_a_different_long_random_secret
JWT_ACCESS_TTL_SECONDS=900
JWT_REFRESH_TTL_SECONDS=604800
JWT_ISSUER=nestjs-boilerplate
JWT_AUDIENCE=nestjs-boilerplate-api

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0
REDIS_KEY_PREFIX=nestjs-boilerplate
REDIS_DEFAULT_TTL_SECONDS=60

# OpenAPI & logging
SWAGGER_ENABLED=true
LOG_LEVEL=info

# Request limits/rate limits (exact names/implementation may differ)
HTTP_BODY_LIMIT=1mb
THROTTLE_TTL_SECONDS=60
THROTTLE_LIMIT=60
```

**Security**: `.env.example` placeholder values phải được nhận diện và chặn trong production nếu chúng có thể bị dùng nhầm làm real secrets. Có thể cung cấp script/local setup chỉ sinh secrets trong `.env` (gitignored), không in secrets ra log.

## 6.3. CORS/host/proxy chính xác

- CORS allowlist, validate absolute HTTP(S) origins and trim/dedupe.
- Không dùng `origin: '*'` kết hợp credentials.
- CORS chỉ là browser policy, không thay thế auth.
- Configure trust proxy nếu thực sự chạy sau reverse proxy, không bật mặc định khi không rõ topology.
- API prefix được đặt ở một nơi; tránh `/api/v1/v1` hoặc double versioning.
- Swagger basePath và test URLs phải khớp prefix.

---

# 7. PHASE 4 — HTTP BOOTSTRAP, UNIFIED CONTRACT, ERROR/VALIDATION

## 7.1. Thin main.ts, shared bootstrap

- main.ts làm composition root, không chứa business logic.
- `helmet`, CORS, `setGlobalPrefix`, global pipes, filters, interceptors, logging, shutdown hooks đăng ký theo thứ tự đúng.
- Nếu use global interceptors/filters phụ thuộc DI: ưu tiên `APP_INTERCEPTOR`/`APP_FILTER` providers thay vì tự new class với dependencies.
- Chọn một response serializer; không double wrap JSON.
- Xử lý các endpoint không nên wrap (file streaming, raw responses, SSE, webhooks, health if explicitly exempt).
- Khi boot fails, log nguyên nhân an toàn và trả non-zero exit code; không để unhandled startup error lặng lẽ.
- Shutdown cleanly đóng HTTP server/DB/Redis, handle signals phù hợp.

## 7.2. API response contracts

Thống nhất shape, ví dụ:

```json
{
  "success": true,
  "message": "Users retrieved successfully",
  "data": [{"id": "uuid", "email": "demo@example.com"}],
  "meta": {"page": 1, "limit": 10, "total": 1, "totalPages": 1},
  "requestId": "..."
}
```

Error example:

```json
{
  "success": false,
  "message": "Email is already in use",
  "errorCode": "USER_EMAIL_ALREADY_EXISTS",
  "details": null,
  "requestId": "..."
}
```

- Đây là contract mẫu; chọn và document **một chuẩn duy nhất**, dùng nhất quán cho HTTP APIs.
- HTTP status codes vẫn chính xác; response body không thay thế cho status.
- Stable `errorCode` cho domain failures và validation. Không chứa stack trace, SQL/driver internals hoặc secret.
- Pagination contract: page >=1, limit 1..max, total >=0, totalPages derived; deterministic sorting; query DTO parsed đúng `class-transformer`.
- Date responses ISO-8601 UTC, document timezone policy.
- Avoid returning TypeORM Entity trực tiếp; use response DTO/mapper.

## 7.3. Validation rules

- Global DTO validation (`transform`, `whitelist`, `forbidNonWhitelisted`, safe error shape).
- DTO decorated correctly; don't assume `@IsOptional` works with null/undefined business semantics unless verified.
- Avoid implicit coercion of booleans (`"false"`), `NaN`, empty strings; prefer explicit transform/parser.
- Validate UUID, pagination, sort allowed fields, email normalization, max string lengths, password policy.
- Unknown fields rejected for write endpoints; API contract documented.
- Nested DTO requires nested validation decorators and type transform when applicable.
- User input always untrusted; ORM query builder parameterized.

## 7.4. Error filter & exception taxonomy

- Global exception filter maps known HTTP/business errors, validation, unique/foreign-key constraint conflicts, and unexpected exceptions.
- Unexpected 500: generic client message; full sanitized internal diagnostics logged with requestId.
- No blanket `catch(error){ throw new InternalServerErrorException(); }` destroying context everywhere.
- Handle conflict/error mapping centrally without leaking database constraint names unless safe.
- Request ID from a trusted validated header or generated; bound length/character set; propagate in response/log.
- Test error content for sensitive data leaks and consistent fields.

## 7.5. HTTP security

- Helmet, CORS, global throttling with route overrides for auth endpoints, body size limits.
- Use correct throttler API for installed @nestjs/throttler version.
- Throttling per instance vs distributed Redis store distinction must be documented; don't claim in-memory throttle is globally distributed.
- Swagger should be enabled only in dev/test by default, or require secure access in production.
- No wildcard CORS in production; no public exception debug endpoint.

---

# 8. PHASE 5 — POSTGRESQL + TYPEORM + MIGRATIONS

## 8.1. PostgreSQL local development

- Compose service with stable PostgreSQL major, healthcheck, named volume, env-based credentials.
- Expose host port only for local dev where needed; production should not expose Postgres publicly.
- Use dedicated dev/test DB credentials and distinct database names.
- Credentials from `.env`; no secret hardcoding in compose source.
- Document `docker compose up -d postgres`, `docker compose ps`, `docker compose logs`, `docker compose exec` commands.
- Do not run `down -v` against existing volumes automatically.

## 8.2. ORM setup

- Install compatible `@nestjs/typeorm`, `typeorm`, `pg` and necessary packages; validate exact versions.
- Centralized DB options; `TypeOrmModule.forRootAsync` injected typed config.
- **Always `synchronize: false`**, even in local/test unless a transient test explicitly isolates DB and has justification. Prefer migrations in tests.
- `migrationsRun: false` for app startup; explicit scripts and deployment migration step.
- Proper SSL configuration, timeouts, pool size, retries and connection lifecycle.
- Avoid logging credentials, query params with sensitive values or full SQL binds.
- No silent schema drift or auto-generated migration containing unrelated destructive changes.

## 8.3. ESM TypeORM CLI — high priority

Current project may be ESM/NodeNext. **Do not blindly copy old `typeorm-ts-node-commonjs` commands.**

- Read package `type`, `tsconfig` module resolution, compiled output path, TypeORM v1 CLI docs.
- Ensure `src/database/data-source.ts` can be executed for dev migrations and compiled `dist` data source can run in production.
- Reuse the SAME validated DB config (without importing Nest module bootstrap) so CLI doesn't depend on app being started.
- Verify scripts by **actually running them** on disposable/local DB:
  - `db:migrate:show`
  - `db:migrate`
  - `db:migrate:revert` only on isolated disposable test DB, not user data.
  - `db:migrate:generate` on expected schema if provided; review diff, no unintended migration.
- Confirm TS vs JS migration loading and extension handling (`.ts` source, `.js` build) for actual runtime.
- Handle CLI arguments with pnpm and ESM loader correctly; no command listed in README unless tested.

## 8.4. Schema conventions

- `users`: UUID primary key; normalized email + unique; password hash; status; role relation as needed; created/updated timestamps; optional deleted timestamp only with policy.
- Auth sessions/refresh-token state: design supports rotation, revocation, replay handling without storing plaintext refresh tokens; consider hashed token/jti, device/session state, expiration and cleanup.
- Roles/permissions: start minimal, explicit `USER`/`ADMIN` policy; don't use self-signup role assignment from client.
- Explicit column types for money, counters, timestamps; UTC policy; indices on searchable fields.
- Unique constraints enforced at DB level; map duplicate errors to stable 409 responses.
- Never depend only on pre-check for unique email (race condition).
- Migration naming timestamped; reviewed, deterministic; test `up` on empty DB and safe downgrade strategy if supported.
- Seeding safe, idempotent, dev/test only by default; no default production admin password.
- Test factories/builders distinct from seeds.

## 8.5. Transaction/concurrency

- Transaction for multi-row changes and refresh token rotation where needed.
- Correct transaction manager usage, no mixing transactional and default repositories in transaction scope.
- Protect critical operations against replay/races with DB constraints/locks/conditional updates as appropriate.
- Document isolation trade-offs; avoid global transactions for read-only endpoints.

---

# 9. PHASE 6 — HEALTH, LOGGING, OBSERVABILITY, LIFECYCLE

## 9.1. Health endpoints

Choose and document:

```text
GET /api/v1/health/live
GET /api/v1/health/ready
```

- Liveness: returns process alive; **must not** fail merely because database is temporarily unavailable.
- Readiness: checks critical dependencies (Postgres; Redis if absolutely required for correct traffic handling) with bounded timeouts and controlled error shape.
- Avoid dumping connection strings, version details or stack traces.
- Exempt health from global throttling or adapt appropriately; Docker healthcheck uses correct endpoint and listener.
- Verify `live` still passes when DB down, `ready` fails safely when dependency unavailable; if Redis optional, document degradation policy.

## 9.2. Structured logging

- Centralized logger; choose Nest JSON logger or Pino depending on actual need, avoid 2 competing stacks.
- Consistent fields: level, timestamp, service, context, requestId, method, path, status, durationMs.
- Redact Authorization, Cookie, password, token, secret and PII where applicable.
- Production log format machine-readable; dev readable if desired.
- Do not log entire request/response bodies by default.
- Avoid excessive duplicate logs for same exception.

## 9.3. Graceful shutdown

- Nest shutdown hooks; close Redis/ORM connections and HTTP server predictably.
- Docker `SIGTERM` handling and reasonable shutdown timeout.
- No hardcoded `process.exit(0)` when failure happens.

---

# 10. PHASE 7 — USERS MODULE (REAL IMPLEMENTATION, NOT SKELETON)

## 10.1. Contract and access control

Design a representative Users module, sufficiently complete to demonstrate architecture and tests, without accidental public admin APIs.

Recommended endpoints (adapt to current routing):

```text
GET    /api/v1/users/me                   # authenticated, current user
PATCH  /api/v1/users/me                   # authenticated profile fields only
GET    /api/v1/users                      # ADMIN only, paginated
GET    /api/v1/users/:id                  # ADMIN only or safely scoped
PATCH  /api/v1/users/:id                  # ADMIN only, guarded fields
DELETE /api/v1/users/:id                  # ADMIN only, explicit policy
```

`POST /users` public must NOT permit privilege/role/verified flags; public registration should be handled by Auth register flow.

### DTOs and data contracts

- `CreateUser` internal command vs `RegisterDto` boundary; no password hashes exposed.
- `UpdateSelfDto` only self-editable fields (e.g. displayName); never accept `role`, `isAdmin`, `passwordHash`.
- `UpdateUserAdminDto` only if admin use case genuinely needed and tested.
- `UsersQueryDto`: page/limit/sort/search allowlist; sane max limit.
- `UserResponseDto` excludes password hash, refresh-token hashes, sessions, deleted fields.
- Normalized email (trim/lowercase if policy chooses), case-insensitive uniqueness/constraint, test it.
- UUID validation, not found 404, conflict 409, forbidden 403, unauthorized 401.

## 10.2. Database and service

- Repository/data-access layer handles queries; service enforces policy and business invariants.
- Avoid `find()` without a limit on collection.
- Deterministic stable ordering with tie-breaker.
- No mass-assignment from raw request body into persistence entity.
- Explicit mapping from DTO to allowed database fields.
- Self-update must use authenticated identity, never trust client-supplied userId.
- If soft delete implemented, define queries and re-registration behavior.
- Document update concurrency and unique constraint handling.

## 10.3. Tests

- user create/lookup, normalization, duplicate email.
- list pagination/limit/max/search/sort invalid values.
- private fields never leaked in JSON.
- self vs other user authorization.
- invalid UUID/not found.
- admin-only access.
- constraint race, where practical in integration tests.

---

# 11. PHASE 8 — AUTHENTICATION + AUTHORIZATION (SECURITY FIRST)

## 11.1. Public/authenticated endpoints

Recommended minimal auth API:

```text
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/refresh
POST /api/v1/auth/logout
GET  /api/v1/auth/me                       # or only /users/me; avoid duplication
```

Avoid redundant `/auth/me` and `/users/me` if both serve exactly same contract; select one canonical endpoint and document.

## 11.2. Passwords

- Argon2id (current stable library), unique per-password salts handled correctly by library.
- Password policy minimum length and maximum length; no plaintext in logs, DTO response, DB or snapshots.
- Authentication never compares raw passwords.
- Timing/error response design avoids detailed account enumeration where practical.
- Registration role is server-assigned (USER), not client-controlled.
- No default admin registration bypass.

## 11.3. JWT / refresh sessions

- Access JWT: short TTL, signature verified, algorithm allowlist, issuer/audience if configured, typed claims.
- Refresh token: separate secret/key, separate TTL and token type; do not treat access token as refresh token.
- Rotation + server-side persistence of session state/hashes/jti; revoke on logout; detect replay if feasible.
- Prefer one-time refresh semantics, transactional update/atomic check; prevent concurrent refresh from both succeeding.
- Security response for invalid/expired/forged/revoked refresh token; do not reveal internal verification details.
- Document transport: Authorization Bearer for access token; refresh body or HttpOnly cookie by design, with CSRF considerations if cookie. **Choose one consistent safe policy**, no accidental mix.
- If using cookie: `HttpOnly`, `Secure` production, `SameSite` policy, CSRF mitigation, CORS credentials correctly configured.
- Don't write tokens into logs, Swagger examples with real values, `.env.example`, snapshots.
- Refresh token hash strategy should be practical: unique opaque session token or JWT jti lookup and HMAC hashing if appropriate; review security and replay design.
- JWT secret validation must reject placeholders/short secrets in production.

## 11.4. Authorization

- Guards for authenticated routes, `@Public()` explicitly scoped; secure by default where feasible.
- Distinguish 401 unauthenticated and 403 unauthorized.
- Roles guard and `@Roles()` decorator with predictable semantics.
- Ensure role checks use trusted server-side claims/DB policy with clearly documented staleness semantics.
- Example route `GET /users` ADMIN only, test USER forbidden.
- Prefer simple RBAC; no intricate multi-tenant ACL if not needed.
- No hardcoded role checks scattered across controllers.

## 11.5. Auth test cases minimum

1. Register valid user -> expected status/data, user DB created.
2. Missing/invalid email or weak password -> validation failure.
3. Duplicate email (including case variants) -> conflict.
4. Password stored hashed; never returned.
5. Login valid -> valid access+refresh according to contract.
6. Wrong email/password -> safe failure (no user enumeration).
7. No token -> 401.
8. Malformed access token -> 401.
9. Expired access token -> 401.
10. Refresh token used as access -> 401.
11. Access token used as refresh -> 401.
12. Refresh rotates token; old refresh rejected.
13. Logout revokes refresh session.
14. Refresh after logout -> 401.
15. Invalid refresh signature/expired -> 401.
16. Concurrent refresh/replay test if implemented.
17. Regular USER cannot call ADMIN route -> 403.
18. ADMIN can call authorized route.
19. Self-update cannot modify role/passwordHash.
20. Response never leaks tokenHash/passwordHash or secret.

---

# 12. PHASE 9 — REDIS / CACHE FOUNDATION

## 12.1. Scope

- Compose Redis stable with protected local port or internal-only network; credentials if deployed.
- Central Redis configuration from Zod; connection lifecycle managed by provider.
- Shared cache adapter with typed get/set/del and TTL; namespaced keys, predictable serialization.
- Cache only data/use cases where consistency/invalidations are understood; do not blindly cache all endpoints.
- Do NOT cache auth responses, raw access/refresh tokens or personal information without explicit policy.
- Graceful Redis shutdown, bounded reconnect/timeout behavior.
- Document whether Redis is critical for readiness or optional for graceful degradation.

## 12.2. Verification

- Set/get/expire/invalidate unit/integration tests.
- Prefix and TTL validation.
- Redis unavailable behavior: system fails fast if mandatory, degrades in a documented safe manner if optional.
- Cache invalidation after update for any endpoint using cache.

---

# 13. PHASE 10 — SWAGGER / OPENAPI

- Integrate installed compatible `@nestjs/swagger`.
- API title/version/description centralized in configuration or docs constants.
- Document DTOs, required/optional fields, response status/error codes, pagination, bearer auth.
- Consistent route groups/tags and examples with fake, non-secret values.
- Prefer generated OpenAPI spec / JSON endpoint where secure/appropriate.
- Swagger UI route documentable, e.g. `/docs`; do not accidentally nest prefix twice.
- Production default off (or authenticated), never expose sensitive internal/debug endpoints.
- Verify Swagger JSON valid and includes all promised endpoints and expected security scheme.
- Ensure OpenAPI actually represents global response envelope (custom decorators/generics where needed).

---

# 14. PHASE 11 — TEST QUALITY, CI, GIT ENFORCEMENT

## 14.1. Test strategy

**Retain the existing test runner.** If repo uses Vitest, use Vitest-compatible mocks/config. If Jest, keep Jest. No surprise framework migration.

Test layers:

- Unit: services/use cases/validators/mappers/token service/config parser.
- Integration: Postgres repository/migrations, Redis cache, transaction invariants.
- E2E: HTTP status and full request/response/DB side effects/auth flows.
- Contract: response and error schemas, Swagger route presence.
- Regression: issues identified while implementing.

**Minimum quality expectations:**
- Every nontrivial service has success/failure tests.
- Critical auth, DB, configuration, security code has negative and boundary cases.
- Tests deterministic, no reliance on real external networks or current clock unless fake timers explicitly managed.
- No shared mutable fixtures causing test-order dependency.
- Integration/e2e test DB isolated from dev/production; never wipe existing user DB.
- Mock external boundaries, not behavior being asserted.
- If coverage threshold introduced, apply meaningful targets to business-critical code and don't game metrics.

## 14.2. CI pipeline

Configure `.github/workflows/ci.yml` (or existing provider equivalent) to run:

1. Checkout.
2. Supported Node LTS setup + pnpm cache/frozen lockfile.
3. `pnpm install --frozen-lockfile`.
4. Formatting check, lint, typecheck, build.
5. Unit tests.
6. Integration/E2E with Postgres/Redis service containers or Docker Compose when runner permits.
7. Safe test migrations on disposable DB.
8. Optional dependency vulnerability scan with clear policy for advisories; no noise-based CI breaks without defined process.

CI must NOT require production secrets; use dedicated test secrets/environment or generated ephemeral values.

## 14.3. Git conventions and enforcement

- Commit formats `feat(users): add profile update`, `fix(auth): reject replayed refresh token`, `test(database): cover migration rollback`.
- `commitlint` conventional types; sensible scopes.
- Husky and lint-staged correctly wired; `prepare` script works on CI/no Git gracefully.
- No automatic commits, no force push.
- Review staged/unstaged diff before reporting.

---

# 15. PHASE 12 — DOCKER, ENVIRONMENTS & DEPLOYMENT DOCUMENTATION

## 15.1. Docker Compose for local

- Compose for PostgreSQL and Redis; optionally backend profile if useful.
- Separate host/inside-network addresses (`localhost` in host, `postgres`/`redis` in Compose network); env docs must explain.
- Correct startup/readiness dependency policy; `depends_on` alone does not equal service ready unless health condition supported/configured.
- Named volumes, healthchecks, restart policies appropriate; no automatic volume deletion.
- Development DB credentials should not be reused in production.
- Limit port exposure; avoid public Postgres/Redis in production.

## 15.2. Production Dockerfile

- Multi-stage build, frozen deps, production-only artifact/dependencies.
- Proper ESM runtime imports/dependencies/reflect metadata.
- Run non-root, minimal runtime surface.
- No copying `.env`, `.git`, tests or credentials into image (`.dockerignore`).
- Signals/shutdown handled; no accidental dev watch in production.
- `NODE_ENV=production`, measured startup, healthcheck compatible with image tooling.
- No `npm install -g` runtime dependencies without need.
- Build and run image locally if environment permits.

## 15.3. Migration deployment policy

- Application should not race to run schema migrations from every replica at startup.
- Document explicit pre-deploy migration job/one-shot command and safe rollout sequence:
  1. Backup policy/verify connection (operator responsibility).
  2. Deploy schema-compatible migration using controlled job.
  3. Deploy app image.
  4. Probe readiness and smoke test.
  5. Roll back app safely when possible; if data migration breaking, use expand-contract and forward-fix.
- Never run migration against real production DB automatically from Codex.

## 15.4. Runbooks

Create docs:
- `docs/operations/LOCAL_SETUP.md`: tools and first-run commands.
- `docs/operations/DOCKER.md`: dev/prod networking, compose, volumes, health.
- `docs/operations/DEPLOYMENT.md`: environment, migration, launch, logs, restart, smoke tests.
- `docs/operations/TROUBLESHOOTING.md`: common issues (PG auth role mismatch, ESM TypeORM CLI, port conflicts, missing env, redis unavailable, tests).
- `docs/operations/SECURITY.md`: secret rotation, least privilege, threat assumptions, no default admin credentials.
- Root `README.md` quickstart references those runbooks.

---

# 16. NON-FUNCTIONAL REQUIREMENTS & ANTI-PATTERNS

## 16.1. Non-functional requirements

**Correctness**: no fake success, validate requests, DB constraints, stable contracts.

**Maintainability**: clear ownership, no duplicate logic, no God classes, typed API, docs.

**Security**: secrets protected, no account privilege escalation, auth tested, least-privilege DB.

**Reliability**: health signals, fail-fast config, dependency shutdown, retry policy with bounds, no unbounded queue.

**Observability**: structured logs, request ID, useful error codes, no private data logging.

**Performance**: pagination max, indices, bounded queries, safe Redis cache policy.

**Portability**: local Docker + CI + production Docker, consistent app config contracts.

**Extensibility**: modules with public interfaces, no unnecessary base classes, migrations predictable.

## 16.2. Explicit anti-pattern bans

| Anti-pattern | Policy |
|---|---|
| `process.env` scattered | Central schema/validation + typed ConfigService |
| Hardcoded secrets/password | Environment/secret manager only |
| `synchronize: true` | Never in actual shared/prod DB |
| Business logic in controller | Application/domain layer |
| ORM entity exposed directly | Response mapper/DTO |
| Same utility duplicated in modules | Single owner if truly reusable |
| Giant `common` dumping ground | Domain ownership and stable shared abstraction |
| `any`, `@ts-ignore` to silence TS | Fix types, narrow unknown |
| `forwardRef()` everywhere | Fix dependency graph |
| Multiple independent API envelopes | One consistent contract |
| `catch` that masks errors | Preserve context, global filter |
| Default admin/password in source | Never |
| Raw refresh token stored as-is | Use hashed/identifier strategy with revocation |
| One migration command for dev+prod with unknown CLI | Verify TS dev and JS production separately |
| Fake README scripts | Only commands actually tested or clearly marked unverified |
| Tests adjusted to match buggy output | Fix logic and test actual expected behavior |
| Swagger public debug in production | Disabled/protected |
| Commit without user request | Not allowed |
| All dependencies installed up front unused | Implement incrementally |

---

# 17. DETAILED TEST MATRIX / ACCEPTANCE CASES

Build a matrix in `docs/implementation/TEST_MATRIX.md` with **Test ID, Feature, Scenario, Layer, Command/Test file, Result, Evidence**. Include at minimum:

| ID | Feature | Scenario | Expected |
|---|---|---|---|
| CFG-01 | Config | Valid local env | Boot success, typed values |
| CFG-02 | Config | Invalid port or CORS origin | Fail fast and safe error |
| CFG-03 | Config | Missing prod JWT secret | Fail fast |
| CFG-04 | Config | Empty/malformed DB credential | Predictable failure |
| CFG-05 | Config | Duplicate/whitespace CORS origins | Normalized or rejected predictably |
| HTTP-01 | API | GET `/api/v1/health/live` | 200, documented body |
| HTTP-02 | API | Unknown route | 404, unified error shape |
| HTTP-03 | API | Malformed JSON/body extra fields | 400 |
| HTTP-04 | API | Allowed CORS origin preflight | Proper allow headers |
| HTTP-05 | API | Disallowed CORS origin | No allow-origin header |
| HTTP-06 | API | Helmet | Security headers present |
| HTTP-07 | API | Request id | Present, sanitized, logged |
| HTTP-08 | API | 500 exception | No internal details leaked |
| HTTP-09 | API | Invalid DTO | Validation code and safe details |
| HEALTH-01 | Health | DB available | ready=healthy |
| HEALTH-02 | Health | DB unavailable | ready=unhealthy, live still OK |
| DB-01 | Migration | Fresh DB | All migrations apply |
| DB-02 | Migration | Apply twice | Idempotent/no pending changes |
| DB-03 | Migration | Revert safe migration on disposable DB | Expected schema changes |
| DB-04 | Database | Duplicate user email | Unique violation normalized to conflict |
| DB-05 | Database | Transactions rollback on failure | Atomicity preserved |
| USER-01 | Users | Get user by id | Valid DTO, no secret fields |
| USER-02 | Users | Invalid UUID | 400 |
| USER-03 | Users | Not found | 404 |
| USER-04 | Users | Pagination max, limit, ordering | Deterministic result |
| USER-05 | Users | Role field in self update | Rejected |
| AUTH-01 | Auth | Register valid | User created, hashed password |
| AUTH-02 | Auth | Register invalid email | 400 |
| AUTH-03 | Auth | Register duplicate mixed-case email | 409 |
| AUTH-04 | Auth | Login correct | Valid token pair/contract |
| AUTH-05 | Auth | Wrong password | 401 with safe message |
| AUTH-06 | Auth | Malformed/expired access JWT | 401 |
| AUTH-07 | Auth | Refresh token used as access | 401 |
| AUTH-08 | Auth | Access token used as refresh | 401 |
| AUTH-09 | Auth | Refresh rotates | New token valid, old revoked |
| AUTH-10 | Auth | Refresh after logout | 401 |
| AUTH-11 | Auth | Forged refresh token | 401 |
| AUTH-12 | Auth | Concurrent replay/refresh | At most one successful rotation |
| AUTH-13 | Auth | Self-profile update | Only allowed fields |
| RBAC-01 | Roles | USER calls admin API | 403 |
| RBAC-02 | Roles | ADMIN calls admin API | 200 |
| RBAC-03 | Roles | Client passes role=ADMIN on registration | Rejected or ignored safely |
| REDIS-01 | Cache | Set/get/expire | Deterministic TTL |
| REDIS-02 | Cache | Update triggers invalidation | No stale response |
| REDIS-03 | Cache | Redis unavailable | Documented safe behavior |
| DOCS-01 | Swagger | OpenAPI JSON | Valid, auth scheme/routes included |
| DOCKER-01 | Docker | Build image | Success with ESM runtime |
| DOCKER-02 | Docker | App + services start | HTTP smoke readiness success |
| DOCKER-03 | Docker | SIGTERM | Graceful close, no leaked sessions |
| CI-01 | Quality | lint/typecheck/build/test | All pass |
| SEC-01 | Security | Responses/logs | No password hash/token leaks |
| SEC-02 | Security | `.env`/Docker build context | No secret included |

If a case is not relevant (for instance Redis is not used to cache any endpoint), mark N/A with rationale; do not invent fake test PASS to fill matrix.

---

# 18. EXECUTION WORKFLOW (EVERY CODING TASK, INCLUDING THIS ONE)

## Step A. Read + orient

Read instructions, `git status`, relevant source, tests, scripts, docs. Record ownership and data flow.

## Step B. Analyze

State current behavior, target behavior, root cause/gaps, affected files, risks, constraints.

## Step C. Plan

Make implementation plan small enough to verify each milestone. List exact acceptance/test conditions.

## Step D. Implement

Small coherent edits; reuse patterns and existing modules; keep source clean and types strict. Update dependencies and docs only when needed. Do not change unrelated code.

## Step E. Test

Write/update tests for happy path, negative, boundaries, permission/side effects. Use isolated test data.

## Step F. Verify

Run actual commands according to package scripts. When command fails, fix and rerun. For system dependencies, use Docker/isolated local services. Track PASS/FAIL/BLOCKED.

## Step G. Review

Inspect `git diff --check`, `git diff --stat`, `git diff`, `git status`, secret exposure, unused code, doc drift, stale scripts. Do not overwrite unrelated user modifications.

## Step H. Report

Publish all tables defined below. Do not claim anything beyond performed checks.

**Long-running work:** Continuously update `docs/implementation/BOILERPLATE_PLAN.md` and concise status when available. Avoid infinite loops; if blocked, document blocker and continue independent phases. Do not stop after generating a plan alone.

---

# 19. FINAL DELIVERABLES CHECKLIST

## 19.1. Code & infrastructure

- [ ] Existing Nest app preserved/modernized without unwanted regression.
- [ ] Modular feature-first folder organization with real modules.
- [ ] Central typed env schema, validation, and source of truth.
- [ ] HTTP prefix, validation, exception and success contracts.
- [ ] Security headers, CORS allowlist, throttling, safe body sizes.
- [ ] Structured logger/requestId, health/live/ready, graceful shutdown.
- [ ] PostgreSQL + TypeORM integration.
- [ ] Migrations + working CLI scripts for ESM dev and compiled runtime.
- [ ] Users entity/service/controller/DTO/mapping and constraints.
- [ ] Register/login/access/refresh/logout and protected user profile.
- [ ] Role-based access demonstration, authorization tests.
- [ ] Redis managed provider and useful validated cache operation.
- [ ] Swagger/OpenAPI documented, production gating.
- [ ] Unit/integration/e2e and regression cases relevant to features.
- [ ] Git hooks, lint/format/typecheck scripts, CI workflow.
- [ ] Docker/Compose local, production image and runbook.

## 19.2. Governance & docs

- [ ] Root `AGENTS.md` for Codex.
- [ ] Root `CLAUDE.md` for Claude Code.
- [ ] Shared source-of-truth docs in `docs/engineering/`.
- [ ] Architecture and code standards accurately reflect implementation.
- [ ] `docs/implementation/BOILERPLATE_PLAN.md` milestone plan/status.
- [ ] `docs/implementation/TEST_MATRIX.md` with evidence.
- [ ] Root README quickstart, `.env.example`, `.gitignore`, `.dockerignore`.
- [ ] Ops docs: setup, Docker, deployment, security, troubleshooting.
- [ ] Swagger docs and examples using fake values only.
- [ ] Git Conventional Commits format enforced/documented.

## 19.3. Verification gates

- [ ] `pnpm install --frozen-lockfile` from clean state works (if permitted).
- [ ] `pnpm run lint` passes.
- [ ] `pnpm run format:check` passes.
- [ ] `pnpm run typecheck` passes.
- [ ] `pnpm run build` passes.
- [ ] `pnpm run test` passes.
- [ ] `pnpm run test:integration` passes with isolated DB if available.
- [ ] `pnpm run test:e2e` passes with isolated services if available.
- [ ] `pnpm run db:migrate:show` / `db:migrate` tested.
- [ ] Swagger spec validated, endpoints smoke-tested.
- [ ] Docker production build + run verified if Docker available.
- [ ] No accidental secret leakage / unrelated file change.
- [ ] `git diff --check` and final Git status reviewed.

**Any unchecked item must be labeled `BLOCKED`, `SKIPPED`, `NOT IMPLEMENTED` or `N/A`, with rationale—not silently declared done.**

---

# 20. REQUIRED FINAL REPORT — MUST BE DETAILED TABLES

At the end, answer in Vietnamese with the following sections and tables. This is a mandatory deliverable, not optional.

## 20.1. Executive summary

A short narrative of what exists before, what changed and what now works. Exact versions read from source, NOT guessed. Mention major architectural decisions and compatibility constraints.

## 20.2. Milestone outcomes

| Phase | Milestone | Status (PASS/PARTIAL/BLOCKED) | Evidence / Commands | Notes |
|---|---|---|---|---|

Every phase (0–13) has one row. Do not label PASS if criteria not met.

## 20.3. File-by-file change inventory

| Exact file path | Created/Updated/Deleted | Purpose | Key implementation / rules | How verified |
|---|---|---|---|---|

**Every file changed must be represented**; group only if enormous, but still include appendix with full file list. Distinguish source, tests, migrations, Docker, CI, governance, docs.

## 20.4. Tech stack and version report

| Component | Exact installed version | Why selected | Compatibility / note |
|---|---|---|---|

Use `pnpm list`, `package.json`, lockfile, actual commands. Do not invent or use stale values.

## 20.5. API inventory

| Method | Full path | Auth | Role | DTO / Description | Status/Response | Test coverage |
|---|---|---|---|---|---|---|

List every implemented endpoint; include Swagger and health; mark API version prefix correctly.

## 20.6. Environment variable matrix

| Variable | Required when | Default / Example safe placeholder | Validation | Consumers |
|---|---|---|---|---|

Do not print actual secret values.

## 20.7. Database inventory

| Entity / Table | Columns and constraints | Indexes/relations | Migration | Verification |
|---|---|---|---|---|

Plus a short migration CLI table: `generate`, `show`, `run`, `revert`, production compiled strategy and actual status.

## 20.8. AI rules inventory

| File | Agent | Mandatory rules | Source of truth references | Consistency verification |
|---|---|---|---|---|

Show how Codex and Claude Code are both configured and linked to docs, not separate divergent standards.

## 20.9. Test & verification evidence

| Category | Command | Result PASS/FAIL/SKIPPED/BLOCKED | Test count or notable cases | Notes |
|---|---|---|---|---|

Include negative tests, auth/security, DB migrations, Docker/CI where possible, command outputs summary or exact failure reason.

## 20.10. Git & compatibility

| Check | Result | Details |
|---|---|---|
| Pre-existing user changes preserved | ... | ... |
| Commit created | NO unless explicitly requested | ... |
| API backward compatibility | ... | ... |
| Config/secrets exposed | NO | ... |
| `git diff --check` | ... | ... |
| Unrelated files changed | ... | ... |

## 20.11. Residual risks / blockers / follow-ups

| Priority | Risk/Issue | Impact | Recommended action | Owner / prerequisite |
|---|---|---|---|---|

Must be candid about untested Docker paths, deployment keys, migration production verification, pending tooling.

## 20.12. Developer Quickstart

Provide **copyable, accurate commands** that were tested wherever possible:
1. Installation.
2. `.env` setup.
3. Start Postgres/Redis.
4. Migrate.
5. Start dev.
6. Run tests.
7. Swagger URL/health URL.
8. Example auth request flow with fake credentials only.
9. Production Docker build/run guidance.

End with a clear statement **what has actually been implemented, what remains and whether any commit or deployment was performed**.

---

# 21. IMPORTANT CODING DECISIONS / DEFINITION OF READY & DONE

## 21.1. Before editing any feature

Verify:
- Have you inspected relevant module, data flow and tests?
- Have you checked `git status`?
- Have you read engineering instructions and docs?
- Are public API contracts and constraints understood?
- Is the feature currently implemented elsewhere (avoid duplicates)?
- Is this within user scope and not requiring unsafe permission?

## 21.2. Before marking feature done

Verify:
- Build and typecheck still pass.
- New and existing tests pass, negative cases covered.
- Response shape/status codes correct.
- Security/regression/edge cases covered.
- No `TODO`, dummy logic, duplicate code or unused deps.
- Documented env/migration/API contract updated.
- No leaked secrets or new unsafe default.
- Diff reviewed, no unintended changes.

## 21.3. Definition of Done by module

| Dimension | Minimum acceptance |
|---|---|
| Architecture | Clearly owned module + no forbidden dependency cycles |
| Controller | Thin, correct routes/statuses, DTO-bound inputs |
| Service | Business invariants enforced, useful unit tests |
| Persistence | Unique/foreign keys/indexes as needed, migration tested |
| Response | Stable envelope, sensitive fields excluded |
| Errors | Expected errors mapped consistently, no leaks |
| Auth | Proper authentication and authorization checks |
| Documentation | Swagger, README/engineering docs relevant to change |
| Tests | Happy, invalid, boundary, permission/failure cases |
| DevOps | Works with existing startup/CI/Docker constraints |

---

# 22. FINAL COMMAND TO THE AGENT

**BEGIN EXECUTION NOW IN THE CURRENT REPOSITORY.**

1. Perform read-only audit of the current NestJS Hello World / partially configured project, preserve user changes.
2. Create an explicit milestone plan and immediately proceed with implementation.
3. Implement the complete reusable production-minded boilerplate, including centralized config, PostgreSQL/TypeORM migrations, HTTP standards, health, users, secure auth/RBAC, Redis, Swagger, tests, CI, Docker and documents.
4. Establish durable, consistent engineering rules for **Codex (`AGENTS.md`) and Claude Code (`CLAUDE.md`)** via a shared `docs/engineering/` source of truth.
5. Complete each milestone with tests, command-based verification and diff review, repair failures before declaring success.
6. Do not ask routine confirmation questions, do not stop at the planning/documentation phase, do not make external production changes or Git commits without explicit authorization.
7. After implementation, produce all detailed final report tables specified in section 20 with actual evidence.

**Correctness, security, compatibility, test evidence and maintainability take priority over superficial volume of code.**

---

# APPENDIX A — COMPLETE ENGINEERING RULES FROM THE AGREED MASTER STANDARD

The following content incorporates the previously agreed rigorous code organization, centralized configuration, SOLID/DRY, Git and testing rules. They apply to all future work and must be reflected accurately in `docs/engineering/` and both AI instruction entry-points. In case of language that conflicts with a more precise implementation step above, choose the safer, more explicit contract and record the decision.

## A.1. Engineering Standards (full rules)

## 5.1. Architecture và module boundaries

### A. Modular Monolith mặc định

-   Ưu tiên Modular Monolith cho boilerplate backend ban đầu.
-   Mỗi business domain là một module có trách nhiệm và ranh giới rõ
    ràng.
-   Không gom mọi nghiệp vụ vào `AppModule`, một `CommonModule` hoặc một
    service lớn.
-   Module chỉ expose providers/API cần thiết cho module khác.
-   Không truy cập trực tiếp file nội bộ của module khác nếu không phải
    public contract.
-   Tránh circular dependencies; không dùng `forwardRef()` như giải pháp
    mặc định để chữa kiến trúc.
-   Giao tiếp liên module qua exported provider, application contract
    hoặc domain event khi phù hợp.
-   Không tách Microservices quá sớm. Chỉ tách khi có lý do về
    deployment, scaling, ownership, reliability hoặc domain boundaries.

### B. Pragmatic Clean Architecture

Sử dụng Clean Architecture theo hướng thực dụng, không biến mọi CRUD
thành hệ thống nhiều tầng không cần thiết.

Trách nhiệm cơ bản:

  -----------------------------------------------------------------------
  Layer                   Trách nhiệm             Không được làm
  ----------------------- ----------------------- -----------------------
  Presentation            HTTP controller,        Chứa business rules
                          request/response DTO,   
                          guards, pipes           

  Application             Use cases,              Phụ thuộc
                          orchestration,          framework/database cụ
                          application services    thể nếu có thể tránh

  Domain                  Business rules, domain  Phụ thuộc NestJS, HTTP,
                          entities/value objects  ORM
                          khi cần                 

  Infrastructure          ORM, repositories       Định nghĩa business
                          implementation, Redis,  policy
                          mail, external APIs     
  -----------------------------------------------------------------------

-   Dependency direction phải hướng về business logic.
-   Không đưa `Request`, `Response`, Express object hoặc TypeORM Entity
    vào domain/application một cách tùy tiện.
-   Không tạo Domain Layer giả tạo cho CRUD đơn giản nếu không có domain
    rules thực sự.
-   Chỉ tách persistence model và domain model khi điều đó giải quyết
    được vấn đề thực tế.

### C. Module structure

-   Tổ chức feature-first/domain-first.
-   Mỗi module tự quản lý controller, service/use case, DTO,
    entity/repository và test liên quan.
-   Có thể dùng cấu trúc phẳng cho module nhỏ.
-   Chỉ tạo `domain/`, `application/`, `infrastructure/`,
    `presentation/` khi độ phức tạp xứng đáng.
-   Không tạo folder rỗng hoặc file placeholder không có mục đích.
-   Không ép mọi module phải có cấu trúc giống nhau nếu mức độ phức tạp
    khác nhau, nhưng phải giữ naming và boundary nhất quán.

Ví dụ tham khảo, không phải cấu trúc bắt buộc áp dụng máy móc:

``` text
src/
├── main.ts
├── app.module.ts
├── config/
├── common/
├── database/
├── infrastructure/
└── modules/
    ├── auth/
    ├── users/
    ├── roles/
    ├── permissions/
    └── health/
```

## 5.2. SOLID, DRY, KISS, YAGNI và Single Responsibility

-   Áp dụng SRP: một class/function/module có một trách nhiệm chính rõ
    ràng.
-   Áp dụng OCP, LSP, ISP, DIP khi chúng làm code dễ mở rộng và kiểm
    soát dependency hơn.
-   DRY: không lặp lại business logic, validation rules, mapping hoặc
    quy tắc dùng chung.
-   KISS: ưu tiên giải pháp đơn giản nhất đáp ứng đúng yêu cầu.
-   YAGNI: không xây dựng abstraction hoặc feature dự đoán cho tương lai
    khi chưa có nhu cầu.
-   Không tạo `BaseService`, `BaseRepository`, generic CRUD framework
    hoặc factory chỉ để giảm vài dòng code.
-   Không gộp hai nghiệp vụ khác nhau chỉ vì code hiện tại trông giống
    nhau.
-   Không tạo utility dùng chung nếu chỉ có một nơi sử dụng và chưa có
    dấu hiệu tái sử dụng.
-   Khi trích xuất shared code, phải xác định owner, contract, phạm vi
    trách nhiệm và test.

## 5.3. Single Source of Truth và Centralization

Mọi quy tắc hoặc dữ liệu cấu hình dùng chung phải có nguồn chuẩn duy
nhất.

Các nội dung cần tập trung: - Environment configuration. - API response
contract. - Error codes và business error definitions dùng chung. -
Pagination/sorting conventions. - Logger configuration. - Date/time
policy. - Shared decorators, guards, interceptors, pipes. - Shared
validation helpers. - Constants thực sự dùng chung. - External service
configuration. - Database connection và migration configuration.

Không tạo nhiều bản định nghĩa khác nhau của cùng một rule.

**Không biến `common/` thành nơi chứa mọi thứ.** - Thành phần generic,
cross-domain và thực sự dùng chung mới thuộc `common/` hoặc `shared/`. -
Thành phần chỉ thuộc Users phải nằm trong Users. - `UserStatus`,
`OrderStatus`, `PaymentStatus` mặc định thuộc domain tương ứng, không
đưa vào common chỉ vì nhiều file import. - Shared code phải ổn định, có
API rõ ràng và không phụ thuộc ngược vào feature cụ thể.

## 5.4. Centralized Environment Configuration

Đây là quy tắc bắt buộc và phải được nhấn mạnh trong cả `AGENTS.md` lẫn
`CLAUDE.md`.

-   Chỉ một lớp/configuration boundary chịu trách nhiệm đọc
    `process.env`.
-   Không đọc `process.env` rải rác trong controller, service,
    repository hoặc domain.
-   Tập trung định nghĩa config theo namespace/domain kỹ thuật: app,
    database, auth, redis, storage, mail...
-   Validate environment variables khi ứng dụng khởi động.
-   Fail fast nếu thiếu biến bắt buộc, sai kiểu hoặc sai format.
-   Có type-safe configuration access; ưu tiên API typed hoặc
    `getOrThrow` phù hợp với version NestJS đang dùng.
-   Không hardcode secret, token, password, API key hoặc private key.
-   Không commit `.env` thật.
-   Có `.env.example` với đầy đủ tên biến, mô tả ngắn và placeholder an
    toàn.
-   Không đưa secret thật vào `.env.example`, logs, test snapshots hoặc
    tài liệu.
-   Phân biệt biến bắt buộc và biến có default hợp lệ.
-   Không tạo default giả cho secret hoặc cấu hình bảo mật.
-   Không để business logic phụ thuộc vào tên biến môi trường.
-   Cấu hình theo environment không được làm thay đổi business rules.
-   Test phải có cách cấp config riêng, không phụ thuộc `.env` của
    developer.

Cấu trúc tham khảo:

``` text
config/
├── configuration.ts
├── app.config.ts
├── database.config.ts
├── auth.config.ts
├── redis.config.ts
├── storage.config.ts
└── env.validation.ts
```

Không bắt buộc dùng đúng tên file trên nếu repository đã có pattern tốt
hơn.

## 5.5. Reusability và Shared Components

-   Tái sử dụng code ở đúng abstraction level.
-   Shared component phải có contract rõ ràng và không chứa logic đặc
    thù của một feature.
-   Không copy-paste cùng một thuật toán sang nhiều module.
-   Không tái sử dụng bằng cách làm một function quá generic, nhiều
    boolean flags hoặc nhiều nhánh đặc biệt khó hiểu.
-   Nếu hai use cases khác nhau về business meaning, ưu tiên tách logic;
    chỉ chia sẻ phần thật sự chung.
-   Shared utilities phải có unit tests nếu có logic.
-   Không đưa dependency nặng vào common chỉ để một helper nhỏ có thể sử
    dụng.
-   Không để shared module phụ thuộc ngược vào feature module.

## 5.6. Dependency Injection và Dependency Management

-   Dùng NestJS Dependency Injection cho providers có dependencies.
-   Không tự `new` service/repository/adapter trong business code.
-   Khai báo provider, export/import module có chủ đích.
-   Tránh global modules tràn lan; chỉ global hóa những concern thật sự
    cross-cutting.
-   Không dùng service locator hoặc lấy provider động tùy tiện.
-   Dùng interface/token hoặc abstraction khi cần thay thế
    implementation, test boundary hoặc đảo chiều dependency.
-   Lưu ý TypeScript interface bị erase ở runtime; nếu inject
    abstraction qua interface phải dùng injection token phù hợp.
-   Tránh circular dependency; ưu tiên sửa module boundaries.

## 5.7. TypeScript và Code Quality

-   Bật và duy trì TypeScript strict mode theo khả năng tương thích của
    repository.
-   Không dùng `any` nếu không có lý do rõ ràng.
-   Không dùng `@ts-ignore` để che lỗi. Nếu bắt buộc, phải có comment
    giải thích và phạm vi nhỏ.
-   Hạn chế `as`, non-null assertion và unsafe type casting.
-   Dữ liệu từ request, database, queue hoặc external API phải được kiểm
    tra/parse trước khi tin cậy.
-   Dùng explicit return types cho public API quan trọng và abstraction
    boundaries.
-   Ưu tiên immutable data khi phù hợp.
-   Không tạo side effects ẩn trong helper.
-   Không để function/class/file phình to; tách theo trách nhiệm, không
    theo số dòng máy móc.
-   Xóa dead code, unused imports và biến không dùng.
-   Comment giải thích "why", trade-off và hành vi không hiển nhiên;
    không lặp lại code.
-   Không thay đổi ESM/CommonJS, tsconfig, compiler options hoặc
    decorator settings nếu chưa xác minh tác động.

## 5.8. Naming conventions

Phải theo convention hiện có nếu repository đã thống nhất. Nếu chưa, áp
dụng mặc định:

  -----------------------------------------------------------------------
  Thành phần                          Convention
  ----------------------------------- -----------------------------------
  Folder                              `kebab-case`

  File                                `kebab-case`

  Class                               `PascalCase`

  Interface/type                      `PascalCase`

  Function/method                     `camelCase`

  Variable                            `camelCase`

  Constant                            `UPPER_SNAKE_CASE` khi là constant
                                      toàn cục thực sự

  Enum                                `PascalCase`

  Database table/column               `snake_case` nếu phù hợp
                                      ORM/database convention

  Environment variable                `UPPER_SNAKE_CASE`

  Test file                           Theo convention test runner hiện
                                      tại
  -----------------------------------------------------------------------

-   Tên phải thể hiện business meaning.
-   Tránh viết tắt khó hiểu.
-   Không dùng một từ chung chung như `data`, `info`, `manager`,
    `helper` nếu có thể dùng tên cụ thể hơn.
-   Không đổi hàng loạt naming hiện tại nếu không thuộc phạm vi task.

## 5.9. DTO, Validation, Mapping và API Contract

-   Request DTO, query DTO, response DTO và persistence Entity là các
    khái niệm khác nhau.
-   Không dùng ORM Entity làm request DTO hoặc trả Entity trực tiếp nếu
    có thể lộ field nội bộ.
-   Tách Create/Update/Filter/Response DTO theo mục đích.
-   Dùng validation tại boundary; không xem validation ở controller là
    thay thế cho database constraints hoặc domain invariants.
-   Whitelist request fields; cấu hình reject/strip field lạ theo API
    policy đã chọn.
-   Không tin dữ liệu do client gửi để xác định owner, role, permission,
    price hoặc trạng thái nhạy cảm.
-   Mapping dữ liệu phải rõ ràng; không expose password hash, token
    hash, internal flags hoặc metadata riêng tư.
-   API naming, HTTP method, status code, pagination, sorting,
    filtering, date/time và versioning phải nhất quán.
-   Nếu API hiện có đã được client sử dụng, không tự ý phá response
    contract. Mọi breaking change cần được xác nhận và có
    migration/versioning plan.

## 5.10. Unified API Response và Error Handling

-   Có một API response contract thống nhất cho success và error.
-   Có pagination metadata contract thống nhất.
-   Error codes phải ổn định, có ý nghĩa và không phụ thuộc message hiển
    thị.
-   Global Exception Filter xử lý exception tại boundary.
-   Global Interceptor chỉ chuẩn hóa success response khi tương thích
    với streaming/file response và các endpoint đặc biệt.
-   Không wrap response nhiều lần.
-   Không để mỗi controller tự định nghĩa response shape riêng.
-   Không catch rồi bỏ qua exception.
-   Chỉ catch khi cần chuyển đổi lỗi, rollback, cleanup, retry có kiểm
    soát hoặc bổ sung context.
-   Không trả stack trace, SQL, internal path, secret hoặc chi tiết
    infrastructure cho client production.
-   Log exception phải giữ được nguyên nhân gốc và correlation/request
    ID.
-   Không biến mọi lỗi thành HTTP 500; phải giữ đúng semantics và status
    code.

## 5.11. Database và Data Access

-   Database connection/configuration được quản lý tập trung.
-   Không để controller truy cập database trực tiếp.
-   Data access được tách rõ khỏi business rules.
-   Entity và migration phải thuộc phạm vi quản lý rõ ràng.
-   Không bật `synchronize: true` trong production.
-   Schema changes phải đi qua migration có thể review và
    rollback/forward-fix theo policy.
-   Không tự chạy migration trên production khi chưa được yêu cầu.
-   Dùng transaction cho nghiệp vụ gồm nhiều thao tác ghi cần tính
    nguyên tử.
-   Đảm bảo unique constraints, foreign keys, indexes và data integrity
    tại database.
-   Cân nhắc concurrency, race conditions, idempotency và locking cho
    nghiệp vụ nhạy cảm.
-   Tránh N+1 query, query không giới hạn và select dữ liệu thừa.
-   Có pagination/limit cho collection lớn.
-   Không tạo repository abstraction chỉ để chuyển tiếp nguyên xi API
    của ORM.
-   Repository abstraction phải phản ánh nhu cầu domain/application hoặc
    giúp kiểm thử/thay đổi persistence thực sự.

## 5.12. Security by Default

-   Không lưu password dạng plaintext; dùng password hashing phù hợp như
    Argon2id nếu tương thích.
-   Phân biệt Authentication và Authorization.
-   Kiểm tra quyền ở server-side, không tin UI/client.
-   JWT/session/refresh token phải có lifecycle, expiration,
    rotation/revocation phù hợp với threat model.
-   Secret phải được quản lý qua environment/secret manager.
-   Cấu hình CORS theo allowlist cần thiết; không bật wildcard tùy tiện
    trong production.
-   Áp dụng Helmet/security headers, rate limiting và request size
    limits phù hợp.
-   Validate và normalize input theo ngữ cảnh; chống injection.
-   Upload phải giới hạn kích thước, loại file và xác minh nội dung phù
    hợp.
-   Không log password, access token, refresh token, API key, cookie,
    authorization header hoặc dữ liệu cá nhân nhạy cảm.
-   Không tự xây dựng thuật toán cryptography.
-   Không thêm auth/security package hoặc thay đổi auth flow ngoài scope
    khi chưa có yêu cầu.

## 5.13. Logging, Observability và Lifecycle

-   Logging phải tập trung và có cấu trúc.
-   Có log levels phù hợp: debug, info, warn, error.
-   Có request ID/correlation ID nếu kiến trúc hỗ trợ.
-   Log request duration và context cần thiết, tránh log toàn bộ payload
    nhạy cảm.
-   Không dùng `console.log` tùy tiện trong production code nếu đã có
    logger chuẩn.
-   Có health/readiness checks phù hợp với dependency thực tế.
-   Quản lý lifecycle của database, Redis, queue và external clients.
-   Hỗ trợ graceful shutdown nếu ứng dụng/deployment yêu cầu.
-   Không biến health endpoint thành nơi trả thông tin nội bộ nhạy cảm.

## 5.14. Performance và Resource Management

-   Tối ưu dựa trên bằng chứng, không tối ưu sớm bằng abstraction phức
    tạp.
-   Có timeout và error handling cho external API.
-   Có connection pooling phù hợp.
-   Có giới hạn payload, upload, pagination và concurrency khi cần.
-   Tránh blocking event loop.
-   Dùng cache khi có use case, invalidation strategy và consistency
    policy rõ ràng.
-   Không cache dữ liệu nhạy cảm hoặc dữ liệu có thể gây sai quyền truy
    cập.
-   Có idempotency cho các thao tác cần chống duplicate nếu phù hợp.
-   Kiểm tra query plan/index khi có vấn đề hiệu năng thực tế.

## 5.15. Documentation và Maintainability

-   README phải có hướng dẫn setup, run, test và build.
-   `.env.example` phải được cập nhật khi thêm/xóa environment variable.
-   Swagger/OpenAPI phải phản ánh API thực tế.
-   Migration/seed phải có hướng dẫn.
-   Kiến trúc và module boundary quan trọng phải được ghi lại.
-   Các quyết định có trade-off lớn nên được ghi thành ADR nếu dự án có
    nhu cầu.
-   Không để tài liệu hướng dẫn lệnh hoặc cấu hình lỗi thời.
-   Khi thay đổi behavior, API, environment hoặc setup, phải cập nhật
    tài liệu liên quan.

------------------------------------------------------------------------

## A.2. Git Engineering Standards (full rules)

## 6.1. Conventional Commits

Tất cả commit message phải theo format:

``` text
<type>(<scope>): <subject>
```

Format chính:

``` text
feat(users): add user registration endpoint
fix(auth): handle expired refresh token
refactor(database): centralize transaction handling
test(users): cover duplicate email validation
docs(architecture): document module boundaries
chore(deps): update nest dependencies
```

### Commit types được phép

  Type         Khi sử dụng
  ------------ --------------------------------------------------
  `feat`       Thêm feature hoặc capability mới
  `fix`        Sửa bug
  `refactor`   Refactor không thay đổi behavior dự kiến
  `perf`       Cải thiện performance
  `test`       Thêm/sửa test
  `docs`       Chỉ thay đổi tài liệu
  `style`      Formatting/style không đổi logic
  `chore`      Công việc bảo trì thông thường
  `build`      Build system hoặc dependency/build configuration
  `ci`         CI/CD pipeline
  `revert`     Revert commit

### Scope

-   Scope phải ngắn gọn, thể hiện module hoặc khu vực bị ảnh hưởng.
-   Ưu tiên `auth`, `users`, `database`, `config`, `api`, `testing`,
    `docker`, `ci`, `architecture`.
-   Dùng lowercase kebab-case nếu scope có nhiều từ.
-   Không dùng scope mơ hồ như `misc`, `stuff`, `update` nếu có thể xác
    định scope thực tế.
-   Với thay đổi thực sự cross-cutting có thể dùng `core`, `shared` hoặc
    `architecture`.

### Subject

-   Ngắn gọn, mô tả hành động/thay đổi cụ thể.
-   Dùng imperative mood, ví dụ `add`, `fix`, `remove`, `centralize`,
    `validate`.
-   Không viết hoa tùy tiện ở đầu subject.
-   Không kết thúc bằng dấu chấm.
-   Không viết subject chung chung như `update code`, `fix issue`,
    `changes`.

### Breaking changes

Nếu có breaking change: - Dùng `!` sau type/scope, ví dụ
`feat(api)!: change pagination response contract`. - Bổ sung footer
`BREAKING CHANGE:` giải thích ảnh hưởng và cách migration. - Không tự ý
tạo breaking change nếu chưa được người dùng chấp thuận.

## 6.2. Branch naming

Nếu được yêu cầu tạo branch, sử dụng:

``` text
feat/<scope>-<short-description>
fix/<scope>-<short-description>
refactor/<scope>-<short-description>
test/<scope>-<short-description>
docs/<scope>-<short-description>
chore/<scope>-<short-description>
```

Không tự tạo branch hoặc chuyển branch nếu người dùng không yêu cầu hoặc
quy trình repository không quy định.

## 6.3. Git safety rules

-   Trước khi làm task, luôn kiểm tra `git status`.
-   Phải phân biệt thay đổi do agent tạo với thay đổi có sẵn của người
    dùng.
-   Chỉ stage file thuộc task; tránh `git add .` hoặc `git add -A` khi
    working tree có thay đổi không liên quan.
-   Trước commit phải review `git diff --cached`.
-   Không tự commit, push, tag, release, merge, rebase hoặc force push
    nếu chưa được yêu cầu rõ ràng.
-   Không amend commit có sẵn nếu chưa được cho phép.
-   Không rewrite Git history.
-   Không xóa branch/tag hoặc file bằng lệnh phá hủy nếu chưa được xác
    nhận.
-   Không commit secret, `.env`, credential, generated files không cần
    thiết hoặc dữ liệu cá nhân.
-   Nếu được yêu cầu commit, phải chạy các kiểm tra phù hợp trước, stage
    đúng file và tạo commit message đúng Conventional Commits.
-   Sau commit, báo commit hash và message thực tế; không tuyên bố
    commit thành công nếu lệnh chưa xác nhận.

------------------------------------------------------------------------

## A.3. Testing Standards (full rules)

## 7.1. Nguyên tắc chung

-   Test là một phần của implementation, không phải bước tùy chọn làm
    sau cùng.
-   Khi thêm hoặc sửa business logic, phải bổ sung hoặc cập nhật unit
    tests tương ứng.
-   Khi thay đổi integration/database behavior, phải cân nhắc
    integration tests.
-   Khi thay đổi API flow, authentication, authorization hoặc contract,
    phải cập nhật e2e/regression tests phù hợp.
-   Không chỉ test happy path.
-   Không viết test chỉ để đạt coverage; test phải xác minh behavior có
    ý nghĩa.
-   Không sửa/xóa test chỉ để làm pipeline xanh nếu chưa hiểu nguyên
    nhân.
-   Không mock chính logic đang cần kiểm chứng.
-   Không tuyên bố test pass nếu chưa thực sự chạy.

## 7.2. Test case tối thiểu theo loại logic

Với mỗi use case/business logic quan trọng, cân nhắc các trường hợp:

1.  Happy path: dữ liệu hợp lệ, hành vi mong đợi.
2.  Invalid input: thiếu field, sai kiểu, sai format, vượt giới hạn.
3.  Boundary: min/max, empty/null, duplicate, zero, negative nếu liên
    quan.
4.  Not found: resource không tồn tại.
5.  Conflict: duplicate/unique constraint hoặc trạng thái không hợp lệ.
6.  Unauthorized: chưa đăng nhập hoặc token không hợp lệ.
7.  Forbidden: đã đăng nhập nhưng không đủ quyền.
8.  Dependency failure: database/cache/external API lỗi hoặc timeout.
9.  Concurrency/idempotency: nếu use case có nguy cơ chạy đồng thời hoặc
    duplicate.
10. Regression: tái hiện bug đã sửa để ngăn lỗi quay lại.

Không áp dụng máy móc mọi case cho mọi function. Chọn case theo behavior
và rủi ro thực tế; giải thích khi bỏ qua case quan trọng.

## 7.3. Unit tests

-   Kiểm tra business behavior ở cấp function/service/use case.
-   Mock boundary bên ngoài như repository, clock, mail provider hoặc
    external API khi cần.
-   Không mock nội bộ quá mức khiến test chỉ xác minh implementation
    details.
-   Test cả success và failure branches.
-   Test error type/error code và side effects quan trọng.
-   Dùng test data rõ ràng, deterministic.
-   Tránh phụ thuộc thời gian thực, random hoặc network thật nếu không
    cần.
-   Không chia sẻ mutable state giữa test cases.

## 7.4. Integration và E2E tests

-   Integration test xác minh các thành phần thật sự tương tác đúng:
    ORM, repository, database, cache hoặc adapter.
-   E2E test kiểm tra luồng từ HTTP boundary đến response và side
    effects cần thiết.
-   Test database phải được cô lập, reset/cleanup an toàn.
-   Không chạy test phá hủy trên database production hoặc database
    developer chứa dữ liệu quan trọng.
-   Kiểm tra status code, response schema, validation, authentication,
    authorization và error mapping.
-   Với migration, kiểm tra khả năng tạo schema từ trạng thái sạch và
    compatibility cần thiết nếu phạm vi task yêu cầu.

## 7.5. Verification commands

Trước tiên phải đọc `package.json` và tài liệu để xác định scripts thực
tế. Không tự giả định mọi project đều có cùng script.

Chạy các kiểm tra phù hợp, ví dụ:

``` bash
pnpm run lint
pnpm run format:check
pnpm run typecheck
pnpm run build
pnpm run test
pnpm run test:e2e
```

Chỉ chạy script thực sự tồn tại. Nếu script không tồn tại, không được
báo là đã chạy.

Nếu không thể chạy một test: - Nêu rõ lệnh nào không chạy được. - Nêu
nguyên nhân cụ thể: thiếu service, thiếu env, dependency chưa cài, quyền
truy cập hoặc lỗi môi trường. - Không thay thế bằng suy đoán. - Có thể
chạy kiểm tra thay thế ít rủi ro hơn và ghi rõ giới hạn.

## 7.6. Review sau test

Sau khi test: - Đọc lại diff. - Kiểm tra test có thực sự cover behavior
mới không. - Kiểm tra không có test bị skip/only ngoài ý muốn. - Kiểm
tra log/debug code không cần thiết. - Kiểm tra type safety và error
handling. - Kiểm tra migration/config/docs đồng bộ. - Kiểm tra không có
secret hoặc file generated ngoài ý muốn.

------------------------------------------------------------------------

---

# APPENDIX B — ENFORCEMENT HINTS FOR FUTURE CODEX / CLAUDE SESSIONS

The agent must ensure the generated root instruction files contain the following compact, memorable **mandatory contract** (paraphrase as needed; do not rely exclusively on this appendix):

> **Before coding:** read repo instructions and docs, inspect `git status`, map source flow/modules, locate analogous implementation, define acceptance tests. **During coding:** honor domain boundaries, typed centralized config, DTO validation, unified errors/response, secure defaults, minimal dependencies, backward compatibility; do not duplicate logic or over-engineer. **After coding:** write meaningful unit/integration/e2e/regression tests, run applicable lint/typecheck/build/tests and read diff, report exact evidence and remaining risks. **Git:** Conventional Commits `type(scope): subject`; no commit/push without request. **Do not:** touch production, reset user changes, leak secrets, fake a test result, silently alter API/env/backend contract.

The permanent instruction files should point to:

```text
docs/engineering/README.md
docs/engineering/ENGINEERING_STANDARDS.md
docs/engineering/ARCHITECTURE.md
docs/engineering/DEVELOPMENT_WORKFLOW.md
docs/engineering/GIT_CONVENTION.md
docs/engineering/TESTING_STANDARDS.md
docs/engineering/SECURITY_STANDARDS.md
```

The only acceptable outcome is a coherent working backend boilerplate **and** a reusable engineering rules framework. Merely generating documentation or directories is not sufficient.
