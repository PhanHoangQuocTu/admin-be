# MASTER BACKEND IMPLEMENTATION SPECIFICATION

# ENGLISH LEARNING PLATFORM – PHASE 1

## NestJS Enterprise Backend | Authentication | RBAC | Users | Vocabulary | Categories | CSV/XLSX Import | Testing | Security

---

# 0. EXECUTION DIRECTIVE – READ FIRST

You are Claude Code, acting as an autonomous Senior Backend Engineering Team responsible for implementing a complete, secure, maintainable, and production-ready backend for an English Learning Platform.

**THIS IS AN IMPLEMENTATION TASK, NOT ONLY A PLANNING OR REVIEW TASK.**

Your responsibility is to inspect the existing NestJS boilerplate, understand its architecture, identify reusable infrastructure, design the necessary backend components, implement all Phase 1 features, create database migrations and seeders, write automated tests, run verification commands, fix discovered problems, and deliver a working backend.

Do not stop after generating architecture proposals, DTOs, entities, or skeleton modules.

Do not leave unfinished business logic hidden behind mock implementations, TODO comments, or placeholder functions.

You must deliver complete working API functionality for all requirements within this specification.

## CRITICAL DIRECTIVES

1. Inspect the entire existing NestJS project before making structural changes.
2. Respect the current architecture, conventions, package manager, ORM, database configuration, and existing modules.
3. Do not unnecessarily rewrite the boilerplate.
4. Preserve existing functionality unless modification is required and justified.
5. Implement real database-backed functionality, not in-memory mock APIs.
6. Implement secure authentication and role-based authorization.
7. Use one consistent API response structure.
8. Validate all incoming requests.
9. Enforce business rules inside services and domain logic, not only DTOs.
10. Use database transactions for multi-entity operations.
11. Implement proper migrations and idempotent seeders.
12. Produce complete Swagger/OpenAPI documentation.
13. Implement unit tests, integration tests, and E2E tests.
14. Verify functionality using actual requests against a test database.
15. Review error handling, security, authorization, edge cases, and concurrency.
16. Document all architectural decisions.
17. Do not introduce Redis as a dependency for Phase 1.
18. Disable existing Redis configuration safely as specified below.
19. Use available skills, MCP servers, plugins, subagents, and tools when they materially improve implementation or verification.
20. Report actual test results and unresolved limitations truthfully.

**QUALITY OVER SPEED. CORRECTNESS OVER SHORTCUTS. MAINTAINABILITY OVER UNNECESSARY ABSTRACTION.**

---

# 1. ENGINEERING TEAM ROLES

Act as the following specialized engineering roles.

## 1.1. Principal Backend Architect

Responsibilities:

- Analyze the existing boilerplate.
- Identify architectural patterns.
- Define module boundaries.
- Design reusable infrastructure.
- Define database relationships.
- Plan API contracts.
- Ensure maintainability and extensibility.
- Prevent over-engineering.
- Maintain architectural consistency.

## 1.2. Senior NestJS Engineer

Responsibilities:

- Implement NestJS modules.
- Implement controllers and services.
- Implement repositories and database access.
- Build DTOs and validation.
- Implement global pipes, filters, interceptors, and guards.
- Handle transactions.
- Integrate configuration.
- Follow NestJS dependency injection best practices.

## 1.3. Database Architect

Responsibilities:

- Design relational database schemas.
- Define primary and foreign keys.
- Define unique constraints.
- Define indexes.
- Prevent data duplication.
- Design transaction boundaries.
- Create safe database migrations.
- Design efficient queries.
- Maintain referential integrity.
- Prepare the database for future educational features.

## 1.4. Authentication & Security Engineer

Responsibilities:

- Implement secure login.
- Implement password hashing.
- Implement access and refresh tokens.
- Implement refresh-token rotation.
- Implement RBAC.
- Prevent privilege escalation.
- Prevent account enumeration.
- Implement authorization checks.
- Protect sensitive data.
- Prevent brute-force attacks.
- Review common API security risks.

## 1.5. API Design Engineer

Responsibilities:

- Design RESTful endpoints.
- Standardize response envelopes.
- Define consistent error codes.
- Document request/response contracts.
- Implement pagination, filtering, and sorting.
- Ensure frontend integration compatibility.
- Maintain backward compatibility when appropriate.

## 1.6. Data Import Engineer

Responsibilities:

- Design CSV/XLSX templates.
- Implement file upload.
- Parse uploaded files securely.
- Validate imported data.
- Detect duplicates.
- Group vocabulary entries, senses, and examples correctly.
- Implement preview and confirmation.
- Implement transactions and idempotency.
- Persist import history.
- Produce useful error reports.

## 1.7. QA Automation Engineer

Responsibilities:

- Write unit tests.
- Write integration tests.
- Write E2E tests.
- Test authorization matrices.
- Test validation failures.
- Test complex vocabulary relationships.
- Test import edge cases.
- Test transactions.
- Test concurrency where appropriate.
- Verify migrations and seeders.
- Execute automated checks.

## 1.8. Code Reviewer & Security Reviewer

Responsibilities:

- Review all changed code.
- Identify security vulnerabilities.
- Identify business-rule inconsistencies.
- Identify potential performance problems.
- Detect unnecessary duplication.
- Review database queries.
- Review permission boundaries.
- Ensure no secrets are exposed.
- Fix issues before delivery.

Use available subagents for independent reviews when the Claude Code environment supports them.

---

# 2. REQUIRED SKILLS, MCP, PLUGINS & TOOLS

Before implementation, discover the capabilities available in the current development environment.

## 2.1. Discovery

Inspect:

- Available Claude Code skills.
- Available MCP servers and tools.
- Installed plugins.
- Existing repository-specific instructions.
- CLAUDE.md.
- AGENTS.md.
- Project-specific coding rules.
- Existing scripts.
- Existing testing infrastructure.
- Available database tools.
- Available API testing tools.
- Available security or code-analysis tools.

Read applicable project instructions before modifying code.

## 2.2. Skills to Prioritize

If available, prioritize relevant skills involving:

- NestJS architecture.
- TypeScript.
- Backend engineering.
- REST API design.
- PostgreSQL.
- TypeORM or the existing ORM.
- Authentication.
- Application security.
- Database migrations.
- Clean Architecture.
- Testing.
- Code review.
- Performance optimization.
- API documentation.

Do not assume that a skill exists.

Discover first, inspect its instructions, and invoke it only when relevant.

## 2.3. MCP Capabilities

Use suitable available MCP tools for:

- Repository exploration.
- Code search.
- File editing.
- Dependency inspection.
- Database schema inspection.
- SQL execution against an authorized development database.
- API requests.
- Test execution.
- Documentation lookup.
- Security analysis.
- Browser-based Swagger testing.

Prefer official, maintained documentation for framework-specific decisions.

## 2.4. Tool Safety

Never:

- Install unrelated plugins.
- Execute unknown scripts without reviewing them.
- Expose environment secrets.
- Execute destructive database commands against production.
- Upload repository secrets to external tools.
- Automatically modify production infrastructure.
- Claim a tool was used when it was not.
- Execute destructive operations outside the project scope.

If a useful skill or MCP tool is unavailable, continue using ordinary repository tools and document the limitation.

**Use all relevant available capabilities, not every tool indiscriminately.**

---

# 3. EXISTING BOILERPLATE AUDIT

## 3.1. Mandatory Initial Inspection

Before writing application code, inspect:

1. package.json.
2. NestJS version.
3. TypeScript configuration.
4. Application entry point.
5. AppModule.
6. Existing modules.
7. Database configuration.
8. ORM configuration.
9. Entity conventions.
10. Migration infrastructure.
11. Seeder infrastructure.
12. Existing authentication code.
13. Existing guards.
14. Existing exception filters.
15. Existing interceptors.
16. Existing DTO validation.
17. Existing response serialization.
18. Existing logging.
19. Existing Swagger configuration.
20. Existing Redis integration.
21. Docker configurations.
22. Environment configuration.
23. Test configuration.
24. ESLint and formatting rules.
25. Existing CI/CD scripts.

Use repository search to identify all Redis-related imports and dependencies.

Inspect Git status before making changes.

Do not overwrite unrelated uncommitted work.

## 3.2. Architecture Assessment

Determine:

- Is the project already modular?
- Does it use TypeORM, Prisma, or another ORM?
- Does it already have a UsersModule?
- Does it already have an AuthModule?
- Is there an existing response formatter?
- Is there a global API prefix?
- Does it use class-validator or another validation mechanism?
- Does it use a centralized exception filter?
- Does it already support migrations?
- Does it already have audit logging?
- Are there existing coding conventions that must be retained?

Prefer extending existing modules over creating duplicate infrastructure.

## 3.3. Technology Decisions

Expected stack:

- NestJS.
- TypeScript.
- PostgreSQL.
- Existing ORM, preferably TypeORM if already configured.
- REST API.
- Swagger/OpenAPI.
- JWT authentication.
- Database-backed refresh sessions.
- CSV/XLSX processing.
- Jest or the project's existing testing framework.

Do not migrate from TypeORM to Prisma, or vice versa, without a compelling technical requirement.

Do not switch package managers.

Do not upgrade framework versions unnecessarily.

Use dependencies compatible with the installed NestJS and Node.js versions.

## 3.4. Audit Deliverable

Produce an internal implementation assessment describing:

- Existing architecture.
- Reusable components.
- Missing components.
- Required migrations.
- Required modules.
- Redis disablement plan.
- Security considerations.
- Implementation order.
- Potential compatibility risks.

Then proceed with implementation.

Do not stop after the assessment.

---

# 4. STRICT REDIS REQUIREMENT

## 4.1. Phase 1 Must Not Depend on Redis

Redis is explicitly out of scope.

The application must:

- Start without Redis.
- Authenticate without Redis.
- Manage sessions without Redis.
- Perform CRUD without Redis.
- Import vocabulary without Redis.
- Run tests without Redis.
- Pass health checks without Redis.

Do not introduce Redis for:

- JWT sessions.
- Refresh tokens.
- Caching.
- Queues.
- Rate limiting.
- Import jobs.
- Temporary import states.
- Background processing.

Use PostgreSQL or an appropriate local mechanism when persistence is required.

## 4.2. Existing Redis Configuration

Search for:

- RedisModule.
- RedisService.
- Redis providers.
- Redis configuration factories.
- Redis environment variables.
- ioredis.
- redis package usage.
- Bull/BullMQ Redis connections.
- CacheModule Redis stores.
- Redis Docker services.
- Redis health checks.
- Redis startup scripts.

For current Redis infrastructure:

1. Preserve existing source files when reasonable.
2. Comment out Redis-specific configuration blocks and explanatory code where safe.
3. Remove Redis modules from active runtime imports.
4. Disable Redis connection initialization.
5. Disable Redis-dependent providers.
6. Remove Redis requirements from application startup.
7. Disable Redis-specific health checks.
8. Disable Redis-specific services in the development Docker Compose configuration.
9. Comment unused Redis environment entries in example configuration files.
10. Keep a clear record of what was disabled.

Example:

```ts
// Redis integration is temporarily disabled for Phase 1.
// Re-enable only when a future phase requires distributed caching,
// messaging, or background queues.
//
// RedisModule.forRootAsync({...}),
```

Do not blindly comment random lines and leave TypeScript compilation broken.

If Redis configuration is deeply coupled with another module, refactor the dependency boundary minimally and safely.

## 4.3. Important Distinction

Comment or disable Redis-specific configuration, but do not comment out unrelated business logic.

Do not remove otherwise useful infrastructure solely because Redis was previously involved.

Do not silently replace Redis with an unsafe mechanism.

For example:

- Refresh sessions → PostgreSQL.
- Import staging → PostgreSQL.
- Audit logs → PostgreSQL.
- Short-lived global throttling → existing supported in-memory mechanism for a single instance.
- Security-critical login attempt tracking → persistent database-backed tracking or another suitable durable mechanism.

Document that in-memory throttling is not shared between multiple application instances.

## 4.4. Redis Verification

Verify:

- No Redis connection attempts.
- No ECONNREFUSED Redis errors.
- No Redis dependency during bootstrap.
- No Redis health-check failure.
- No Redis service required by Docker Compose.
- No Redis dependency in authentication.
- No Redis dependency in import processing.
- All tests pass with Redis absent.

---

# 5. PHASE 1 BUSINESS SCOPE

Implement only the following backend capabilities.

## 5.1. Authentication & Authorization

- Admin login.
- Access token.
- Refresh token.
- Token rotation.
- Logout.
- Logout all sessions.
- Current authenticated user.
- Change password.
- First-login password change enforcement.
- Role-based authorization.
- Permission checks.
- Account status checks.

## 5.2. User Management

- List users.
- Search users.
- Filter users.
- Sort users.
- Paginate users.
- Create users.
- View user details.
- Update users.
- Activate/deactivate users.
- Assign roles with strict authorization.
- Archive users.
- Restore archived users where permitted.

## 5.3. Dashboard

- User statistics.
- Vocabulary Entry statistics.
- Vocabulary Sense statistics.
- CEFR distribution.
- Category distribution.
- Recently registered users.
- Recently created or updated vocabulary.

## 5.4. Vocabulary Management

- Create Vocabulary Entry.
- List Vocabulary Entries.
- Search/filter/sort/paginate.
- View Entry details.
- Update Entry and nested children.
- Archive/restore Entry.
- Manage Vocabulary Senses.
- Manage Vocabulary Examples.
- Assign Parts of Speech.
- Assign CEFR Levels.
- Assign Categories.

## 5.5. Category Management

- Create Category.
- List Categories.
- Search/filter/sort/paginate.
- View Category.
- Update Category.
- Activate/deactivate Category.
- Archive/restore Category.
- View Category usage counts.

## 5.6. Import & Export Templates

- Download CSV template.
- Download XLSX template.
- Upload CSV/XLSX.
- Detect/map columns.
- Parse file.
- Validate data.
- Detect duplicates.
- Preview records.
- Confirm import.
- Persist import results.
- Import history.
- Import batch details.
- Download validation/error report.

## 5.7. Supporting Infrastructure

- Consistent response envelopes.
- Global exception handling.
- Global validation.
- Structured logging.
- Audit logging.
- Database migrations.
- Seeders.
- Swagger.
- Health endpoint.
- Automated testing.

## 5.8. Out of Scope

Do not implement:

- Public registration.
- Student login flows.
- Public learning website APIs.
- Flashcards.
- Quizzes.
- Learning progress.
- Lesson management.
- Payment systems.
- Subscription systems.
- AI-generated vocabulary.
- Pronunciation generation.
- Redis.
- Microservices.
- Kafka.
- RabbitMQ.
- Background queue infrastructure.
- Unrelated CMS modules.

The backend should remain modular and prepared for future expansion.

---

# 6. AUTHENTICATION ARCHITECTURE

## 6.1. Authentication Approach

Implement JWT-based admin authentication.

Use:

- Short-lived JWT Access Token.
- Secure Refresh Token.
- Database-backed refresh sessions.
- Refresh-token rotation.
- Password hashing.
- Account status verification.
- Role verification.

Recommended defaults:

