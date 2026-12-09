# Growtize APIs used by the app

Everything is under `https://portal.growtize.com/api/v2`, and every call is authenticated. **The app codes against
Growtize's final contract: growtize-node `docs/contracts/GROWTIZE-PULSE-API.md`** (on growtize-node `main`; it lists
31 changes from the original request, e.g. 401 codes `TOKEN_EXPIRED` / `SIGN_IN_REQUIRED` / `BEARER_NOT_ALLOWED`,
change-password returning new tokens, no city on devices, fingerprint also on rejecting an approval). The original
request is growtize-node `docs/prompts/GROWTIZE-PULSE-APIS.md`. Status as of 29-11-2026:

- **Merged**: in Growtize `main`; live once the owner deploys. Until then the app shows "Not in Growtize yet", and demo
  mode uses sample data.
- **Existing**: routes the portal already uses, opened to the phone's bearer token by section 1.

| Area | Call | Status |
|---|---|---|
| Sign-in, step-up, devices (§1) | `POST /auth/device/sign-in`, `/refresh`, `/sign-out`, `/key`, `/challenge`, `/confirm`; `GET /auth/devices`, `DELETE /auth/devices/:id`, `POST /auth/devices/sign-out-others`; `GET /auth/me`, `POST /auth/change-password` | **Merged** (growtize-node#51) |
| Today, inbox, brief (§2) | `GET /owner/today`, `GET /owner/inbox`, `GET /owner/brief` | **Merged** (growtize-node#53) |
| Couriers, market (§2) | `GET /owner/couriers`, `GET /owner/market`, `GET /owner/market/:catalogItemId` | **Merged** (growtize-node#53) |
| Parcels (§3) | `GET /owner/couriers/parcels` (+ `.csv`), grouped `POST /courier-tracking/apply` | **Merged** (growtize-node#53) |
| Courier payments (§4) | `GET /owner/courier-payments`, `GET /owner/courier-payments/:id`, `POST /owner/courier-payments/:id/received` | **Merged** (growtize-node#53) |
| Alerts and push (§5) | `GET /owner/alerts`, `POST /owner/alerts/read`, `GET\|PUT /owner/alert-rules`, `GET\|PUT /owner/notification-settings`, `POST\|DELETE /owner/push-tokens` | **Merged** (growtize-node#53) |
| Targets (§6) | `GET\|PUT /owner/targets` | **Merged** (growtize-node#53) |
| Approvals | `GET /approvals`, `GET /approvals/:id`, `POST /approvals/:id/approve\|reject` | Existing (`GET /approvals/:id` merged) |
| Price batches | `GET /catalog/pricing/:id`, `POST /catalog/pricing/:id/apply\|undo\|discard`, `POST /catalog/pricing/from-prices` | Existing |
| Stock repair | `GET /stock-repair`, `GET /stock-repair/:id`, `POST /stock-repair/:id/approve\|reject` | Existing (`GET /stock-repair/:id` merged) |
| Orders | `GET /orders/:id`, `GET /orders/:id/courier-events`, `GET /orders/:id/courier-payment` | Existing |
| Numbers | `/reports/sales`, `/reports/sales/products`, `/reports/order-intel/*`, `/reports/ops-intel/staff\|couriers`, `/reports/retention`, `/reports/realised-profit` (+ `/orders`), `/finance-reports/profit-and-loss\|cash-forecast\|cod-ageing`, `/stock/running-low` | Existing |
| Courier tracking | `/courier-tracking/analytics\|summary\|status`, `POST /courier-tracking/check`, `/settings/courier-choice/learning` | Existing |
| Competitor pricing | `/reports/competitor-pricing`, `/sites`, `POST /matches/:id`, `POST /check` | Existing |
| Money (§8: cash and wallet, owner loans, expenses, salary advances, money to-do, money issues, month close, dues, cash count) | `GET /owner/money/cash\|loans\|expenses\|advances\|todo\|issues\|issues/:id\|months/:m\|dues\|cash-count`, `POST /owner/money/loans\|expenses\|advances\|cash-count`, `POST /owner/money/issues/:id/answer\|ask\|dismiss`, `POST /owner/money/months/:m/close\|reopen`, `POST /owner/money/dues/:id/pay`, `PUT /owner/money/advances/:id/salary` | **Merged** (growtize-node#188, 41f5de08) |

Push notifications: Growtize sends through FCM HTTP v1 with the service account named by `GZ_FCM_CREDENTIALS_FILE` on the
server (never in this repo); only FCM tokens get pushes. `GET /health` shows the push state.

**Money (§8).** The Money screens (`src/app/money/`) call `/owner/money/*` (owner only). The types in
`src/api/money.ts` copy Growtize's code at 41f5de08 where it differs from §8's prose (lenders carry `person`;
answer/ask/dismiss/close/reopen answer only `{version}`; dues pay answers `{entryId, version}`). Loans, expenses,
advances and dues pay send one `key` per tap; the posts marked **F** ask for the fingerprint. Supplier bills (id < 0) are
paid in the portal. Growtize checks a loan's issue and an expense's receipt before posting; a failure after the posting
answers with `warning` (`issueFixed: false` / `documentId: null`), which the app shows (change 42, growtize-node#190).
The app does not send receipts yet (no photo picker in this build); attach them in the portal.
