# Health endpoints và cron

| Endpoint                   | Hành vi                                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`              | Public, không có API prefix; kiểm tra PostgreSQL với timeout 1500ms. HTTP 200 khi healthy, HTTP 503 khi lỗi/timeout; không lộ connection details. |
| `GET /api/v1/health/live`  | Process liveness, không truy vấn database.                                                                                                        |
| `GET /api/v1/health/ready` | Dùng cùng HealthService; giữ response và đường dẫn hiện có. Prefix theo APP_API_PREFIX.                                                           |

`/health` trả success envelope với `data: { status: "ok", checks: { database: "up" } }`. Lỗi dùng global error envelope. Phase 1 không có Redis nên health chỉ kiểm tra PostgreSQL.

HealthJob chạy lúc phút 00 mỗi giờ, UTC (`0 0 * * * *`), tên `hourly-health-check`. Job gọi trực tiếp HealthService, không gọi HTTP vào chính app. Log structured `scheduled_health_check`, status, checks và durationMs; không ghi SQL/credentials. Không chạy chồng một job trong cùng process. Scheduler dừng cùng Nest shutdown.

Cron chạy khi process còn hoạt động, theo từng replica; không lưu lịch bù khi app dừng. Đây là kiểm tra nội bộ; monitoring bên ngoài vẫn cần thiết để phát hiện process đã chết. Lịch dùng Nest ScheduleModule ([tài liệu chính thức](https://docs.nestjs.com/techniques/task-scheduling)).

Kiểm chứng: unit tests kiểm tra healthy/unhealthy/timeout, đăng ký cron đúng một giờ UTC và shutdown; HTTP E2E kiểm tra /health 200/503 cùng các endpoints cũ.