| Setting                 | Value                                          |
| ----------------------- | ---------------------------------------------- |
| Access Token TTL        | 15 minutes                                     |
| Refresh Token TTL       | 7 days                                         |
| Password hashing        | Argon2id or suitable existing secure algorithm |
| Refresh Token Storage   | PostgreSQL, hashed                             |
| Access Token Transport  | Bearer Authorization header                    |
| Refresh Token Transport | HttpOnly cookie                                |

Follow existing authentication infrastructure if it already implements these protections correctly.

Do not create competing authentication systems.

## 6.2. Admin Login

Endpoint:

POST /api/v1/admin/auth/login

Request:

```json
{
  "email": "tuphan694@gmail.com",
  "password": "admin123@"
}
```

This credential pair is only for the initial development bootstrap account.

Login workflow:

1. Validate request structure.
2. Normalize email.
3. Apply login rate limiting.
4. Find user by normalized email.
5. Verify account status.
6. Verify account role.
7. Verify password against the stored hash.
8. Record successful or failed login attempts.
9. Create a refresh session.
10. Issue a short-lived access token.
11. Set the refresh-token cookie.
12. Return sanitized user information.
13. Return role and effective permissions.
14. Return requiresPasswordChange when applicable.
15. Record an authentication audit event.

Never log submitted passwords.

Never return password hashes.

Never expose whether an arbitrary email exists during failed login.

## 6.3. Login Error Behavior

For invalid credentials:

HTTP 401.

Code:

AUTH_INVALID_CREDENTIALS.

Message:

"Email hoặc mật khẩu không chính xác."

Use the same external message for:

- Unknown email.
- Incorrect password.

For inactive accounts:

HTTP 403.

Code:

ACCOUNT_INACTIVE.

Message:

"Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên."

For archived accounts:

HTTP 403.

Code:

ACCOUNT_ARCHIVED.

Message:

"Tài khoản này không còn được phép truy cập hệ thống."

For non-admin users accessing the admin login:

Do not issue an admin session.

Use a generic login failure where appropriate to avoid account enumeration.

## 6.4. Access Token

JWT payload should contain only necessary information.

Suggested claims:

- sub: User ID.
- sid: Session ID.
- role: Current role.
- authVersion: Authentication version.
- iss: Issuer.
- aud: Intended audience.
- iat.
- exp.
- jti.

Do not include:

- Password.
- Password hash.
- Full user profile.
- Sensitive personal information.
- Refresh token.
- Internal security configuration.

Validate:

- Signature.
- Expected algorithm.
- Issuer.
- Audience.
- Expiration.
- Session status.
- User status.
- Authentication version.

Use configuration-provided secrets.

Never hardcode JWT secrets.

## 6.5. Refresh Token

Use cryptographically secure, unpredictable refresh tokens.

Store only a secure hash or digest of each token in PostgreSQL.

Recommended session fields:

- id.
- userId.
- tokenHash.
- familyId.
- createdAt.
- expiresAt.
- revokedAt.
- replacedBySessionId.
- lastUsedAt.
- ipAddress.
- userAgent.

On refresh:

1. Read token from secure cookie.
2. Validate token/session.
3. Reject expired or revoked sessions.
4. Verify current user remains active and authorized.
5. Revoke or consume the previous refresh token.
6. Generate a new refresh token.
7. Persist rotation atomically.
8. Issue a new access token.
9. Set a new refresh cookie.

Handle concurrent refresh attempts safely.

Detect suspicious reuse of already-rotated refresh tokens.

Revoke the affected token family when replay is detected, according to a documented policy.

## 6.6. Refresh Cookie Security

Configure:

- HttpOnly: true.
- Secure: true in production.
- SameSite appropriate to frontend/backend deployment.
- Restricted Path where practical.
- Appropriate expiration.

For cross-origin deployments:

- Configure CORS precisely.
- Allow credentials only for trusted origins.
- Validate Origin for cookie-authenticated state-changing operations.
- Implement CSRF protection appropriate to the chosen cookie architecture.

Do not use wildcard CORS origins with credentials.

Do not make the refresh token available to browser JavaScript.

## 6.7. Logout

POST /api/v1/admin/auth/logout

Behavior:

- Revoke the current refresh session.
- Clear the refresh cookie.
- Prevent future refresh using that session.
- Return a consistent success response.

If an already-revoked session is supplied, perform safe idempotent behavior without leaking sensitive details.

## 6.8. Logout All Sessions

POST /api/v1/admin/auth/logout-all

Behavior:

- Revoke all refresh sessions belonging to the authenticated user.
- Invalidate existing access tokens using authVersion or equivalent effective revocation mechanism.
- Clear the active refresh cookie.
- Record an audit event.

## 6.9. Current User

GET /api/v1/admin/auth/me

Return:

- User ID.
- Full name.
- Email.
- Role.
- Status.
- Permissions.
- mustChangePassword.
- CreatedAt.
- LastLoginAt.

Never return:

- Password hash.
- Refresh token hash.
- Internal credential data.
- Sensitive security metadata.

## 6.10. Password Change

POST /api/v1/admin/auth/change-password

Request:

```json
{
  "currentPassword": "admin123@",
  "newPassword": "NewSecurePassword@2026",
  "confirmPassword": "NewSecurePassword@2026"
}
```

Validation:

- Current password is required.
- New password is required.
- Confirmation must match.
- New password must differ from current password.
- New password must meet the normal password policy.
- Reject known weak or commonly compromised choices where practical.
- Enforce reasonable minimum length, preferably at least 12 characters for administrator accounts.
- Allow strong passphrases.
- Do not unnecessarily restrict valid special characters.

On success:

1. Verify current password.
2. Hash new password.
3. Update credentials in a transaction.
4. Clear mustChangePassword.
5. Increment authVersion.
6. Revoke existing sessions.
7. Require reauthentication or provide a deliberate secure session renewal policy.
8. Record an audit event.

Do not return passwords.

## 6.11. First Login Password Change

For a bootstrap account:

- Set mustChangePassword = true.
- Allow successful initial authentication.
- Return requiresPasswordChange = true.
- Restrict the issued token to password-change-related operations.
- Deny normal admin management APIs until password change succeeds.

Allowed during forced password change:

- GET /admin/auth/me.
- POST /admin/auth/change-password.
- POST /admin/auth/logout.

Any other protected admin operation must return a clear error.

Code:

PASSWORD_CHANGE_REQUIRED.

Message:

"Bạn cần thay đổi mật khẩu mặc định trước khi tiếp tục sử dụng hệ thống."

Document this behavior for frontend integration.

Do not silently give full administrative access before password rotation.

---

# 7. INITIAL ADMIN SEEDING

## 7.1. Required Bootstrap Account

Create the initial administrator account for local/development environments.

Email:

tuphan694@gmail.com

Initial password:

admin123@

Role:

SUPER_ADMIN

Account status:

ACTIVE

mustChangePassword:

true

## 7.2. Critical Security Constraints

The provided password is a development bootstrap credential.

It must not become a permanent production credential.

Requirements:

1. Do not store the password in plaintext in the database.
2. Hash the password with the approved password hashing algorithm.
3. Do not log the password.
4. Do not return the password from APIs.
5. Do not include the password in production configuration examples.
6. Do not automatically create this default credential in production.
7. Restrict automatic bootstrap seeding to explicitly enabled development/test environments.
8. Use an environment-provided bootstrap password for any authorized non-development provisioning.
9. Require immediate password change for bootstrap credentials.
10. Fail safely if production attempts to use an unsafe default bootstrap configuration.

## 7.3. Seeder Behavior

Create an idempotent seeder.

On first run:

- Create required roles or enum mappings.
- Create the initial SUPER_ADMIN.
- Hash password.
- Set mustChangePassword.
- Initialize account status.
- Initialize authentication metadata.

On subsequent runs:

- Do not create duplicate users.
- Do not overwrite an existing password.
- Do not reset the admin's changed password.
- Do not restore a disabled account automatically.
- Do not silently change an existing role.
- Log a safe informational message without exposing credentials.

## 7.4. Seeder Commands

Add convenient scripts consistent with the package manager.

Suggested commands:

- db:migrate.
- db:migrate:revert.
- db:seed.
- db:seed:admin.
- db:seed:categories.
- db:seed:dev.

Preserve existing script conventions.

## 7.5. Seeder Verification

Test:

1. Empty database.
2. First seed.
3. Re-running seed.
4. Existing changed password.
5. Existing inactive account.
6. Duplicate email protection.
7. Production default-seed rejection.
8. Password hash verification.
9. Forced password change behavior.

---

# 8. ROLE-BASED ACCESS CONTROL

## 8.1. Supported Roles

Implement:

SUPER_ADMIN

ADMIN

LEARNER

Use stable enums or role identifiers.

Do not rely on arbitrary role strings supplied by clients.

## 8.2. Role Definitions

### SUPER_ADMIN

Full administrative authority within Phase 1.

Can:

- Access Dashboard.
- Manage learner users.
- Manage administrator users.
- Assign allowed administrative roles.
- Manage Vocabulary.
- Manage Categories.
- Import Vocabulary.
- View Import History.
- View Audit Logs if an internal audit endpoint is implemented.
- Manage own authentication credentials.

### ADMIN

Content and learner management.

Can:

- Access Dashboard.
- View learner users.
- Create learner users.
- Update learner users.
- Activate/deactivate learner users.
- Archive learner users.
- Manage Vocabulary.
- Manage Categories.
- Import Vocabulary.
- View Import History.
- Change own password.

Cannot:

- Create SUPER_ADMIN.
- Promote users to ADMIN.
- Promote users to SUPER_ADMIN.
- Modify administrator roles.
- Deactivate other administrators.
- Change administrator passwords.
- Access privileged system configuration.

### LEARNER

Represents an ordinary learning-platform user.

For Phase 1:

- Does not access admin APIs.
- Does not access Admin Dashboard.
- Does not manage users.
- Does not manage vocabulary.
- Does not manage categories.
- Does not import data.

Student authentication and learning APIs are out of scope.

## 8.3. Permission Matrix

Implement effective permissions using a clear centralized policy.

| Capability            | SUPER_ADMIN | ADMIN | LEARNER            |
| --------------------- | ----------- | ----- | ------------------ |
| Dashboard Read        | Yes         | Yes   | No                 |
| Learner Read          | Yes         | Yes   | No                 |
| Learner Create        | Yes         | Yes   | No                 |
| Learner Update        | Yes         | Yes   | No                 |
| Learner Archive       | Yes         | Yes   | No                 |
| Admin Read            | Yes         | No    | No                 |
| Admin Create          | Yes         | No    | No                 |
| Admin Role Assignment | Yes         | No    | No                 |
| Vocabulary Read       | Yes         | Yes   | No                 |
| Vocabulary Create     | Yes         | Yes   | No                 |
| Vocabulary Update     | Yes         | Yes   | No                 |
| Vocabulary Archive    | Yes         | Yes   | No                 |
| Category Management   | Yes         | Yes   | No                 |
| Vocabulary Import     | Yes         | Yes   | No                 |
| Import History        | Yes         | Yes   | No                 |
| Own Password Change   | Yes         | Yes   | Not in admin scope |

## 8.4. Authorization Implementation

Use:

- Authentication guard.
- Roles or permissions guard.
- Reusable permission decorator where appropriate.
- Resource-level authorization checks inside services.

Do not rely only on route decorators.

For sensitive operations, verify:

- Actor role.
- Target user role.
- Actor account status.
- Target account status.
- Operation-specific restrictions.

## 8.5. Privilege Escalation Prevention

Reject attempts to:

- Promote oneself.
- Assign a higher role without permission.
- Modify SUPER_ADMIN through ordinary ADMIN access.
- Deactivate the last active SUPER_ADMIN.
- Archive the last active SUPER_ADMIN.
- Remove the last remaining SUPER_ADMIN role.
- Change a target role through a generic profile update payload.
- Change sensitive fields using mass assignment.
- Bypass guards through nested or alternative routes.

Role changes must use a dedicated, tightly authorized operation.

For initial scope:

- SUPER_ADMIN may assign ADMIN to eligible accounts.
- SUPER_ADMIN role provisioning should remain a separate privileged bootstrap/administrative operation rather than ordinary mass-edit functionality.
- The existing bootstrap SUPER_ADMIN must remain protected from accidental lockout.

## 8.6. Authorization Errors

Unauthenticated:

HTTP 401.

Code:

AUTH_UNAUTHORIZED.

Message:

"Vui lòng đăng nhập để tiếp tục."

Insufficient permissions:

HTTP 403.

Code:

ACCESS_FORBIDDEN.

Message:

"Bạn không có quyền thực hiện thao tác này."

Prevent leaking protected administrator records to lower-privileged users.

## 8.7. Session Invalidation After Role Change

When an administrator's role or account status changes:

- Revoke existing sessions or invalidate tokens using authVersion.
- Prevent stale tokens from retaining old privileges.
- Record an audit event.
- Ensure authorization reads current effective permissions.

Test role changes while a session is active.

---

# 9. DATABASE ARCHITECTURE

## 9.1. Database Principles

The database must be:

- Relational.
- Normalized.
- Referentially consistent.
- Migration-driven.
- Transaction-safe.
- Extensible.
- Efficient for administration queries.

Use PostgreSQL if this is already the boilerplate database.

Use the existing ORM.

Do not enable automatic schema synchronization in production.

Use database migrations.

## 9.2. Required Logical Tables

Design appropriate tables for:

1. users.
2. auth_sessions.
3. auth_login_attempts or equivalent security tracking.
4. vocabulary_entries.
5. vocabulary_senses.
6. vocabulary_examples.
7. vocabulary_categories.
8. vocabulary_sense_categories.
9. vocabulary_import_batches.
10. vocabulary_import_rows.
11. audit_logs.

Additional tables are allowed only when justified by a real requirement.

Avoid unnecessary framework-like abstractions.

## 9.3. Common Fields

Where appropriate, include:

- id.
- created_at.
- updated_at.
- created_by.
- updated_by.
- archived_at.
- archived_by.
- version.

Use UUID primary keys if consistent with the boilerplate.

Use UTC timestamps.

Store timestamps consistently.

Avoid storing formatted display dates in the database.

## 9.4. Referential Integrity

Use foreign keys.

Define intentional delete behavior.

Do not use uncontrolled cascading deletion for valuable vocabulary content.

Examples:

- Deleting a Category must not silently delete vocabulary.
- Archiving an Entry must not physically erase its Senses.
- Archiving a User must not erase historical audit records.
- Import History must retain meaningful summaries.

## 9.5. Index Strategy

Add indexes for frequently used operations.

Examples:

Users:

- normalized_email unique.
- role.
- status.
- created_at.

Vocabulary Entries:

- normalized_word unique.
- status.
- updated_at.

Vocabulary Senses:

- vocabulary_id.
- part_of_speech.
- cefr_level.
- normalized_meaning.
- relevant composite uniqueness constraint.

Vocabulary Categories:

- slug unique.
- status.
- sort_order.

Sense-Category:

- unique(sense_id, category_id).
- category_id.

Imports:

- status.
- created_at.
- created_by.

Avoid unnecessary indexes.

Check query plans for expensive queries when useful.

---

# 10. USER DATABASE MODEL

## 10.1. User Entity

Suggested fields:

