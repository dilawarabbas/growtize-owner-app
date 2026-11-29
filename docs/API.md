# Growtize APIs used by the app

Everything is under `https://portal.growtize.com/api/v2`, and every call is authenticated. **The app codes against
Growtize's final contract: growtize-node `docs/contracts/GROWTIZE-PULSE-API.md`** (branch `feat/da-pulse-auth`; it lists
15 changes from the original request, e.g. 401 codes `TOKEN_EXPIRED` / `SIGN_IN_REQUIRED` / `BEARER_NOT_ALLOWED`,
change-password returning new tokens, no city on devices, fingerprint also on rejecting an approval). The original
request is growtize-node `docs/prompts/GROWTIZE-PULSE-APIS.md`. Status as of 29-11-2026:

- **Exists**: live in Growtize today. The app needs the bearer allowlist (§1) to call it.
- **Asked**: requested from Growtize, not built yet. The app shows "Not in Growtize yet" until it is live, and demo
  mode uses sample data.

| Area | Call | Status |
|---|---|---|
| Sign-in | `POST /auth/device/sign-in`, `/refresh`, `/sign-out`, `/key`, `/challenge`, `/confirm` | **Built** on `feat/da-pulse-auth`, not yet deployed (the blocker) |
| Sign-in | `GET /auth/me`, `POST /auth/change-password` | Exists (needs bearer) |
| Devices | `GET /auth/devices`, `DELETE /auth/devices/:id`, `POST /auth/devices/sign-out-others` | **Built** on `feat/da-pulse-auth` |
| Today | `GET /owner/today` | Asked §2 (built from `/home` and other existing services) |
| Approvals | `GET /owner/inbox` | Asked §2 |
| Approvals | `GET /approvals`, `POST /approvals/:id/approve\|reject` | Exists |
| Approvals | `GET /catalog/pricing/:id`, `POST /catalog/pricing/:id/apply\|discard` | Exists |
| Approvals | `GET /stock-repair`, `POST /stock-repair/:id/approve\|reject` | Exists |
| Orders | `GET /orders/:id`, `GET /orders/:id/courier-events`, `GET /orders/:id/courier-payment` | Exists |
| Numbers | `/reports/sales`, `/reports/sales/products`, `/reports/order-intel/*`, `/reports/ops-intel/staff`, `/reports/retention`, `/reports/realised-profit` (+ `/orders`) | Exists |
| Numbers | `/finance-reports/profit-and-loss`, `/finance-reports/cash-forecast`, `/finance-reports/cod-ageing`, `/stock/running-low` | Exists |
| Couriers | `GET /owner/couriers` | Asked §2 |
| Couriers | `/courier-tracking/analytics\|summary\|status`, `POST /courier-tracking/apply\|check`, `/settings/courier-choice/learning`, `/reports/ops-intel/couriers` | Exists |
| Couriers | `GET /owner/couriers/parcels` (last 30 days, every status) | Asked §3 |
| Couriers | grouped apply (`{ group }`) for groups over 200 | Asked §3 |
| Courier payments | `GET /owner/courier-payments`, `GET /:id`, `POST /:id/received` | Asked §4 (with the portal's cheque work) |
| Market | `GET /owner/market` (sales at stake) | Asked §2 |
| Market | `/reports/competitor-pricing`, `/sites`, `POST /matches/:id`, `POST /check`, `POST /catalog/pricing/from-prices` | Exists |
| Alerts | `GET /owner/alerts`, `POST /owner/alerts/read`, `GET\|PUT /owner/alert-rules`, `GET\|PUT /owner/notification-settings`, `POST\|DELETE /owner/push-tokens` | Asked §5 |
| Daily brief | `GET /owner/brief` | Asked §2 |
| Targets | `GET\|PUT /owner/targets` | Asked §6 |
