# Docker và Compose

`compose.yaml` là local config duy nhất. PostgreSQL18 named volume mount `/var/lib/postgresql` (layout image18). Service Redis được comment out ở Phase 1 (ADR-006); chỉ bật lại khi giai đoạn sau cần cache/queue phân tán. Ports bind 127.0.0.1. Redis password optional chỉ cho local cô lập; deployment cần auth/TLS/network policy.

```sh
docker compose up -d postgres
docker compose ps
docker compose logs --tail 100 postgres
docker compose stop
```

Không `docker compose down -v` trên dữ liệu hiện hữu. Đổi DB_USERNAME/PASSWORD sau init không đổi roles trong volume; operator sửa có kiểm soát hoặc tạo volume mới khi được phép.

Dockerfile multi-stage: build và production deps riêng; final chỉ Node, production modules, package và compiled source; user node, exec CMD, SIGTERM và liveness Node fetch. `.dockerignore` loại env/Git/tests/credentials. Operator pin image digest và cập nhật patch trước release.

Nếu registry HTTPS đi qua enterprise proxy, build có thể báo `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. Giữ TLS certificate validation; cung cấp **trusted public CA chain PEM** của tổ chức bằng BuildKit secret:

```sh
docker build --secret id=registry_ca,src=<trusted-ca-chain.pem> -t admin-be:local .
```

Secret chỉ mount trong ba dependency-install steps; NODE_EXTRA_CA_CERTS/SSL_CERT_FILE chỉ export cho step đó, không persist certificate/env trong final image. Không đưa private key, không dùng strict-ssl=false hoặc NODE_TLS_REJECT_UNAUTHORIZED=0. Install pnpm global có timeout/retry hữu hạn. CA bundle local đặt trong `.tmp` đã bị loại khỏi build context; source PEM ở host không tự trở thành image layer.

```sh
docker build -t admin-be:local .
docker compose --profile app run --rm app node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
docker compose --profile app up -d app
docker compose --profile app logs --tail 100 app
```

Khi app đã ready: `node scripts/smoke.mjs http://127.0.0.1:3000`. Smoke ghi account thử vào DB nên chỉ dùng local/disposable hoặc môi trường operator cho phép rõ ràng. Bộ verification đã chạy production-mode image trên port13000, kiểm tra uid non-root, không chứa .env/tests/TypeScript/build CA, Swagger404, DB/Redis outage và SIGTERM; evidence trong FINAL_REPORT.

Migration là explicit one-shot, không tự chạy lúc boot. App profile overrides DB_HOST=postgres, internal ports. `depends_on: service_healthy` chờ ready khi tạo service, không thay runtime readiness/retry. `NODE_ENV=production` của image yêu cầu credentials thật hợp lệ; local .env chỉ dùng môi trường cô lập.

Standalone production image cần env/service addresses truy cập được từ container; localhost không trỏ host Linux. Runtime không có pnpm/dev tools, migration dùng compiled CLI ở trên. Healthcheck dùng APP_PORT/APP_API_PREFIX; liveness không chứng minh DB ready. Load balancer dùng readiness.

Nguồn: [multi-stage](https://docs.docker.com/build/building/multi-stage/), [Compose readiness](https://docs.docker.com/compose/how-tos/startup-order/), [pnpm Docker](https://pnpm.io/docker). Build/run chỉ verified khi report có evidence.

Khi nâng cấp Compose hiện hữu, giữ `COMPOSE_PROJECT_NAME` theo project Docker cũ trong `.env` để dùng lại volume PostgreSQL. Cài đặt mới dùng tên project `admin-be`.