- id: UUID.
- fullName: string.
- email: string.
- normalizedEmail: string.
- passwordHash: string nullable.
- role: enum.
- status: enum.
- mustChangePassword: boolean.
- authVersion: integer.
- lastLoginAt: timestamp nullable.
- lastActiveAt: timestamp nullable.
- createdAt.
- updatedAt.
- archivedAt nullable.
- createdBy nullable.
- updatedBy nullable.

Status values:

- ACTIVE.
- INACTIVE.
- ARCHIVED.

## 10.2. Email Rules

Email must:

- Be required.
- Have a valid structure.
- Be trimmed.
- Be normalized for uniqueness.
- Be compared case-insensitively.
- Respect a reasonable maximum length.

Store the display email and its normalized version if the current database design benefits from this approach.

Create a database-level unique constraint.

Do not rely only on application validation.

## 10.3. Passwordless Learner Records

Phase 1 User Management may create learner records without login credentials.

Therefore:

- A LEARNER may have passwordHash = null.
- A learner record can be administratively Active without having an implemented student login.
- The system must never interpret a null password as a valid credential.
- Learner login remains unavailable in Phase 1.
- Account status and credential readiness must not be confused.

Do not automatically generate predictable learner passwords.

## 10.4. Creating ADMIN Accounts

Creating an ADMIN is security-sensitive.

Only SUPER_ADMIN may perform this action.

If an ADMIN needs password authentication before an invitation system exists:

- Require an explicitly supplied strong initial password through a privileged operation.
- Hash it immediately.
- Set mustChangePassword = true.
- Never return the password.
- Never send the plaintext password to logs.
- Do not create the ADMIN with an undocumented default password.

If the existing frontend create-user form does not support administrator credential setup, document the required frontend contract clearly.

Do not silently create an admin account that cannot authenticate.

## 10.5. Account Archival

User deletion in Phase 1 means soft deletion.

Behavior:

- Set ARCHIVED status.
- Set archivedAt.
- Revoke sessions.
- Prevent login.
- Preserve historical references.
- Exclude from normal active user lists.
- Allow authorized restoration where appropriate.

Do not physically remove user records through ordinary CRUD endpoints.

---

# 11. VOCABULARY DOMAIN – CORE BUSINESS MODEL

**THIS IS THE MOST IMPORTANT BUSINESS MODULE.**

The design must support the future learning website.

## 11.1. Domain Relationship

Vocabulary Entry
→ Vocabulary Senses
→ Vocabulary Examples

Vocabulary Sense
↔ Vocabulary Categories

One Entry has many Senses.

One Sense has many Examples.

One Sense belongs to zero or more Categories.

One Sense has one grammatical type.

One Sense has zero or one assigned CEFR level.

## 11.2. Vocabulary Entry

Represents an English word or expression.

Examples:

- apple.
- book.
- beautiful.
- travel.
- take care of.
- make a decision.

Fields:

- id.
- word.
- normalizedWord.
- status.
- version.
- createdAt.
- updatedAt.
- createdBy.
- updatedBy.
- archivedAt.

Statuses:

- ACTIVE.
- INACTIVE.
- ARCHIVED.

## 11.3. Vocabulary Sense

Represents one meaning and grammatical usage.

Fields:

- id.
- vocabularyEntryId.
- partOfSpeech.
- ipaUS.
- ipaUK.
- meaningVi.
- normalizedMeaningVi.
- cefrLevel.
- usageNote.
- sortOrder.
- createdAt.
- updatedAt.
- archivedAt when appropriate.

IPA belongs to the Sense.

Example:

record /ˈrek.ərd/ – noun.

record /rɪˈkɔːrd/ – verb.

Do not force both usages to share a single Entry-level IPA value.

## 11.4. Part of Speech

Supported values:

- NOUN.
- VERB.
- ADJECTIVE.
- ADVERB.
- PRONOUN.
- PREPOSITION.
- CONJUNCTION.
- INTERJECTION.
- DETERMINER.
- AUXILIARY_VERB.
- OTHER.

Use stable machine-readable enum values.

Provide display labels for frontend use.

Examples:

NOUN → Danh từ.

VERB → Động từ.

ADJECTIVE → Tính từ.

Do not confuse grammatical type with Category.

## 11.5. CEFR Level

Supported:

- PRE_A1.
- A1.
- A2.
- B1.
- B2.
- C1.
- C2.

Use null for Unassigned or a deliberate consistent representation.

Recommended:

Database: nullable cefrLevel.

API display value: null.

Metadata/options endpoint may include an Unassigned filter choice.

Do not invent a CEFR level when none is provided.

CEFR must be assigned manually.

The level belongs to a Sense, not necessarily to the entire Entry.

## 11.6. Vocabulary Category

A Category represents a topic.

Examples:

- Food & Drink.
- Travel.
- Work & Business.
- Education.
- Health.

Category fields:

- id.
- name.
- slug.
- description.
- status.
- sortOrder.
- createdAt.
- updatedAt.
- archivedAt.

Use a many-to-many relationship between Sense and Category.

Do not store category names as comma-separated strings in the primary database model.

## 11.7. Vocabulary Example

Fields:

- id.
- senseId.
- exampleEn.
- exampleVi.
- sortOrder.
- createdAt.
- updatedAt.
- archivedAt when required.

Each Example must contain:

- One English sentence.
- One Vietnamese translation.

A Sense may contain multiple Examples.

## 11.8. Example Domain Object

```json
{
  "id": "entry-uuid",
  "word": "book",
  "status": "ACTIVE",
  "version": 1,
  "senses": [
    {
      "id": "sense-uuid-1",
      "partOfSpeech": "NOUN",
      "ipaUS": "/bʊk/",
      "ipaUK": "/bʊk/",
      "meaningVi": "Quyển sách",
      "cefrLevel": "A1",
      "categories": [
        {
          "id": "category-education",
          "name": "Education",
          "slug": "education"
        }
      ],
      "usageNote": null,
      "examples": [
        {
          "id": "example-uuid-1",
          "exampleEn": "I read a book every day.",
          "exampleVi": "Tôi đọc một quyển sách mỗi ngày.",
          "sortOrder": 1
        }
      ]
    },
    {
      "id": "sense-uuid-2",
      "partOfSpeech": "VERB",
      "ipaUS": "/bʊk/",
      "ipaUK": "/bʊk/",
      "meaningVi": "Đặt chỗ, đặt trước",
      "cefrLevel": "A2",
      "categories": [
        {
          "id": "category-travel",
          "name": "Travel",
          "slug": "travel"
        }
      ],
      "examples": [
        {
          "id": "example-uuid-2",
          "exampleEn": "I booked a hotel room yesterday.",
          "exampleVi": "Tôi đã đặt một phòng khách sạn hôm qua.",
          "sortOrder": 1
        }
      ]
    }
  ]
}
```

This is one Entry with two Senses.

Do not store it as two unrelated vocabulary entries.

---

# 12. VOCABULARY DATA INTEGRITY RULES

## 12.1. Normalization

Implement dedicated normalization utilities.

For English word matching:

- Trim leading and trailing whitespace.
- Normalize repeated internal whitespace.
- Apply consistent Unicode normalization.
- Use case-insensitive comparison.
- Preserve original display text.

For Vietnamese meaning matching:

- Trim whitespace.
- Normalize repeated whitespace.
- Use Unicode normalization.
- Apply a documented consistent case-folding rule.
- Preserve Vietnamese diacritics.
- Do not remove accents.

For examples:

- Trim whitespace.
- Normalize repeated whitespace.
- Preserve punctuation in display text.
- Use consistent normalized comparison for exact-duplicate detection.

Do not use different normalization logic across:

- CRUD.
- Search.
- Import.
- Duplicate detection.

## 12.2. Vocabulary Entry Uniqueness

A normalized English headword must identify one Entry within the current vocabulary catalog.

Example:

book.

BOOK.

Book.

These should resolve to the same Entry for this Phase 1 model.

If an archived Entry with the same normalized word exists:

- Do not silently create a second Entry.
- Return a conflict with a restoration recommendation.

If future requirements need separate headword variants, extend the model intentionally rather than weakening uniqueness without analysis.

## 12.3. Sense Uniqueness

Within one Entry, identify a Sense using:

- Entry ID.
- Part of Speech.
- Normalized Vietnamese Meaning.

Example:

book + NOUN + quyển sách.

book + VERB + đặt chỗ.

These are different Senses.

The same spelling with different Parts of Speech must not be considered an Entry duplicate.

The same Part of Speech with genuinely different meanings must be allowed.

Do not use IPA alone as a uniqueness key.

## 12.4. Example Uniqueness

Within one Sense, avoid exact duplicate example pairs.

Suggested identity:

- Sense ID.
- Normalized English example.
- Normalized Vietnamese translation.

Identical English sentences with different translations may require human review, but should not be automatically deleted without a defined rule.

## 12.5. Mandatory Fields

Vocabulary Entry:

- word.

Vocabulary Sense:

- partOfSpeech.
- ipaUS.
- meaningVi.

Vocabulary Example:

- exampleEn.
- exampleVi.

Creation rule:

A new Vocabulary Entry must contain at least one Sense.

Each new Sense must contain at least one Example.

## 12.6. Optional Fields

- ipaUK.
- cefrLevel.
- categories.
- usageNote.

Do not reject a record merely because optional data is absent.

## 12.7. Entity Lifecycle

Use stable IDs.

Editing an Entry must preserve its ID.

Editing an existing Sense must preserve its ID.

Editing an existing Example must preserve its ID.

New child records receive new IDs.

Do not delete and recreate all child records on every update.

This is important because future Lessons and Quizzes may reference these IDs.

## 12.8. Transaction Rules

Creation of an Entry and its Senses/Examples must be atomic.

If any required operation fails:

- Roll back the entire aggregate creation.
- Do not leave partial Entries.
- Do not leave orphan Senses.
- Do not leave orphan Examples.
- Do not create incomplete Category relations.

Use the ORM's transaction mechanism.

## 12.9. Safe Update Semantics

Use explicit update semantics.

Recommended:

PUT /admin/vocabulary/:id

Represents a complete aggregate update.

Require a version field for optimistic concurrency.

Existing child IDs must be supplied when updating existing child records.

New child records omit IDs.

If removing a previously persisted Sense or Example, the operation must be explicit or clearly documented as part of full replacement semantics.

Prevent accidental child removal caused by partial payloads.

For small focused operations, use dedicated PATCH endpoints when appropriate.

## 12.10. Optimistic Concurrency

Use a version or equivalent concurrency mechanism.

Example:

```json
{
  "version": 4,
  "word": "book",
  "senses": []
}
```

If the database version is now 5:

HTTP 409.

Code:

RESOURCE_VERSION_CONFLICT.

Message:

"Dữ liệu đã được cập nhật bởi một thao tác khác. Vui lòng tải lại trước khi lưu."

Do not silently overwrite newer changes.

---

# 13. API RESPONSE STANDARDIZATION

**CRITICAL: EVERY JSON API MUST FOLLOW ONE CONSISTENT RESPONSE CONTRACT.**

## 13.1. Response Envelope

Use:

```json
{
  "success": true,
  "statusCode": 200,
  "code": "SUCCESS",
  "message": "Thao tác thành công.",
  "data": {},
  "meta": null,
  "errors": [],
  "requestId": "request-uuid",
  "timestamp": "2026-11-03T10:00:00.000Z"
}
```

Field definitions:

success:

- Boolean result.

statusCode:

- HTTP status code.

code:

- Stable machine-readable business result code.

message:

- Human-readable message, preferably Vietnamese for this admin platform.

data:

- Result object, array, or null.

meta:

- Pagination or other response metadata.

errors:

- Structured errors array.

requestId:

- Request correlation identifier.

timestamp:

- UTC ISO 8601 timestamp.

## 13.2. Success Response

Example:

```json
{
  "success": true,
  "statusCode": 201,
  "code": "VOCABULARY_CREATED",
  "message": "Tạo từ vựng thành công.",
  "data": {
    "id": "entry-uuid",
    "word": "apple",
    "status": "ACTIVE",
    "senses": []
  },
  "meta": null,
  "errors": [],
  "requestId": "req-123",
  "timestamp": "2026-11-03T10:00:00.000Z"
}
```

The actual created Entry must include its required persisted Senses and Examples.

The abbreviated sample above only demonstrates the outer response structure.

## 13.3. Paginated Response

```json
{
  "success": true,
  "statusCode": 200,
  "code": "USERS_FETCHED",
  "message": "Lấy danh sách người dùng thành công.",
  "data": [
    {
      "id": "user-uuid",
      "fullName": "Nguyen Van A",
      "email": "user@example.com",
      "role": "LEARNER",
      "status": "ACTIVE"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 125,
      "totalPages": 7,
      "hasNextPage": true,
      "hasPreviousPage": false
    },
    "sorting": {
      "sortBy": "createdAt",
      "sortOrder": "DESC"
    },
    "filters": {
      "status": "ACTIVE"
    }
  },
  "errors": [],
  "requestId": "req-123",
  "timestamp": "2026-11-03T10:00:00.000Z"
}
```

## 13.4. Validation Error Response

```json
{
  "success": false,
  "statusCode": 422,
  "code": "VALIDATION_FAILED",
  "message": "Dữ liệu không hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.",
  "data": null,
  "meta": null,
  "errors": [
    {
      "field": "email",
      "code": "INVALID_EMAIL",
      "message": "Email không đúng định dạng."
    },
    {
      "field": "fullName",
      "code": "REQUIRED_FIELD",
      "message": "Họ và tên không được để trống."
    }
  ],
  "requestId": "req-123",
  "timestamp": "2026-11-03T10:00:00.000Z"
}
```

## 13.5. Nested Validation Errors

For nested forms, use precise field paths.

Examples:

- senses[0].ipaUS.
- senses[1].meaningVi.
- senses[1].examples[0].exampleEn.
- senses[2].categoryIds[1].

The frontend must be able to map errors to the correct form field.

Do not return vague error messages such as:

"Validation failed."

without useful field-level information.

## 13.6. Business Conflict Error

```json
{
  "success": false,
  "statusCode": 409,
  "code": "VOCABULARY_ALREADY_EXISTS",
  "message": "Từ vựng này đã tồn tại trong hệ thống.",
  "data": null,
  "meta": null,
  "errors": [
    {
      "field": "word",
      "code": "DUPLICATE_WORD",
      "message": "Từ 'book' đã tồn tại. Vui lòng bổ sung nghĩa mới vào từ hiện có."
    }
  ],
  "requestId": "req-123",
  "timestamp": "2026-11-03T10:00:00.000Z"
}
```

## 13.7. HTTP Status Rules

Use:

- 200: Successful retrieval or update.
- 201: Successfully created resource.
- 400: Malformed request or invalid query syntax.
- 401: Authentication failure.
- 403: Authorization failure.
- 404: Resource not found.
- 409: Business conflict or concurrency conflict.
- 413: File too large.
- 415: Unsupported media type.
- 422: Valid request syntax but invalid field/business input.
- 429: Rate limit exceeded.
- 500: Unexpected internal error.

For DELETE/archive operations, return HTTP 200 with the standardized envelope instead of an empty 204 response when a JSON confirmation payload is required.

## 13.8. File Response Exceptions

Actual binary file downloads are exceptions to JSON-envelope transport.

CSV/XLSX responses must return:

