# Product Feature Matrix

Status per module. **Honest:** nothing claimed GA without tests. See `docs/PRODUCTION_READINESS_AUDIT.md`.

| Module                          | Status              | CRUD/List/Search/Filter/Sort/Page | Perms/Tenant | Notes                                                                                                                             |
| ------------------------------- | ------------------- | --------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                       | Beta                | read                              | ✓            | real DB queries; not real-time guarantee                                                                                          |
| CRM                             | Beta                | ✓                                 | ✓            | companies/contacts/deals API + UI                                                                                                 |
| Sales                           | Beta                | ✓                                 | ✓            | kanban; not accounting                                                                                                            |
| Projects                        | Beta                | ✓                                 | ✓            | tasks, kanban                                                                                                                     |
| Tasks                           | Beta                | ✓                                 | ✓            |                                                                                                                                   |
| Documents                       | Beta                | ✓ + upload                        | ✓            | storage; signed URLs                                                                                                              |
| Writer/Spreadsheet/Presentation | Beta                | ✓                                 | ✓            | office; sandboxed formula engine; not MS-Office-certified                                                                         |
| HR                              | Beta                | ✓                                 | ✓            | employees; not payroll-certified                                                                                                  |
| Finance ("Finance Lite")        | Beta                | invoices/expenses + export        | ✓            | **decimal-safe; NOT certified accounting/tax**                                                                                    |
| Support                         | Beta                | tickets                           | ✓            | tickets + persisted conversation replies                                                                                          |
| Legal                           | Beta                | contracts                         | ✓            | not legal advice                                                                                                                  |
| IT Assets                       | Beta                | assets                            | ✓            |                                                                                                                                   |
| Marketing                       | Beta                | campaigns                         | ✓            | no external sending guarantee                                                                                                     |
| Chat                            | Beta                | ✓                                 | ✓            | optional realtime                                                                                                                 |
| Calendar                        | Beta                | events                            | ✓            |                                                                                                                                   |
| Knowledge Base                  | Beta                | pages                             | ✓            |                                                                                                                                   |
| Analytics                       | Beta                | derived                           | ✓            |                                                                                                                                   |
| Automation                      | Beta                | rules                             | ✓            | DB jobs; limited                                                                                                                  |
| **AI Assistant**                | **Beta / Disabled** | —                                 | ✓            | **real provider OR honest disabled; never fake; read-only tools + governance + quota; deterministic analytics separate**          |
| Inbox/Email                     | Beta                | ✓                                 | ✓            | provider-dependent delivery                                                                                                       |
| Admin/Settings                  | Beta                | ✓                                 | admin        | team/RBAC/API keys/audit/billing                                                                                                  |
| Billing                         | Beta                | ✓                                 | admin        | **server plans; lifecycle; gating; idempotent webhooks; payment provider must be configured; no card storage; not certified tax** |
| API keys/Webhooks               | Beta                | ✓                                 | ✓            | hashed; rate limited; webhook signature                                                                                           |

## Not implemented / disabled (honest)

No fake features. AI disabled without provider. Billing checkout disabled without payment keys. Realtime optional. SSO depends on IdP config.