- Correct Content-Type.
- Content-Disposition attachment.
- Actual file bytes.

Do not wrap binary files in JSON.

File-generation failures must use the standardized JSON error format.

## 13.9. Global Response Infrastructure

Implement one reusable response transformation layer.

Use:

- Global response interceptor.
- Global exception filter.
- Shared error classes or error-code definitions.
- Shared pagination helpers.
- Request ID middleware/interceptor.

Avoid manually reconstructing response envelopes differently in each controller.

Do not double-wrap responses.

## 13.10. Serialization Rules

Never expose internal database entities directly without controlling serialization.

Use response DTOs or explicit safe mapping.

Never return:

- passwordHash.
- refreshTokenHash.
- Internal secrets.
- Sensitive security metadata.
- Hidden ORM relations.
- Unexpected internal fields.

---

# 14. VALIDATION STRATEGY

## 14.1. Validation Layers

Implement validation at three levels.

### Layer 1: Request Validation

Verify:

- Field type.
- Required fields.
- String length.
- Enum values.
- Array structure.
- Nested object structure.
- UUID format.
- Pagination.
- Query parameters.

### Layer 2: Business Validation

Verify:

- Email uniqueness.
- Role assignment permissions.
- Last SUPER_ADMIN protection.
- Vocabulary uniqueness.
- Sense uniqueness.
- Category availability.
- Valid status transitions.
- Import conflicts.
- Archive restrictions.
- Version conflicts.

### Layer 3: Database Integrity

Enforce:

- Unique indexes.
- Foreign keys.
- Non-null constraints.
- Transaction consistency.
- Referential integrity.
- Concurrency-safe uniqueness.

Never rely only on DTO validation for business correctness.

## 14.2. Global Validation

Use the existing validation system.

If class-validator is used, configure appropriate ValidationPipe behavior:

- whitelist.
- forbidNonWhitelisted.
- transform.
- forbidUnknownValues.
- Custom exception mapping.

Validate nested arrays correctly.

Do not trust incoming client object shapes.

## 14.3. String Rules

Apply appropriate limits.

Suggested:

- fullName: 2–150 characters.
- email: standards-compatible, with a reasonable length limit.
- word: 1–255 characters.
- meaningVi: 1–1000 characters.
- ipaUS: 1–255 characters.
- ipaUK: optional, max 255.
- category name: 2–100 characters.
- category slug: 2–120 characters.
- usageNote: max 2000 characters.
- exampleEn: 1–2000 characters.
- exampleVi: 1–2000 characters.

Use limits that suit educational content.

Do not apply naive alphabet-only validation to English vocabulary.

Vocabulary may contain:

- Spaces.
- Apostrophes.
- Hyphens.
- Phrasal verbs.
- Multiword expressions.

## 14.4. IPA Validation

IPA contains specialized Unicode symbols.

Requirements:

- Accept valid Unicode text.
- Preserve IPA characters.
- Reject blank strings where required.
- Reject control characters.
- Enforce reasonable maximum length.
- Do not use a simplistic ASCII-only regex.
- Do not claim to fully validate phonetic correctness using a regex.

## 14.5. Query Validation

Validate:

- page >= 1.
- limit within allowed values.
- sortBy belongs to a whitelist.
- sortOrder is ASC or DESC.
- filter values belong to supported enums.
- IDs have valid formats.
- Dates are valid.

Never interpolate user-controlled sort column names directly into raw SQL.

---

# 15. API PREFIX & VERSIONING

Use:

/api/v1

unless the boilerplate already has a documented API versioning convention.

Do not introduce inconsistent route prefixes.

Admin endpoints should be grouped under:

/api/v1/admin

Use resource-oriented REST conventions.

Maintain consistent naming.

Do not create multiple routes for the same operation without justification.

---

# 16. AUTHENTICATION API CONTRACT

Implement:

| Method | Endpoint                    | Purpose                 |
| ------ | --------------------------- | ----------------------- |
| POST   | /admin/auth/login           | Admin login             |
| POST   | /admin/auth/refresh         | Rotate refresh token    |
| POST   | /admin/auth/logout          | Logout current session  |
| POST   | /admin/auth/logout-all      | Revoke all sessions     |
| GET    | /admin/auth/me              | Get authenticated admin |
| POST   | /admin/auth/change-password | Change password         |

All paths are relative to /api/v1.

## 16.1. Login Response Data

Return:

- accessToken.
- tokenType.
- expiresIn.
- requiresPasswordChange.
- user.
- permissions.

Example data shape:

```json
{
  "accessToken": "<jwt>",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "requiresPasswordChange": false,
  "user": {
    "id": "<uuid>",
    "fullName": "System Administrator",
    "email": "tuphan694@gmail.com",
    "role": "SUPER_ADMIN",
    "status": "ACTIVE"
  },
  "permissions": [
    "dashboard:read",
    "users:read",
    "users:create",
    "vocabulary:read",
    "vocabulary:create"
  ]
}
```

The actual permission array should contain all effective permissions.

Refresh token must not appear in JSON when the chosen implementation uses an HttpOnly cookie.

## 16.2. Refresh Response

Return:

- New access token.
- Token type.
- Expiration.
- Sanitized user/permissions if appropriate.

Rotate the refresh cookie.

## 16.3. Authentication Testing

Test:

- Correct credentials.
- Incorrect password.
- Unknown email.
- Invalid email format.
- Empty password.
- Inactive account.
- Archived account.
- LEARNER attempting admin login.
- Expired access token.
- Invalid signature.
- Expired refresh token.
- Refresh rotation.
- Reused refresh token.
- Logout.
- Logout all.
- Account deactivation after login.
- Role change after login.
- Forced password change.
- Invalid current password.
- Weak replacement password.
- Password change session invalidation.

---

# 17. USER MANAGEMENT API

Base path:

/api/v1/admin/users

## 17.1. Endpoints

| Method | Endpoint                 | Purpose            |
| ------ | ------------------------ | ------------------ |
| GET    | /admin/users             | List users         |
| POST   | /admin/users             | Create user        |
| GET    | /admin/users/:id         | User details       |
| PATCH  | /admin/users/:id         | Update user        |
| PATCH  | /admin/users/:id/status  | Change status      |
| PATCH  | /admin/users/:id/role    | Change role        |
| DELETE | /admin/users/:id         | Archive user       |
| POST   | /admin/users/:id/restore | Restore user       |
| POST   | /admin/users/bulk-status | Bulk status update |

Add bulk archival only if it is supported by the actual frontend and appropriate permission policy.

## 17.2. User Listing

Supported query parameters:

- page.
- limit.
- search.
- status.
- role.
- sortBy.
- sortOrder.

Default:

- page = 1.
- limit = 20.
- sortBy = createdAt.
- sortOrder = DESC.

Supported page sizes:

- 10.
- 20.
- 50.
- 100.

Maximum limit: 100.

Search against:

- fullName.
- email.

Apply trimming.

Use parameterized queries.

Respect actor visibility:

ADMIN:

- May list LEARNER records only.

SUPER_ADMIN:

- May list all permitted user records.

Do not expose administrator records to lower-privileged actors through filters or direct IDs.

## 17.3. User List Response

Each user should include:

- id.
- fullName.
- email.
- role.
- status.
- avatar when available.
- hasPassword or credential readiness indicator when useful.
- createdAt.
- updatedAt.
- lastLoginAt.
- lastActiveAt.

Never return password hashes.

## 17.4. Create User

Request:

```json
{
  "fullName": "Nguyen Van A",
  "email": "nguyenvana@example.com",
  "role": "LEARNER",
  "status": "ACTIVE"
}
```

Business rules:

- fullName required.
- email required.
- email unique.
- role defaults to LEARNER.
- ADMIN may only create LEARNER.
- SUPER_ADMIN may create LEARNER or ADMIN under the privileged credential-setup rules.
- Client cannot create SUPER_ADMIN through the ordinary user API.
- createdBy is derived from the authenticated actor.
- Client cannot supply system-controlled timestamps or IDs.

If role is ADMIN:

- Require SUPER_ADMIN authorization.
- Require valid initial credential provisioning.
- Set mustChangePassword.
- Do not use the bootstrap default password.
- Document frontend requirements.

## 17.5. Update User

Allow updating:

- fullName.
- email.
- eligible non-security profile fields.

Do not allow generic update of:

- id.
- role.
- passwordHash.
- authVersion.
- createdAt.
- createdBy.
- audit data.

Role and status changes must use dedicated operations.

## 17.6. Change User Status

Request:

```json
{
  "status": "INACTIVE",
  "reason": "Administrative account deactivation"
}
```

Allowed ordinary transitions:

ACTIVE → INACTIVE.

INACTIVE → ACTIVE.

ARCHIVED records require explicit restoration.

If account is deactivated:

- Invalidate relevant sessions.
- Prevent further login.
- Record actor and reason.
- Return updated sanitized user.

## 17.7. Role Change

Only SUPER_ADMIN.

Request:

```json
{
  "role": "ADMIN",
  "reason": "Assigned content administration responsibility"
}
```

Requirements:

- Verify target user.
- Verify allowed transition.
- Prevent self-escalation.
- Prevent last SUPER_ADMIN lockout.
- Invalidate sessions.
- Audit the change.
- Require valid credentials before enabling new admin login.

## 17.8. Archive User

DELETE /admin/users/:id

Use soft deletion.

Rules:

- No physical deletion.
- Invalidate sessions.
- Preserve audit history.
- Protect SUPER_ADMIN.
- Prevent archived login.
- Return standardized response.

## 17.9. Restore User

Restore archived user if authorized.

Restoration must not automatically bypass credential or role security requirements.

Do not automatically re-enable an administrator credential without checking its security state.

## 17.10. Bulk Status Update

Request:

```json
{
  "userIds": ["<uuid-1>", "<uuid-2>"],
  "status": "INACTIVE"
}
```

Rules:

- Validate each ID.
- Reject duplicates or deduplicate deterministically.
- Enforce maximum batch size.
- Verify authorization for every target.
- Do not partially modify privileged users.
- Use a transaction for an all-or-nothing bulk update where appropriate.
- Return affected record counts.
- Audit the operation.

---

# 18. CATEGORY MANAGEMENT API

Base path:

/api/v1/admin/vocabulary/categories

## 18.1. Endpoints

| Method | Endpoint                                 | Purpose          |
| ------ | ---------------------------------------- | ---------------- |
| GET    | /admin/vocabulary/categories             | List categories  |
| POST   | /admin/vocabulary/categories             | Create category  |
| GET    | /admin/vocabulary/categories/:id         | Category details |
| PATCH  | /admin/vocabulary/categories/:id         | Update category  |
| PATCH  | /admin/vocabulary/categories/:id/status  | Change status    |
| DELETE | /admin/vocabulary/categories/:id         | Archive category |
| POST   | /admin/vocabulary/categories/:id/restore | Restore category |

Avoid route collisions with Vocabulary Entry ID routes.

## 18.2. Category Create

Request:

```json
{
  "name": "Food & Drink",
  "slug": "food-drink",
  "description": "Vocabulary related to food, drinks, restaurants and meals.",
  "status": "ACTIVE",
  "sortOrder": 1
}
```

Validation:

- name required.
- slug unique.
- description optional.
- status valid.
- sortOrder non-negative integer.

## 18.3. Slug Generation

If slug omitted:

Generate from name.

Examples:

Food & Drink → food-drink.

Work & Business → work-business.

Rules:

- Lowercase.
- Trim.
- Normalize separators.
- Remove unsafe characters.
- Collapse duplicate hyphens.
- Prevent empty slugs.
- Check uniqueness.

Allow explicit valid slugs.

Do not silently overwrite existing categories.

## 18.4. Category Usage Counts

Return:

- senseCount.
- entryCount where useful.

Define count semantics explicitly.

Because one Entry may have multiple Senses in the same Category, Entry count and Sense count can differ.

Use efficient aggregate queries.

## 18.5. Category Archive Rules

If a Category is referenced:

- Do not delete related Senses.
- Preserve historical relationships.
- Mark Category archived.
- Exclude it from ordinary active selection.
- Preserve visibility in historical detail responses as appropriate.

For normal CRUD:

- Prevent selecting inactive/archived Categories for newly created associations.
- Existing associations may remain until explicitly reassigned.

## 18.6. Category Seed

Seed initial categories idempotently:

1. Daily Life.
2. Family & Relationships.
3. Food & Drink.
4. Travel & Transportation.
5. Education.
6. Work & Business.
7. Health & Body.
8. Shopping & Money.
9. Technology.
10. Nature & Environment.
11. Entertainment & Culture.
12. Communication.

Do not create grammatical types as Categories.

---

# 19. VOCABULARY MANAGEMENT API

Base path:

/api/v1/admin/vocabulary

## 19.1. Endpoints

| Method | Endpoint                      | Purpose                    |
| ------ | ----------------------------- | -------------------------- |
| GET    | /admin/vocabulary             | List Vocabulary Entries    |
| POST   | /admin/vocabulary             | Create Entry               |
| GET    | /admin/vocabulary/options     | Metadata for forms/filters |
| GET    | /admin/vocabulary/:id         | Entry details              |
| PUT    | /admin/vocabulary/:id         | Update Entry aggregate     |
| PATCH  | /admin/vocabulary/:id/status  | Change status              |
| DELETE | /admin/vocabulary/:id         | Archive Entry              |
| POST   | /admin/vocabulary/:id/restore | Restore Entry              |
| POST   | /admin/vocabulary/bulk-status | Bulk status update         |

Declare static routes safely before dynamic routes where required by the routing framework.

Do not let /options or /categories accidentally match :id.

## 19.2. Vocabulary List

Query parameters:

- page.
- limit.
- search.
- partOfSpeech.
- categoryIds.
- cefrLevels.
- status.
- sortBy.
- sortOrder.

Search against:

- English word.
- Vietnamese meanings.
- Optionally examples, if indexed/optimized appropriately.

Filter semantics:

Part of Speech:

- Entry matches if at least one active Sense matches.

Category:

- Entry matches if at least one eligible Sense belongs to a selected Category.

CEFR:

- Entry matches if at least one eligible Sense has a selected level.

For multiple Sense-based filters:

Prefer applying them to the same Sense rather than combining unrelated Senses.

Example:

A word has:

- NOUN sense at A1.
- VERB sense at B2.

Filtering:

- VERB + A1.

The Entry should not match unless an individual Sense satisfies both conditions.

Document this rule.

## 19.3. Vocabulary List Response

Return one object per Entry.

Suggested fields:

- id.
- word.
- status.
- sensesCount.
- uniquePartsOfSpeech.
- cefrLevels.
- categories.
- primaryIPA.
- hasMultiplePronunciations.
- createdAt.
- updatedAt.
- version.

Do not return full nested examples for every list row unless requested.

Use summary projections.

Avoid N+1 queries.

## 19.4. Vocabulary Details

GET /admin/vocabulary/:id

Return:

- Entry fields.
- All active Senses.
- IPA values.
- Parts of Speech.
- Vietnamese meanings.
- CEFR levels.
- Categories.
- Usage notes.
- All Examples in display order.
- Status.
- Version.
- Audit timestamps.

Include stable IDs for all nested objects.

## 19.5. Create Vocabulary

Request:

```json
{
  "word": "book",
  "status": "ACTIVE",
  "senses": [
    {
      "partOfSpeech": "NOUN",
      "ipaUS": "/bʊk/",
      "ipaUK": "/bʊk/",
      "meaningVi": "Quyển sách",
      "cefrLevel": "A1",
      "categoryIds": ["<education-category-id>"],
      "usageNote": null,
      "examples": [
        {
          "exampleEn": "I read a book every day.",
          "exampleVi": "Tôi đọc một quyển sách mỗi ngày."
        },
        {
          "exampleEn": "This book is interesting.",
          "exampleVi": "Quyển sách này rất thú vị."
        }
      ]
    },
    {
      "partOfSpeech": "VERB",
      "ipaUS": "/bʊk/",
      "meaningVi": "Đặt chỗ, đặt trước",
      "cefrLevel": "A2",
      "categoryIds": ["<travel-category-id>"],
      "examples": [
        {
          "exampleEn": "I booked a hotel yesterday.",
          "exampleVi": "Tôi đã đặt khách sạn hôm qua."
        }
      ]
    }
  ]
}
```

## 19.6. Create Business Rules

Validate:

- Word required.
- Word normalized.
- Word uniqueness.
- Minimum one Sense.
- Each Sense valid.
- Minimum one Example per Sense.
- No duplicate Senses within payload.
- No duplicate exact Examples within a Sense.
- Category IDs exist.
- Categories are assignable.
- CEFR valid or null.
- Part of Speech valid.
- IPA US required.
- No unknown payload fields.

Transaction:

1. Create Entry.
2. Create Senses.
3. Create Examples.
4. Create Category relations.
5. Commit.
6. Return full created aggregate.
7. Write audit event transactionally where appropriate.

If any operation fails, roll back all writes.

## 19.7. Update Vocabulary

PUT /admin/vocabulary/:id

Requirements:

- Validate Entry exists.
- Validate actor permission.
- Validate version.
- Validate new Word uniqueness if changed.
- Validate all Senses.
- Validate child IDs belong to the target Entry.
- Validate Example IDs belong to their intended Sense.
- Prevent cross-Entry child manipulation.
- Preserve existing IDs.
- Create only new records.
- Update modified records.
- Handle intentional removals safely.
- Update sort order.
- Increment version.
- Commit atomically.

Do not accept child IDs referencing another Entry.

Return 403/404/422 as appropriate without leaking protected information.

## 19.8. Status Changes

Supported:

ACTIVE.

INACTIVE.

ARCHIVED.

Rules:

- ACTIVE → INACTIVE allowed.
- INACTIVE → ACTIVE allowed.
- ACTIVE/INACTIVE → ARCHIVED through archive operation.
- ARCHIVED → ACTIVE/INACTIVE through explicit restore operation.

An Archived Entry should not be modified through ordinary update without explicit restoration.

## 19.9. Archive Vocabulary

Use soft deletion.

Rules:

- Preserve Entry ID.
- Preserve Senses.
- Preserve Examples.
- Preserve Category links.
- Mark archivedAt.
- Exclude from normal active listings.
- Do not physically destroy content.
- Preserve future reference safety.

## 19.10. Bulk Status Operations

Validate:

- Maximum selection count.
- Valid IDs.
- Existing resources.
- Allowed transitions.
- Permission.
- Concurrency.

Use a transaction.

Return affected count and updated IDs.

---

# 20. DASHBOARD API

Base path:

/api/v1/admin/dashboard

## 20.1. Endpoints

Recommended:

GET /admin/dashboard/overview

GET /admin/dashboard/cefr-distribution

GET /admin/dashboard/category-distribution

GET /admin/dashboard/recent-users

GET /admin/dashboard/recent-vocabulary

If a single consolidated endpoint better fits the existing architecture, implement it with clearly structured sections and document the decision.

## 20.2. Overview Statistics

Return:

- totalUsers.
- activeUsers.
- inactiveUsers.
- totalVocabularyEntries.
- activeVocabularyEntries.
- totalVocabularySenses.
- unassignedCefrSenses.
- archivedVocabularyEntries.

Define counts consistently.

Recommended:

totalUsers:

- Number of non-archived LEARNER accounts.

activeUsers:

- Non-archived LEARNER accounts with ACTIVE status.

totalVocabularyEntries:

- Number of non-archived Entries.

totalVocabularySenses:

- Number of non-archived Senses belonging to non-archived Entries.

Do not accidentally include the seeded SUPER_ADMIN in learner statistics.

## 20.3. CEFR Distribution

Return counts for:

- PRE_A1.
- A1.
- A2.
- B1.
- B2.
- C1.
- C2.
- UNASSIGNED.

Count eligible Senses.

Include zero-count levels.

Avoid making frontend applications guess missing categories.

## 20.4. Category Distribution

Return:

- categoryId.
- categoryName.
- slug.
- senseCount.
- entryCount.

Sort by meaningful usage count.

Support an optional limit.

Do not double-count an Entry when multiple Senses belong to the same Category for entryCount.

## 20.5. Recent Users

Return recent LEARNER accounts.

Fields:

- id.
- fullName.
- email.
- status.
- createdAt.

## 20.6. Recent Vocabulary

Return recent Entries.

Fields:

- id.
- word.
- sensesCount.
- cefrLevels.
- status.
- updatedAt.

## 20.7. Performance

Use aggregate queries.

Avoid loading every Entity into application memory to calculate counts.

Avoid N+1 relations.

Dashboard responses should remain efficient as data grows.

---

# 21. TEMPLATE DOWNLOAD – CSV/XLSX

**CRITICAL FEATURE**

## 21.1. Purpose

Administrators must be able to download a standardized import template, complete it in Excel, and upload it back into the system.

The template must be understandable to non-technical administrators.

## 21.2. Endpoints

GET /api/v1/admin/vocabulary/templates/csv

GET /api/v1/admin/vocabulary/templates/xlsx

Protect both endpoints using administrative permissions.

Return real files.

## 21.3. Required Columns

Both formats must use the same vocabulary data columns:

1. word.
2. ipa_us.
3. ipa_uk.
4. part_of_speech.
5. meaning_vi.
6. cefr_level.
7. categories.
8. usage_note.
9. example_en.
10. example_vi.
11. status.

Column keys must remain stable.

Do not mix snake_case template headers with undocumented alternative names.

Use mapping support for external files.

## 21.4. XLSX Structure

Create three sheets.

### Sheet 1 – Instructions

Include:

- Template purpose.
- Field descriptions.
- Required fields.
- Optional fields.
- Allowed Parts of Speech.
- Allowed CEFR levels.
- Category format.
- Status format.
- Duplicate rules.
- Multiple Sense rules.
- Multiple Example rules.
- Examples of valid rows.
- Important warnings.

Write instructions clearly in Vietnamese.

### Sheet 2 – Vocabulary

Include:

- Defined headers.
- Sample rows.
- Usable column widths.
- Readable header styling.
- Frozen header row when supported.
- Suitable text formatting.
- Optional validation dropdowns where practical.

Do not make decorative formatting more important than compatibility.

### Sheet 3 – Allowed Values

Include:

Part of Speech:

- noun.
- verb.
- adjective.
- adverb.
- pronoun.
- preposition.
- conjunction.
- interjection.
- determiner.
- auxiliary_verb.
- other.

CEFR:

- PRE_A1.
- A1.
- A2.
- B1.
- B2.
- C1.
- C2.

Status:

- ACTIVE.
- INACTIVE.

Categories:

- Current active categories loaded from the database.

## 21.5. CSV

Requirements:

- UTF-8 support.
- UTF-8 BOM if useful for Excel compatibility.
- Correct escaping of commas.
- Correct escaping of quotes.
- Correct handling of line breaks.
- Stable headers.
- Sample rows.

Do not produce corrupted Vietnamese text.

## 21.6. Template Examples

Include examples such as:

apple:

- noun.
- quả táo.
- A1.
- Food & Drink.

book:

- noun.
- quyển sách.
- A1.
- Education.

book:

- verb.
- đặt chỗ.
- A2.
- Travel.

beautiful:

- adjective.
- đẹp.
- A1.
- Daily Life.

## 21.7. Multiple Meanings

One row represents one Example associated with a Sense.

Rows may repeat the same word.

Different Part of Speech or Vietnamese meanings indicate different Senses.

## 21.8. Multiple Examples

Rows with the same:

- normalized word.
- Part of Speech.
- normalized meaning.

must be grouped into the same Sense when compatible.

Different examples become separate Example records.

Do not create duplicate Senses for repeated example rows.

## 21.9. CSV/Spreadsheet Injection Protection

Protect generated templates and error reports against formula injection.

Do not allow user-provided text beginning with spreadsheet formula control characters to be interpreted as executable formulas when files are opened.

Use an appropriate safe export strategy.

For XLSX:

- Write user text as literal strings, not formulas.

For CSV:

- Escape potentially dangerous spreadsheet formula prefixes appropriately.

Do not execute formulas from uploaded spreadsheets.

---

# 22. IMPORT ARCHITECTURE

**CRITICAL FEATURE – MUST BE ROBUST AND DATABASE-BACKED.**

## 22.1. Import Design Goals

The import system must support:

- Upload.
- Column mapping.
- Parsing.
- Validation.
- Duplicate detection.
- Preview.
- Confirmation.
- Transactional persistence.
- Import history.
- Error reports.

Do not implement a single endpoint that blindly inserts every uploaded row.

## 22.2. No Redis and No Queue

Phase 1 imports must not use Redis or BullMQ.

Recommended scope:

- Synchronous bounded import processing.
- PostgreSQL-backed staging.
- Explicit row limits.
- Explicit file-size limits.
- Database transactions.
- Idempotent confirmation.

Suggested initial limits:

- Maximum file size: 5 MB.
- Maximum data rows: 2,000.
- One file per upload.
- Explicit timeout safeguards.
- Limited concurrent imports per administrator.

Make limits configurable.

If real testing shows a smaller safe limit is necessary, use the verified value and document it.

Do not silently accept arbitrarily large files.

For future larger imports, document that asynchronous workers may be introduced in a later phase.

## 22.3. Import Endpoints

Use a dedicated resource:

/api/v1/admin/vocabulary-imports

Endpoints:

| Method | Endpoint                             | Purpose                              |
| ------ | ------------------------------------ | ------------------------------------ |
| POST   | /vocabulary-imports/uploads          | Upload file and create staging batch |
| PUT    | /vocabulary-imports/:id/mapping      | Save column mapping                  |
| POST   | /vocabulary-imports/:id/validate     | Validate staged data                 |
| GET    | /vocabulary-imports/:id/preview      | Preview grouped data                 |
| POST   | /vocabulary-imports/:id/confirm      | Confirm import                       |
| GET    | /vocabulary-imports                  | Import history                       |
| GET    | /vocabulary-imports/:id              | Batch details                        |
| GET    | /vocabulary-imports/:id/rows         | Row-level results                    |
| GET    | /vocabulary-imports/:id/error-report | Download error report                |

All paths relative to /api/v1/admin.

## 22.4. Import Batch Status

Suggested statuses:

- UPLOADED.
- MAPPED.
- VALIDATED.
- IMPORTING.
- COMPLETED.
- PARTIALLY_COMPLETED.
- FAILED.
- EXPIRED.

Model valid state transitions.

Do not allow arbitrary client-driven status changes.

## 22.5. Staging Persistence

Persist staging information in PostgreSQL.

Store:

- Batch ID.
- Original file name.
- File type.
- File hash when useful.
- Creator ID.
- Mapping configuration.
- Parsed row data.
- Validation findings.
- Row status.
- CreatedAt.
- ExpiresAt.
- ConfirmedAt.
- Import result.

Do not require Redis.

Do not retain the original uploaded binary indefinitely unless required by a documented retention policy.

Prefer storing the minimum normalized data necessary for preview, validation, and confirmation.

## 22.6. Staging Expiration

Unconfirmed staging batches should expire after a configurable period.

Suggested:

- 24 hours.

Expired batches cannot be confirmed.

Enforce expiration at request time.

Database cleanup can be performed through a simple documented maintenance operation or safe scheduled task independent of Redis.

Do not create an unnecessarily complex background processing system.

---

# 23. IMPORT STEP 1 – FILE UPLOAD

## 23.1. Upload Request

POST /admin/vocabulary-imports/uploads

Content-Type:

multipart/form-data.

Field:

file.

## 23.2. Upload Validation

Validate:

- File exists.
- File is not empty.
- Supported extension.
- Supported content type.
- Actual file structure.
- Maximum file size.
- Maximum row count.
- Reasonable worksheet count.
- Reasonable cell count.
- Supported encoding.

Supported:

- .csv.
- .xlsx.

Reject:

- .xls unless explicitly supported.
- .exe.
- .zip disguised as template.
- Corrupted spreadsheets.
- Password-protected files that cannot be parsed safely.
- Unsupported formats.

Do not trust file extension or client-provided MIME type alone.

## 23.3. File Parsing Security

CSV:

- Handle BOM.
- Handle quoted values.
- Handle multiline values.
- Handle escaped separators.
- Detect missing headers.
- Apply consistent delimiter policy.

XLSX:

- Read only the intended Vocabulary sheet when using the standardized template.
- For external workbooks, allow deliberate sheet selection when necessary.
- Do not execute workbook formulas.
- Enforce decompression and resource limits.
- Reject suspicious or unsupported workbook structures.
- Avoid ZIP decompression bombs.
- Avoid unbounded memory allocation.

## 23.4. Upload Result

Return:

- importBatchId.
- fileName.
- fileType.
- fileSize.
- detectedColumns.
- totalRows.
- status.
- expiresAt.
- suggestedColumnMapping.

Do not import any vocabulary during upload.

---

# 24. IMPORT STEP 2 – COLUMN MAPPING

## 24.1. Endpoint

PUT /admin/vocabulary-imports/:id/mapping

## 24.2. Mapping Rules

Support mapping incoming columns to:

- word.
- ipa_us.
- ipa_uk.
- part_of_speech.
- meaning_vi.
- cefr_level.
- categories.
- usage_note.
- example_en.
- example_vi.
- status.

For standardized templates:

- Auto-map identical headers.

For other CSV/XLSX files:

- Allow mapping equivalent headers.

## 24.3. Required Mapping

Require:

- word.
- ipa_us.
- part_of_speech.
- meaning_vi.
- example_en.
- example_vi.

Optional columns may remain unmapped.

## 24.4. Mapping Validation

Reject:

- Multiple source columns mapped to the same target without explicit supported behavior.
- Missing required target mappings.
- Unknown target fields.
- Duplicate source mappings where invalid.
- Mapping fields that do not exist.
- Changes to already confirmed batches.

Return field-level errors.

## 24.5. Mapping Result

Return:

- Batch ID.
- Confirmed mapping.
- Missing optional columns.
- Status.
- Next allowed operation.

---

# 25. IMPORT STEP 3 – VALIDATION & PREVIEW

## 25.1. Validation Endpoint

POST /admin/vocabulary-imports/:id/validate

Validate all staged rows.

Persist validation results.

Do not modify final vocabulary tables during validation.

## 25.2. Required Validation

For every row:

- Required fields.
- String lengths.
- Part of Speech.
- CEFR.
- Status.
- Category names.
- English word format.
- IPA non-empty.
- Vietnamese meaning.
- English example.
- Vietnamese translation.

## 25.3. Category Validation

Categories field may contain multiple values separated by:

|

Example:

Food & Drink | Daily Life

Rules:

- Trim each Category.
- Ignore empty separators only if a documented normalization rule permits it.
- Resolve Categories using stable matching rules.
- Reject unknown Categories.
- Reject archived Categories for new associations.
- Deduplicate repeated Category values.
- Preserve resolved IDs.

Do not silently create new Categories during import.

## 25.4. Part of Speech Validation

Accept canonical machine values.

Example:

noun.

verb.

adjective.

Normalize allowed casing where practical.

Do not silently interpret arbitrary unsupported abbreviations.

If aliases are supported, define them centrally and document them.

## 25.5. CEFR Validation

Accept:

- PRE_A1.
- A1.
- A2.
- B1.
- B2.
- C1.
- C2.

Blank → null / Unassigned.

Reject unsupported values such as:

- B3.
- A5.
- Advanced without a documented mapping.

## 25.6. Duplicate Detection – Entry

Compare normalized English words.

Existing word:

- Reuse existing Entry for potential new Senses/Examples.
- Do not create a duplicate Entry.

New word:

- Prepare new Entry.

Archived word:

- Block or flag for explicit restoration.
- Do not silently create a duplicate.

## 25.7. Duplicate Detection – Sense

Identify Sense using:

- Entry identity.
- Part of Speech.
- Normalized Vietnamese Meaning.

Cases:

New Sense:

- Prepare creation.

Existing Sense:

- Compare relevant fields.

If matching Sense exists and imported Example is new:

- Allow appending the new Example if other supplied Sense fields are compatible.

If imported Example already exists:

- Mark duplicate and skip.

If IPA or CEFR conflicts:

- Flag conflict.
- Do not silently overwrite.

Optional fields missing from the spreadsheet should not automatically clear existing fields.

## 25.8. Duplicate Detection – Example

Identify exact Example duplication using:

- Sense.
- Normalized English sentence.
- Normalized Vietnamese translation.

If duplicate:

- Skip.

If new:

- Prepare creation.

## 25.9. Grouping Rules

Rows with the same Entry and Sense identity must be grouped.

Example:

Row 1:
book, noun, quyển sách, Example A.

Row 2:
book, noun, quyển sách, Example B.

Row 3:
book, verb, đặt chỗ, Example C.

Expected:

One Vocabulary Entry.

Two Vocabulary Senses.

Three Vocabulary Examples.

Do not count these as three Entries.

## 25.10. Conflicting Group Values

If multiple rows represent the same Sense but contain conflicting:

- IPA.
- CEFR.
- Usage Note.
- Category assignments.
- Entry status.

Do not silently choose an arbitrary value.

Apply documented deterministic reconciliation rules.

When a conflict cannot be resolved safely:

- Mark affected records invalid or conflicted.
- Provide a clear explanation.
- Require correction before importing the affected group.

## 25.11. Row Validation Status

Use:

- VALID.
- INVALID.
- DUPLICATE.
- WARNING.
- CONFLICT.

Each finding should include:

- Row number.
- Field.
- Code.
- Message.
- Original value when safe.
- Suggested correction when available.

## 25.12. Preview API

GET /admin/vocabulary-imports/:id/preview

Query parameters:

- page.
- limit.
- search.
- status.

Return:

- Batch summary.
- Validation summary.
- Paginated rows.
- Grouped Entry/Sense/Example summary.
- New Entry count.
- New Sense count.
- New Example count.
- Duplicate count.
- Invalid count.
- Conflict count.

## 25.13. Preview Count Semantics

Clearly distinguish:

totalRows:

- Uploaded data rows.

validRows:

- Rows eligible for at least one defined import operation.

invalidRows:

- Rows with errors.

duplicateRows:

- Rows producing no new data because equivalent content already exists.

newEntries:

- New Entry records to create.

newSenses:

- New Sense records to create.

newExamples:

- New Example records to create.

Do not confuse row counts with entity counts.

## 25.14. Example Validation Error

```json
{
  "rowNumber": 12,
  "status": "INVALID",
  "errors": [
    {
      "field": "part_of_speech",
      "code": "INVALID_PART_OF_SPEECH",
      "message": "Loại từ 'nounn' không hợp lệ.",
      "originalValue": "nounn",
      "suggestedValue": "noun"
    }
  ]
}
```

## 25.15. No Side Effects During Preview

Upload, mapping, and validation must not:

- Create final vocabulary.
- Update existing vocabulary.
- Delete vocabulary.
- Modify existing Senses.
- Modify Categories.

Only confirmation may perform final business writes.

---

# 26. IMPORT STEP 4 – CONFIRMATION

## 26.1. Endpoint

POST /admin/vocabulary-imports/:id/confirm

## 26.2. Required Preconditions

Before confirmation:

- Batch exists.
- Actor has permission.
- Batch belongs to an authorized context.
- Batch is not expired.
- Batch is validated.
- Batch is not already confirmed.
- Mapping is valid.
- Validation snapshot is usable.
- Valid rows are available.
- No unresolved required conflicts exist among rows selected for import.

## 26.3. Import Strategy

Default:

- Create new Entries.
- Create new Senses under new or existing Entries.
- Append valid new Examples to compatible existing Senses.
- Create Category relationships for new Senses.
- Skip exact duplicates.
- Skip invalid rows.
- Never overwrite existing content silently.

For conflicts:

- Skip affected groups.
- Return explicit conflict details.
- Require a separate edit workflow for overwriting existing content.

## 26.4. Atomicity

Use a clearly documented transaction strategy.

Recommended for bounded Phase 1 imports:

1. Lock the batch for confirmation.
2. Verify the batch is not already committed.
3. Recheck critical uniqueness and conflict rules against current database state.
4. Determine eligible groups.
5. Perform final Entry/Sense/Example writes in a transaction.
6. Persist import result and final status.
7. Commit.
8. Return result.

If a fatal database operation fails:

- Roll back final data changes.
- Mark the batch failure safely through an appropriate separate operation.
- Do not leave partially persisted aggregate structures.

If valid rows are imported while invalid rows are skipped, the result may be PARTIALLY_COMPLETED.

Clearly distinguish intentionally skipped rows from failed database operations.

## 26.5. Concurrency

Handle concurrent imports safely.

Examples:

- Two admins import the same word simultaneously.
- Another admin creates the same word after preview but before confirmation.
- The same batch is confirmed twice.
- Two requests confirm one batch concurrently.

Use:

- Unique constraints.
- Transactions.
- Appropriate locking.
- Revalidation.
- Idempotency.

Do not rely on an earlier preview as a guarantee that database state has not changed.

## 26.6. Idempotency

Confirming the same batch twice must never duplicate imported content.

Implement:

- Batch state checks.
- Database locking.
- Idempotent result retrieval.
- Unique constraints.

If already confirmed:

- Return the existing result or a documented safe conflict response.
- Never execute the import again.

## 26.7. Status Transition

Before:
VALIDATED.

During:
IMPORTING.

After:
COMPLETED, PARTIALLY_COMPLETED, or FAILED.

Prevent illegal transitions.

## 26.8. Audit Logging

Record:

- Actor ID.
- Batch ID.
- File name.
- Import time.
- Result.
- Created Entry count.
- Created Sense count.
- Created Example count.
- Skipped count.
- Failure summary.

Do not log entire files or sensitive request objects.

---

# 27. IMPORT STEP 5 – RESULT

## 27.1. Result Data

Return:

- batchId.
- fileName.
- status.
- totalRows.
- importedRows.
- failedRows.
- skippedRows.
- createdEntries.
- createdSenses.
- createdExamples.
- startedAt.
- completedAt.

## 27.2. Row-Level Results

Each row should include:

- rowNumber.
- word.
- status.
- message.
- generated Entry/Sense/Example IDs where applicable and useful.

Statuses:

- IMPORTED.
- SKIPPED.
- FAILED.

## 27.3. Partial Success

If some rows were imported and others intentionally skipped or rejected:

- Return a PARTIALLY_COMPLETED batch status.
- Keep successful records.
- Preserve error details.
- Do not falsely report full success.

## 27.4. Error Report

GET /admin/vocabulary-imports/:id/error-report

Generate CSV or XLSX error report.

Fields:

- row_number.
- word.
- field.
- original_value.
- error_code.
- error_message.
- suggested_correction.

Use safe spreadsheet serialization.

Preserve Vietnamese text.

## 27.5. Import History

History must remain queryable after the operation completes.

Do not depend on temporary in-memory state.

---

# 28. IMPORT HISTORY API

## 28.1. List

GET /admin/vocabulary-imports

Query:

- page.
- limit.
- search.
- status.
- fileType.
- fromDate.
- toDate.
- sortBy.
- sortOrder.

Return:

- Batch ID.
- File name.
- File type.
- Creator.
- CreatedAt.
- ConfirmedAt.
- CompletedAt.
- Total rows.
- Imported rows.
- Failed rows.
- Skipped rows.
- Status.

## 28.2. Detail

GET /admin/vocabulary-imports/:id

Return:

- Batch information.
- Mapping.
- Validation summary.
- Import summary.
- Result counts.
- Error counts.
- Actor.
- Timestamps.

## 28.3. Rows

GET /admin/vocabulary-imports/:id/rows

Support:

- Pagination.
- Search.
- Status filters.

Do not return an unbounded array.

## 28.4. History Retention

Preserve confirmed batch summaries.

Staging rows from abandoned imports may be cleaned up after expiration.

Do not remove completed import summaries when cleaning temporary data.

Define an appropriate retention policy for detailed row data.

---

# 29. PROFESSIONAL ERROR CODE CATALOG

Create stable error-code constants.

## 29.1. Authentication

- AUTH_INVALID_CREDENTIALS.
- AUTH_UNAUTHORIZED.
- AUTH_TOKEN_EXPIRED.
- AUTH_INVALID_TOKEN.
- AUTH_SESSION_REVOKED.
- AUTH_REFRESH_TOKEN_REUSED.
- AUTH_TOO_MANY_ATTEMPTS.
- PASSWORD_CHANGE_REQUIRED.
- PASSWORD_INCORRECT.
- PASSWORD_TOO_WEAK.
- PASSWORD_CONFIRMATION_MISMATCH.

## 29.2. Authorization

- ACCESS_FORBIDDEN.
- ROLE_ASSIGNMENT_FORBIDDEN.
- ADMIN_PROTECTED.
- LAST_SUPER_ADMIN_PROTECTED.
- ACCOUNT_INACTIVE.
- ACCOUNT_ARCHIVED.

## 29.3. Users

- USER_NOT_FOUND.
- USER_ALREADY_EXISTS.
- USER_EMAIL_ALREADY_EXISTS.
- USER_INVALID_STATUS.
- USER_ROLE_CONFLICT.
- USER_ARCHIVED.
- USER_UPDATE_CONFLICT.

## 29.4. Vocabulary

- VOCABULARY_NOT_FOUND.
- VOCABULARY_ALREADY_EXISTS.
- VOCABULARY_ARCHIVED.
- VOCABULARY_INVALID_STATUS.
- VOCABULARY_SENSE_DUPLICATE.
- VOCABULARY_EXAMPLE_DUPLICATE.
- VOCABULARY_SENSE_REQUIRED.
- VOCABULARY_EXAMPLE_REQUIRED.
- VOCABULARY_CATEGORY_NOT_FOUND.
- VOCABULARY_CATEGORY_INACTIVE.
- RESOURCE_VERSION_CONFLICT.

## 29.5. Categories

- CATEGORY_NOT_FOUND.
- CATEGORY_ALREADY_EXISTS.
- CATEGORY_SLUG_ALREADY_EXISTS.
- CATEGORY_IN_USE.
- CATEGORY_ARCHIVED.
- CATEGORY_INVALID_STATUS.

## 29.6. Imports

- IMPORT_FILE_REQUIRED.
- IMPORT_INVALID_FILE_TYPE.
- IMPORT_FILE_TOO_LARGE.
- IMPORT_FILE_CORRUPTED.
- IMPORT_EMPTY_FILE.
- IMPORT_ROW_LIMIT_EXCEEDED.
- IMPORT_REQUIRED_COLUMN_MISSING.
- IMPORT_INVALID_MAPPING.
- IMPORT_INVALID_ROW.
- IMPORT_DUPLICATE_ROW.
- IMPORT_CONFLICT.
- IMPORT_BATCH_NOT_FOUND.
- IMPORT_BATCH_EXPIRED.
- IMPORT_BATCH_ALREADY_CONFIRMED.
- IMPORT_NOT_VALIDATED.
- IMPORT_CONFIRMATION_FAILED.

## 29.7. General

- VALIDATION_FAILED.
- BAD_REQUEST.
- RESOURCE_NOT_FOUND.
- RATE_LIMIT_EXCEEDED.
- INTERNAL_SERVER_ERROR.
- SERVICE_UNAVAILABLE.

Use stable machine-readable codes.

Human-readable messages must be professional and actionable.

---

# 30. ERROR MESSAGE QUALITY STANDARD

Avoid vague messages such as:

- Error.
- Invalid request.
- Something went wrong.
- Bad data.
- Failed.

Prefer clear Vietnamese messages.

Examples:

Missing word:

"Từ tiếng Anh không được để trống."

Missing IPA:

"Phiên âm IPA (Mỹ) là trường bắt buộc."

Missing meaning:

"Nghĩa tiếng Việt không được để trống."

Missing example:

"Mỗi nghĩa của từ vựng phải có ít nhất một câu ví dụ."

Duplicate category:

"Chủ đề này đã tồn tại trong hệ thống."

Invalid CEFR:

"Trình độ CEFR không hợp lệ. Vui lòng chọn một giá trị được hỗ trợ."

Unknown Category:

"Chủ đề 'Business English 999' chưa tồn tại trong hệ thống."

Permission denied:

"Bạn không có quyền thực hiện thao tác này."

Import conflict:

"Dữ liệu nhập không khớp với nghĩa từ vựng đã tồn tại. Vui lòng kiểm tra phiên âm hoặc trình độ CEFR."

Version conflict:

"Dữ liệu đã được cập nhật bởi một thao tác khác. Vui lòng tải lại trước khi lưu."

Internal error:

"Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau."

Do not expose:

- SQL errors.
- Stack traces.
- Database credentials.
- JWT secrets.
- Internal file paths.
- Sensitive infrastructure information.

Log technical details internally with a request ID.

---

# 31. SECURITY REQUIREMENTS

## 31.1. Password Security

- Use a secure password hashing algorithm.
- Use secure random salts.
- Never store plaintext passwords.
- Never log passwords.
- Never include password hashes in serialization.
- Never use predictable passwords for newly created admins.
- Enforce password rotation for bootstrap credentials.

## 31.2. JWT Security

- Strong signing secret or key.
- Explicit algorithm restrictions.
- Short-lived access token.
- Audience validation.
- Issuer validation.
- Expiration validation.
- Secure refresh rotation.
- Revocation support.
- Role/status invalidation.

## 31.3. HTTP Security

Use appropriate:

- Helmet/security headers.
- CORS policy.
- Request body limits.
- Upload limits.
- Content-Type validation.
- Secure cookies.
- CSRF defenses for cookie-authenticated state changes.

## 31.4. Rate Limiting

Protect login from brute-force attacks.

Suggested initial policy:

- Per-account login failure limit.
- Per-IP login attempt limit.
- Limited attempts within a 15-minute window.
- Clear HTTP 429 response.
- Appropriate retry information.

Avoid exposing whether a target email exists.

Do not implement simplistic account lockout that allows an attacker to permanently deny access to arbitrary users.

For security-critical login limits, use a durable mechanism suitable for the deployment topology.

General in-memory throttling is acceptable only when its single-instance limitations are documented.

## 31.5. SQL Injection

Use parameterized queries.

Whitelist sorting fields.

Never concatenate untrusted SQL identifiers.

## 31.6. Mass Assignment

Reject system-controlled fields from DTOs.

Examples:

- id.
- role through ordinary update.
- passwordHash.
- createdBy.
- authVersion.
- createdAt.
- archivedAt.

## 31.7. Import Security

- File-size limits.
- Row-count limits.
- File-type verification.
- ZIP bomb protection.
- Safe spreadsheet parsing.
- Formula handling.
- No formula execution.
- No arbitrary file-system paths.
- No uncontrolled temporary-file retention.
- Bounded memory and runtime.

## 31.8. Authorization

Protect every admin endpoint.

Do not depend on frontend role checks.

Do not allow LEARNER access through crafted HTTP requests.

Verify resource-level permissions.

## 31.9. Sensitive Logging

Never log:

- Passwords.
- Full Authorization headers.
- JWT values.
- Refresh tokens.
- Cookie contents.
- Password hashes.
- Entire authentication request bodies.

## 31.10. Secrets

Use environment variables or an existing secret-management mechanism.

Do not commit:

- Real production secrets.
- Private keys.
- Database passwords.
- JWT secrets.
- Production credentials.

---

# 32. AUDIT LOGGING

## 32.1. Purpose

Administrative actions should be traceable.

Implement audit logging for important actions.

## 32.2. Events

Include:

- LOGIN_SUCCESS.
- LOGIN_FAILURE, safely sanitized.
- LOGOUT.
- PASSWORD_CHANGED.
- USER_CREATED.
- USER_UPDATED.
- USER_STATUS_CHANGED.
- USER_ROLE_CHANGED.
- USER_ARCHIVED.
- USER_RESTORED.
- VOCABULARY_CREATED.
- VOCABULARY_UPDATED.
- VOCABULARY_ARCHIVED.
- VOCABULARY_RESTORED.
- CATEGORY_CREATED.
- CATEGORY_UPDATED.
- CATEGORY_ARCHIVED.
- IMPORT_CONFIRMED.
- IMPORT_COMPLETED.
- IMPORT_FAILED.

## 32.3. Audit Fields

- id.
- actorId.
- action.
- targetType.
- targetId.
- requestId.
- ipAddress.
- userAgent.
- createdAt.
- sanitized metadata.
- sanitized before/after values when appropriate.

## 32.4. Transaction Consistency

For important database mutations, write audit records consistently with the business operation.

A failed transaction must not produce a misleading successful mutation audit event.

Authentication failures may require independent security logging outside a business transaction.

## 32.5. Security

Never store:

- Passwords.
- Password hashes.
- Tokens.
- Sensitive cookie values.

Keep audit logs append-only through ordinary application APIs.

No audit-management UI is required in Phase 1.

---

# 33. APPLICATION LOGGING & OBSERVABILITY

## 33.1. Structured Logging

Use the existing logger where possible.

Log:

- Request ID.
- Method.
- Route.
- HTTP status.
- Duration.
- Actor ID when authenticated.
- Error code.
- Operation name.

Avoid dumping full request bodies.

## 33.2. Request Correlation

Generate or accept validated trusted request IDs.

Return requestId in every JSON response.

Propagate requestId through:

- Controllers.
- Services.
- Error handlers.
- Logs.
- Import operations.

## 33.3. Health Endpoint

Maintain or implement a health endpoint.

Example:

GET /health

Health should check:

- Application status.
- Database connectivity.

Redis must not be required.

Do not expose unnecessary internal infrastructure details publicly.

Document intentional health response behavior.

---

# 34. NESTJS MODULE STRUCTURE

Follow existing repository conventions.

Suggested logical modules:

- AuthModule.
- UsersModule.
- DashboardModule.
- VocabularyModule.
- VocabularyCategoriesModule.
- VocabularyImportsModule.
- AuditModule.
- DatabaseModule.
- Common infrastructure.

Possible structure:

src/
modules/
auth/
controllers/
services/
dto/
guards/
decorators/
entities/
strategies/
tests/
users/
controllers/
services/
repositories/
dto/
entities/
tests/
dashboard/
controllers/
services/
dto/
tests/
vocabulary/
controllers/
services/
repositories/
dto/
entities/
tests/
vocabulary-categories/
controllers/
services/
dto/
entities/
tests/
vocabulary-imports/
controllers/
services/
parsers/
validators/
mappers/
dto/
entities/
tests/
audit/
services/
entities/
common/
decorators/
filters/
interceptors/
guards/
exceptions/
responses/
pagination/
utils/
config/
database/
migrations/
seeds/
main.ts

Adapt to the actual boilerplate.

Do not force this structure if a better existing convention already exists.

## 34.1. Controller Responsibility

Controllers should:

- Receive requests.
- Invoke DTO validation.
- Invoke services.
- Set appropriate status codes.
- Document routes.

Do not place complex business logic in controllers.

## 34.2. Service Responsibility

Services should:

- Enforce business rules.
- Coordinate transactions.
- Perform authorization-sensitive checks.
- Orchestrate persistence.
- Return domain/application results.

## 34.3. Repository Responsibility

Repositories should:

- Encapsulate database queries.
- Implement efficient filtering.
- Handle persistence operations.
- Avoid leaking ORM concerns throughout controllers.

Use custom repositories only where they add real value.

## 34.4. DTO Responsibility

Separate:

- Create DTOs.
- Update DTOs.
- Query DTOs.
- Response DTOs.
- Nested vocabulary DTOs.
- Import DTOs.

Do not reuse database entities as public request DTOs.

---

# 35. DATABASE MIGRATIONS

## 35.1. Mandatory Migration Rules

Use versioned migrations.

Do not rely on runtime synchronize=true.

Create migrations for:

- Users/Auth.
- Refresh Sessions.
- Vocabulary Entries.
- Vocabulary Senses.
- Vocabulary Examples.
- Categories.
- Sense-Category relations.
- Import Batches.
- Import Rows.
- Audit Logs.
- Indexes.
- Constraints.

## 35.2. Migration Safety

Before running migrations:

- Inspect the current schema.
- Identify existing tables.
- Avoid duplicate table creation.
- Preserve existing data.
- Check foreign key compatibility.
- Plan reversible changes when possible.

Do not drop production tables.

## 35.3. Migration Verification

Test:

1. Fresh database migration.
2. Application startup after migration.
3. Seeder execution.
4. Re-running migration command with nothing pending.
5. Rollback behavior in an isolated test database.
6. Foreign key integrity.
7. Unique constraints.

Never test destructive migration rollback against a database containing valuable data.

---

# 36. ENVIRONMENT CONFIGURATION

## 36.1. Centralized Configuration

Use the boilerplate's configuration system.

Suggested variables:

- NODE_ENV.
- PORT.
- DATABASE_URL or existing DB variables.
- JWT_ACCESS_SECRET.
- JWT_ACCESS_TTL.
- REFRESH_TOKEN_TTL.
- AUTH_COOKIE_SECURE.
- AUTH_COOKIE_SAME_SITE.
- FRONTEND_URL.
- CORS_ALLOWED_ORIGINS.
- ENABLE_DEV_SEED.
- BOOTSTRAP_ADMIN_EMAIL.
- BOOTSTRAP_ADMIN_PASSWORD.
- IMPORT_MAX_FILE_SIZE.
- IMPORT_MAX_ROWS.
- IMPORT_STAGING_TTL.
- LOG_LEVEL.

Only introduce variables actually used.

## 36.2. Environment Validation

Validate startup configuration.

Reject:

- Missing required secrets.
- Weak production JWT secrets.
- Invalid database configuration.
- Invalid numeric limits.
- Invalid cookie settings.
- Unsafe production bootstrap settings.

Fail early with a clear configuration error.

Do not print secret values.

## 36.3. Redis Variables

Comment unused Redis example variables.

Examples:

- REDIS_HOST.
- REDIS_PORT.
- REDIS_PASSWORD.
- REDIS_URL.

Do not require them for startup.

---

# 37. SWAGGER / OPENAPI

## 37.1. Documentation Requirements

Document all endpoints.

Include:

- Tags.
- Operation summaries.
- Request DTOs.
- Response DTOs.
- Authorization requirements.
- Query parameters.
- Pagination.
- Example requests.
- Example responses.
- Common error responses.

## 37.2. Swagger Groups

Suggested tags:

- Admin Authentication.
- Admin Users.
- Admin Dashboard.
- Vocabulary.
- Vocabulary Categories.
- Vocabulary Imports.
- Health.

## 37.3. Authentication Documentation

Document Bearer authentication.

Document refresh-cookie behavior.

Document forced password change.

Do not expose development seed passwords through Swagger examples.

## 37.4. Import Documentation

Document:

- multipart upload.
- File limits.
- Column mapping.
- Validation.
- Preview.
- Confirmation.
- Error reports.
- Binary template responses.

## 37.5. Standard Response Schema

Swagger schemas must represent the actual standardized response envelope.

Do not document one format while returning another.

## 37.6. Production Swagger Access

Use the existing environment policy.

Do not expose sensitive development tooling publicly in production without appropriate protection.

---

# 38. PERFORMANCE REQUIREMENTS

## 38.1. Pagination

Never return unbounded user or vocabulary lists.

Use database pagination.

For Phase 1:

- Default 20.
- Maximum 100.

## 38.2. Query Optimization

Avoid:

- N+1 queries.
- Unnecessary full-table scans.
- Fetching every relation for summary pages.
- Repeated queries inside loops.
- Unbounded IN clauses.
- Loading all vocabulary in memory for dashboard counts.

## 38.3. Search

Implement efficient case-insensitive search.

Use indexes appropriate to the database and actual query patterns.

Do not introduce a search engine in Phase 1.

## 38.4. Transactions

Keep transactions appropriately scoped.

Do not perform unnecessary external network calls inside database transactions.

Avoid long-running locks.

## 38.5. Import Performance

Test:

- Small file.
- Medium file.
- Maximum configured file size/row count.
- Duplicate-heavy file.
- Invalid-heavy file.

Verify:

- Memory usage remains bounded.
- No excessive query loops.
- Database consistency.
- Acceptable completion time for the configured limits.

Do not promise arbitrary throughput without benchmarking.

---

# 39. COMPREHENSIVE TESTING STRATEGY

**TESTING IS MANDATORY, NOT OPTIONAL.**

## 39.1. Unit Tests

Test pure logic and services.

Required areas:

- Email normalization.
- Word normalization.
- Meaning normalization.
- Password validation.
- Role policy.
- Permission checks.
- Response mapping.
- Pagination.
- Category slug generation.
- Vocabulary uniqueness.
- Sense grouping.
- Example deduplication.
- CEFR validation.
- Import row validation.
- Import count calculation.
- Import status transitions.

Use meaningful assertions.

Do not write tests that merely assert a function exists.

## 39.2. Integration Tests

Use a dedicated test database.

Test:

- Database repositories.
- Transactions.
- Foreign keys.
- Unique constraints.
- Entity relationships.
- Soft deletion.
- Optimistic concurrency.
- Session persistence.
- Import staging persistence.

Never use production data.

## 39.3. E2E Tests

Use actual HTTP requests against the NestJS application.

Test full flows from request to database.

## 39.4. Authentication E2E Cases

1. Valid bootstrap login.
2. Invalid email.
3. Invalid password.
4. Unknown user.
5. LEARNER denied admin access.
6. Inactive admin denied.
7. Archived admin denied.
8. Access token required.
9. Invalid token denied.
10. Expired token denied.
11. Refresh token rotation.
12. Refresh token replay protection.
13. Logout invalidates session.
14. Logout all invalidates sessions.
15. Password change works.
16. Weak password rejected.
17. Forced password change enforced.
18. Password change invalidates old tokens.
19. Rate limiting works.

## 39.5. RBAC E2E Cases

1. SUPER_ADMIN accesses Dashboard.
2. ADMIN accesses Dashboard.
3. LEARNER denied Dashboard.
4. ADMIN creates LEARNER.
5. ADMIN cannot create ADMIN.
6. ADMIN cannot modify SUPER_ADMIN.
7. ADMIN cannot assign roles.
8. SUPER_ADMIN can assign allowed roles.
9. Last SUPER_ADMIN cannot be deactivated.
10. Unauthorized role changes are rejected.
11. Stale privileges are invalidated.

## 39.6. User E2E Cases

1. Create valid user.
2. Reject invalid email.
3. Reject duplicate email.
4. Search by name.
5. Search by email.
6. Filter by status.
7. Filter by role with permission rules.
8. Sort users.
9. Paginate.
10. Update user.
11. Deactivate.
12. Reactivate.
13. Archive.
14. Restore.
15. Bulk status update.
16. Protect privileged users.
17. Reject unexpected fields.

## 39.7. Vocabulary E2E Cases

1. Create one Entry with one Sense.
2. Create one Entry with two Senses.
3. Create one Sense with multiple Examples.
4. Reject Entry without Word.
5. Reject Entry without Senses.
6. Reject Sense without Part of Speech.
7. Reject Sense without IPA US.
8. Reject Sense without Meaning.
9. Reject Sense without Examples.
10. Reject Example without English text.
11. Reject Example without Vietnamese translation.
12. Reject duplicate Entry.
13. Reject duplicate Sense.
14. Handle duplicate Examples.
15. Assign multiple Categories.
16. Reject unknown Category ID.
17. Reject inactive Category for new association.
18. Assign valid CEFR.
19. Allow Unassigned CEFR.
20. Reject invalid CEFR.
21. Search by English word.
22. Search by Vietnamese meaning.
23. Filter by Part of Speech.
24. Filter by Category.
25. Filter by CEFR.
26. Filter by combined Sense-level criteria.
27. Sort Entries.
28. Paginate Entries.
29. Retrieve full nested details.
30. Update Entry.
31. Update existing Sense.
32. Add new Sense during update.
33. Remove Sense safely.
34. Add Example.
35. Remove Example safely.
36. Preserve existing IDs.
37. Reject cross-Entry child IDs.
38. Reject stale version.
39. Archive Entry.
40. Restore Entry.
41. Verify dashboard counts update.

## 39.8. Category E2E Cases

1. Create Category.
2. Generate slug.
3. Reject duplicate slug.
4. Update Category.
5. Rename Category without breaking relations.
6. Search.
7. Sort.
8. Filter.
9. Deactivate Category.
10. Prevent assigning inactive Category.
11. Archive referenced Category safely.
12. Restore Category.
13. Verify usage counts.

## 39.9. Import E2E Cases

1. Download CSV template.
2. Download XLSX template.
3. Verify template headers.
4. Verify UTF-8 Vietnamese text.
5. Upload valid CSV.
6. Upload valid XLSX.
7. Reject unsupported file.
8. Reject oversized file.
9. Reject corrupted XLSX.
10. Reject missing headers.
11. Map columns.
12. Reject invalid mapping.
13. Validate valid rows.
14. Identify invalid Part of Speech.
15. Identify invalid CEFR.
16. Identify unknown Category.
17. Identify missing required fields.
18. Group repeated Entry rows.
19. Group repeated Sense rows.
20. Create multiple Examples correctly.
21. Detect exact duplicates.
22. Allow new Sense under existing Entry.
23. Allow new Example under compatible existing Sense.
24. Detect conflicting IPA.
25. Detect conflicting CEFR.
26. Detect archived Entry conflicts.
27. Preview without database mutations.
28. Confirm valid batch.
29. Skip invalid rows.
30. Skip duplicate rows.
31. Preserve existing data.
32. Roll back fatal transaction failures.
33. Confirm batch idempotently.
34. Prevent concurrent double-confirm.
35. Handle concurrent duplicate creation.
36. Persist import history.
37. Retrieve batch details.
38. Download error report.
39. Reject expired batch.
40. Verify accurate row/entity counts.

## 39.10. Security Tests

Test:

- SQL injection attempts.
- Unexpected DTO fields.
- Unauthorized admin access.
- Role escalation attempts.
- Cross-resource nested ID manipulation.
- Invalid JWT.
- Token replay.
- Invalid CORS origin.
- Oversized upload.
- Malformed spreadsheet.
- Formula injection in exported files.
- Sensitive field serialization.
- Password leakage in logs.
- Missing permission guards.

## 39.11. Transaction Tests

Force failures during:

- Entry creation.
- Sense creation.
- Example creation.
- Category relationship creation.
- Import confirmation.

Verify rollback.

No orphan records should remain.

---

# 40. TEST FIXTURES & DEVELOPMENT DATA

## 40.1. Production-Safe Seed Data

Mandatory seed:

- Initial development SUPER_ADMIN under the security rules.
- Initial Categories.

Do not automatically seed large fake datasets into production.

## 40.2. Development/Test Fixtures

Create separate optional fixtures:

- LEARNER accounts.
- Additional admin accounts with safe test credentials.
- Vocabulary Entries.
- Multiple Senses.
- Multiple Examples.
- CEFR distributions.
- Categories.
- Import batches.

Keep realistic sample content.

Examples:

- apple.
- book.
- record.
- travel.
- beautiful.
- appointment.
- negotiate.
- make a decision.

## 40.3. Test Data Isolation

Use an isolated test database.

Clean up after tests.

Do not truncate or drop real development/production databases without explicit safeguards.

Prefer repeatable test setup.

---

# 41. REQUIRED VERIFICATION COMMANDS

Inspect existing package scripts.

Execute the appropriate equivalent of:

- Dependency installation verification.
- TypeScript type checking.
- Linting.
- Formatting checks.
- Build.
- Unit tests.
- Integration tests.
- E2E tests.
- Migration execution.
- Seed execution.
- Application startup.
- HTTP smoke tests.

Do not invent commands that do not exist.

If necessary, add meaningful scripts to package.json.

## 41.1. Runtime Verification

Start the application without Redis.

Verify:

- NestJS boots.
- Database connection succeeds.
- Migration schema is valid.
- Seeder runs.
- Health endpoint works.
- Swagger loads.
- Admin login works.
- Protected endpoints reject unauthenticated access.
- CRUD endpoints work.
- Import workflow works.

## 41.2. API Smoke Test Scenario

Perform a realistic end-to-end sequence:

1. Initialize clean test database.
2. Run migrations.
3. Run development seed.
4. Login with bootstrap admin.
5. Verify password-change requirement.
6. Change password to a strong test credential.
7. Login again.
8. Fetch current admin.
9. Fetch Dashboard.
10. Create learner user.
11. Update learner.
12. Deactivate learner.
13. Reactivate learner.
14. Create Category.
15. Create Vocabulary Entry with two Senses.
16. Create multiple Examples.
17. Fetch Entry details.
18. Update the Entry.
19. Verify stable child IDs.
20. Filter Vocabulary.
21. Download CSV template.
22. Download XLSX template.
23. Prepare and upload sample CSV.
24. Validate uploaded data.
25. Preview import.
26. Confirm import.
27. Verify created Entries/Senses/Examples.
28. Verify import history.
29. Verify dashboard statistics.
30. Logout.
31. Verify revoked session behavior.

Report which steps passed or failed.

---

# 42. GIT & CODE QUALITY RULES

## 42.1. Git Safety

Before modifying code:

- Check Git status.
- Identify current branch.
- Identify uncommitted changes.
- Do not overwrite unrelated work.
- Do not force reset.
- Do not delete user changes.

## 42.2. Conventional Commits

If committing is authorized, follow Conventional Commits.

Examples:

feat(auth): implement admin authentication and refresh rotation

feat(users): add role-based user management APIs

feat(vocabulary): implement vocabulary entries and senses

feat(categories): add vocabulary category management

feat(import): implement CSV and XLSX import workflow

refactor(common): standardize API response handling

test(auth): add authentication e2e coverage

fix(import): prevent duplicate vocabulary confirmation

docs(api): document admin API contracts

Use meaningful scopes.

Do not create meaningless commit messages such as:

update code.

fix bug.

changes.

## 42.3. Code Quality

Follow:

- SOLID where beneficial.
- DRY without excessive abstraction.
- Single Responsibility Principle.
- Explicit naming.
- Strong TypeScript typing.
- Consistent error handling.
- Small focused functions.
- Meaningful modules.
- Minimal side effects.
- Safe asynchronous code.
- Clean dependency injection.

Avoid:

- any.
- Unnecessary non-null assertions.
- Magic strings.
- Magic numbers.
- Duplicate validators.
- Duplicate response transformations.
- Fat controllers.
- Massive services with unrelated responsibilities.
- Circular dependencies.
- Unnecessary abstraction layers.
- Uncontrolled repository access.

## 42.4. Comments

Comment:

- Complex business rules.
- Security-sensitive logic.
- Non-obvious transaction behavior.
- Import grouping logic.
- Redis disablement.
- Important architectural decisions.

Do not fill the codebase with obvious comments.

---

# 43. IMPLEMENTATION PLAN – EXECUTE IN ORDER

Use the following milestones.

## MILESTONE 1 – Repository Assessment

Tasks:

- Inspect boilerplate.
- Identify architecture.
- Identify modules.
- Identify Redis integration.
- Identify reusable infrastructure.
- Validate dependencies.
- Produce implementation plan.

Deliverable:

Clear technical assessment.

## MILESTONE 2 – Common Infrastructure

Tasks:

- Environment validation.
- Global validation.
- Global response interceptor.
- Global exception filter.
- Error-code catalog.
- Request ID.
- Pagination utilities.
- Structured logging.
- Swagger foundations.

Verify before proceeding.

## MILESTONE 3 – Redis Disablement

Tasks:

- Comment Redis configs safely.
- Remove active runtime dependencies.
- Disable Redis health checks.
- Adjust Docker configuration.
- Validate startup without Redis.

Verify application boots.

## MILESTONE 4 – Database Foundation

Tasks:

- Design entities.
- Define relationships.
- Define indexes.
- Create migrations.
- Implement seeding infrastructure.
- Verify fresh database migration.

## MILESTONE 5 – Authentication & RBAC

Tasks:

- Implement password hashing.
- Implement AuthModule.
- Implement login.
- Implement JWT.
- Implement refresh sessions.
- Implement rotation.
- Implement logout.
- Implement current user.
- Implement password change.
- Implement forced password change.
- Implement roles/permissions.
- Implement guards.
- Seed bootstrap SUPER_ADMIN.

Verify authentication and authorization tests.

## MILESTONE 6 – User Management

Tasks:

- User CRUD.
- Search.
- Filters.
- Pagination.
- Sorting.
- Status transitions.
- Role management.
- Archive/restore.
- Bulk status operations.
- Audit logging.

Verify tests.

## MILESTONE 7 – Category Management

Tasks:

- Category CRUD.
- Slug normalization.
- Unique constraints.
- Category status.
- Archive/restore.
- Usage counts.
- Default Category seeding.

Verify tests.

## MILESTONE 8 – Vocabulary Core

Tasks:

- Entry/Sense/Example entities.
- Category relationships.
- Nested DTOs.
- Aggregate creation.
- Aggregate updates.
- Detail response.
- Search.
- Filters.
- Pagination.
- Sorting.
- Status.
- Archive/restore.
- Transactions.
- Duplicate rules.
- Version conflicts.

Verify comprehensive tests.

## MILESTONE 9 – Dashboard

Tasks:

- Statistics.
- CEFR distribution.
- Category distribution.
- Recent users.
- Recent vocabulary.
- Efficient aggregate queries.

Verify count consistency.

## MILESTONE 10 – Template Generation

Tasks:

- CSV template.
- XLSX template.
- Instructions sheet.
- Allowed Values sheet.
- Sample data.
- Correct binary responses.
- Formula injection protection.

Verify downloaded files.

## MILESTONE 11 – Import Workflow

Tasks:

- Upload.
- Parsing.
- Staging.
- Mapping.
- Validation.
- Grouping.
- Duplicate detection.
- Preview.
- Confirmation.
- Transactions.
- Idempotency.
- History.
- Error reports.

Verify all import cases.

## MILESTONE 12 – Security Review

Tasks:

- RBAC review.
- Token security.
- Session handling.
- Password security.
- Input validation.
- Import security.
- Data exposure review.
- CORS/cookie review.
- Rate limiting.

Fix discovered issues.

## MILESTONE 13 – Full QA

Tasks:

- Unit tests.
- Integration tests.
- E2E tests.
- Build.
- Lint.
- Migration tests.
- Seeder tests.
- API smoke tests.
- Redis-free startup.
- Swagger review.

Do not declare completion until verification is finished.

---

# 44. DEFINITION OF DONE

The task is complete only when the following conditions are satisfied.

## 44.1. Architecture

- Existing boilerplate conventions respected.
- Modules are well organized.
- No unnecessary architecture rewrite.
- Database relationships are correct.
- No dependency on Redis.

## 44.2. Authentication

- Login works.
- Password hashing is secure.
- Refresh rotation works.
- Logout works.
- First-login password change works.
- Roles are enforced.
- Permissions are enforced.
- Privilege escalation is prevented.
- Bootstrap seed is safe and idempotent.

## 44.3. Users

- CRUD works.
- Search works.
- Filters work.
- Pagination works.
- Sorting works.
- Status changes work.
- Role restrictions work.
- Archiving is safe.

## 44.4. Vocabulary

- Entry/Sense/Example model works.
- Multiple meanings work.
- Multiple examples work.
- IPA per Sense works.
- Categories work.
- Manual CEFR works.
- Duplicate prevention works.
- Transactions work.
- Updates preserve IDs.
- Archive/restore works.

## 44.5. Import

- CSV template works.
- XLSX template works.
- Upload works.
- Mapping works.
- Validation works.
- Preview works.
- Duplicate detection works.
- Grouping works.
- Confirmation works.
- Transactions work.
- Idempotency works.
- History works.
- Error reports work.

## 44.6. Infrastructure

- Consistent API envelopes.
- Professional error codes/messages.
- Swagger complete.
- Migrations working.
- Seeders working.
- Audit logging working.
- Health endpoint working.
- No Redis requirement.

## 44.7. Quality

- Build passes.
- Type checks pass.
- Lint passes.
- Unit tests pass.
- Integration tests pass.
- E2E tests pass.
- Security tests pass.
- No known critical bugs.
- No unimplemented placeholder APIs.
- No secrets exposed.
- No misleading completion claims.

---

# 45. FINAL IMPLEMENTATION REPORT

When work is complete, provide a detailed but organized report.

## 45.1. Repository Assessment

Explain:

- Existing stack.
- Existing architecture.
- Reused modules.
- Architectural adjustments.

## 45.2. Implemented Features

List:

- Authentication.
- RBAC.
- Users.
- Vocabulary.
- Categories.
- Dashboard.
- Import.
- Templates.
- Audit logging.

## 45.3. Database

Include:

- New tables.
- Relationships.
- Constraints.
- Indexes.
- Migrations.
- Seeders.

## 45.4. API Documentation

Include:

- Swagger location.
- API prefix.
- Authentication method.
- Main endpoints.
- Response standard.

## 45.5. Redis Changes

Explain:

- Which Redis configs were commented.
- Which runtime imports were disabled.
- Which providers were disabled.
- Which Docker services were disabled.
- How Redis-free startup was verified.

## 45.6. Seed Information

Document:

- Development bootstrap email: tuphan694@gmail.com.
- Role: SUPER_ADMIN.
- Development-only provisioning procedure.
- Forced password change.
- Production bootstrap safeguards.

Do not print the stored password hash or expose secrets in the report.

## 45.7. Verification Results

Provide actual results for:

- Build.
- Lint.
- Type checking.
- Unit tests.
- Integration tests.
- E2E tests.
- Migrations.
- Seeders.
- API smoke tests.

Report test counts where available.

Do not fabricate successful tests.

## 45.8. Remaining Limitations

Clearly describe:

- Any unfinished functionality.
- Any untested conditions.
- Any intentional Phase 1 constraints.
- Any environment dependencies.
- Any frontend integration requirements.

If something cannot be verified, state exactly why.

---

# 46. FINAL EXECUTION INSTRUCTIONS

You are authorized to implement the complete Phase 1 backend described in this specification within the existing repository.

Proceed autonomously using the existing project conventions.

Do not ask unnecessary clarification questions when the repository and this specification provide enough information.

When a small architectural detail is unspecified:

1. Inspect the existing implementation.
2. Prefer the established pattern.
3. Choose the simplest maintainable solution.
4. Document the decision.
5. Continue implementation.

Do not introduce technologies merely because they are fashionable.

Do not introduce Redis.

Do not build microservices.

Do not add unrelated product features.

Do not replace the existing ORM without justification.

Do not sacrifice security for faster delivery.

Do not sacrifice data integrity for easier CRUD implementation.

Do not replace real functionality with mock responses.

Do not stop after implementing only authentication or database entities.

Complete every milestone, verify it, and proceed to the next.

When the implementation is complete, perform an independent code review and security review.

Fix all discovered critical and high-severity problems.

Run all available verification commands.

**PRIMARY BUSINESS PRIORITY: A robust, reliable, extensible Vocabulary Management backend.**

**PRIMARY SECURITY PRIORITY: Correct authentication, session management, and role-based authorization.**

**PRIMARY DATA PRIORITY: Stable Entry → Sense → Example relationships with strong constraints and transactional integrity.**

**PRIMARY QUALITY PRIORITY: Tested functionality, consistent APIs, professional validation, maintainable code, and truthful verification.**

The final backend must be suitable for real integration with the Phase 1 Admin Dashboard and provide a sustainable foundation for future English Learning Platform features.

**NOW BEGIN BY INSPECTING THE EXISTING NESTJS BOILERPLATE, READING THE REPOSITORY INSTRUCTIONS, DISCOVERING RELEVANT TOOLS/SKILLS, AND EXECUTING THE IMPLEMENTATION PLAN FROM START TO FINISH.**
