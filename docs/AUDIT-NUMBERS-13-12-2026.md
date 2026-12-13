# Pulse numbers audit, 13-12-2026

App main `7deb8d2` (1.0.4) checked against growtize-node main `8fbd6365` (server code, not only the contract).
Six areas: Today and Brief, Approvals, Numbers, Couriers and orders, Market and settings, Money.

Severity: **A** = wrong number, wrong action or crash · **B** = misleading label or count · **C** = small, demo or type only.

## 1. App fixes (go in 1.0.5)

### Approvals
| # | Sev | What is wrong | Fix |
|---|-----|---------------|-----|
| AP1 | A | Campaign card: Approve or Reject crashes the screen (no `campaign` in labels, tones, reject reasons). Nothing is sent: the crash is in the confirm sheet. | Add `campaign` everywhere a kind is listed. |
| AP2 | A | A campaign would be approved through the refund/discount route with its own id. | Campaigns go through `POST /owner/inbox/decide`; every source by `it.source`, never a fall-through. |
| AP3 | A | Campaign audience shown as "Rs 1,240". | Unit `people`: "1,240 people". |
| AP4 | B | Campaign send time shown as raw UTC ISO. | dd-mm-yyyy hh:mm, Pakistan time. |
| AP5 | B | Header and "All" chip leave out campaigns, so they disagree with the badge and Today. | `campaign` in the counted kinds; a Campaigns chip. |
| AP6 | B | No way to see a campaign before approving. | Show subject and audience from `GET /marketing/:store/campaigns/:id`. |
| AP7 | B | Reject note: server wants 3–300 characters, app allows 1–400; a refused note closes the sheet and is lost. | 3–300 (stock repair up to 300); keep the sheet open on that error. |
| AP8 | B | Stock repair: "Booked as add/remove" from the value sign, and "Value at cost (Rs X each)" can be wrong. | Direction from the quantities; drop the per-unit cost from the label. |
| AP9 | C | Stock card "Rs 0" for investigate-only; price batch average covers only the first 200 sizes; price-draft "no sales" note; footnote says reject always needs a fingerprint; demo ids and shapes. | Wording and demo. |

### Today and Brief
| # | Sev | What is wrong | Fix |
|---|-----|---------------|-----|
| TD1 | A | Cash total adds the LogiPay balance even when the wallet account is already a pay-from row (counted twice), and a null wallet balance counts as Rs 0. Same on Money › Cash. | Add the wallet only when it is not already a row; null = "not read yet", left out of the total. |
| TD2 | B | Couriers card says "last 30 days"; the server sends this month. | "this month". |
| TD3 | B | "Behind pace" every morning: pace is the end-of-today target. | Pace up to now, or say "today's end-of-day pace". |
| TD4 | B | "bills due this week" (supplier bills, next 7 days) next to "Rs X due" (all dues, Mon–Sun). | "supplier bills, next 7 days". |
| TD5 | B | Brief: "N approvals waiting" counts only refund/discount requests; Today counts every card. "You approved" includes staff decisions. "Nothing else needs attention" ignores failed deliveries and e-mails waiting. | Labels; show failed deliveries and e-mails. |
| TD6 | C | Demo: 16 hours not 24, decimal percentages and hours; "86.0%" and "3.0 h". | Demo and formatting. |

### Numbers
| # | Sev | What is wrong | Fix |
|---|-----|---------------|-----|
| NU1 | A | Cash › Coming in this week counts courier money twice (expected payments + COD that includes the same orders). | Read the forecast's own lines. |
| NU2 | A | Drill opened from "Where we lose money": "All" shows only losing orders. | `losing` picks the first chip only. |
| NU3 | B | Profit text leaves out wallet charges, payment fees and points (#232); orders left out for a missing cost are not mentioned; no warning when no shipment cost is set. | Text, left-out count, warning. |
| NU4 | B | Sales "Today" compares this morning with all of last week's day (shows −70% every morning). | Use the Today screen's so-far comparison. |
| NU5 | B | Funnel marks parcels still with the courier, and COD not paid out yet, as red losses. | Only real losses red; in progress grey. |
| NU6 | B | "Cost per return" divides by returned + lost; "Cancelled" includes fake/blacklist/not responding; channel shares include cancelled; "median" is not a median; "below minimum" counts what is on order; "this week" means two windows. | Labels. |
| NU7 | C | Types and demo miss `paymentFees`, `pointsCost`, `courier_payment` lines. | Types and demo. |

### Couriers and orders
| # | Sev | What is wrong | Fix |
|---|-----|---------------|-----|
| CO1 | A | Payment detail: orders sharing one parcel each show a false "paid more". | Compare per parcel (tracking). |
| CO2 | A | Apply outcomes with a store picked: the count is that store's, applying closes every store's. | Load groups for all stores and say so (until the server takes a store). |
| CO3 | B | Part payment (#209): order screen shows no "Paid ahead / Courier collects"; payment detail "total" is now what the courier collects. | Show paid ahead; relabel. |
| CO4 | B | Order status: a refunded delivered order shows "Returned"; a courier return with the refund paid shows "Delivered". Returned to shipper not yet received reads as done. | Use `returnedByCourier` and `returnReceived`. |
| CO5 | B | Today's "payments to confirm" (expected only) ≠ Payments tab (expected + disputed); "Expected Rs X from N" leaves out payments with no amount; tiles open lists over a different window. | One rule; say how many give no amount; open lists with the same window. |
| CO6 | C | "Unknown" includes parcels still with the courier; "Rs 0.00 m"; demo has no part-paid or shared parcel. | Labels and demo. |

### Market, alerts, targets
| # | Sev | What is wrong | Fix |
|---|-----|---------------|-----|
| MK1 | A | Flags swapped in meaning: `below_floor` = we sell below full cost (a loss) shows amber; `below_cost` = a competitor is under our cost shows red. | Relabel and reorder. |
| MK2 | B | "Floor" is the full cost now, not a margin you set; the below-floor warning can no longer happen. | Wording; remove the dead warning. |
| MK3 | B | Offers that the lowest/median ignore are not marked; "based on matches not checked" never shown. | "not counted" mark; basis note. |
| MK4 | B | WhatsApp alerts offered, but the server has not sent them since 09-12. | "Not sent at the moment". |
| MK5 | C | "Read every morning at 06:00" (it is about once a day); demo floor rule; targets with paisa rounded on save. | Wording, demo, keep paisa. |

### Money
| # | Sev | What is wrong | Fix |
|---|-----|---------------|-----|
| MO1 | A | Purchasing records a purchase without a bill (as Growtize designed for the phone), with no warning when unpaid bills exist. | Show the unpaid bills and say "pay these on the website"; record here only for no bill. |
| MO2 | A | Money out of the wallet: "Book it" on payments sent from Growtize always fails. | Book only payments made in the wallet itself. |
| MO3 | A | Book it / Send money offer "Suppliers payable", which leaves the bills unpaid. | Leave that account out; vendors on the website. |
| MO4 | B | Meters (Electricity with several meters) ignored; choice descriptions hidden. | Which meter?, `refId`, its own usual amount. |
| MO5 | B | Cash count asked after 1 day (server: 3); count preview compares with the wrong book figure; wallet difference banner opens the wrong list; null difference shows "Matches the books". | Rules and wording. |
| MO6 | C | "To book" badge wording; supplier-bill and salary help text; payout ids typed as text; amount above the book balance blocks instead of warns. | Wording, types. |

## 2. Growtize fixes (server; the app cannot correct these)

1. Today, all stores: the month target sums only stores with a target but is compared with every store's sales.
2. Parcels `cod.amount` is the full order total; every other reader uses what the courier collects (`codDue`). Parcel "paid" is only the courier's word, not paid in the books (#228 early-paid parcels show "not paid").
3. Apply outcomes: groups are per store, applying covers every store.
4. Market: no marketing share or labour on the row, so the app's per-size profit is overstated. The `selling_below_cost` and `competitor_below_floor` alerts fire on each other's condition. Market suggested price can be under the nightly floor.
5. Owner Send money / Book it cannot pick a vendor or bills (`supplierId`/`billIds`), so supplier payments from the phone leave bills unpaid.
6. Approvals `totalAmount` adds refunds to price margin changes and signed stock value changes. Campaign drafts past the first 200 are never offered. Stock cards cannot tell "investigate" from Rs 0.
7. Small: cost per return needs a returned-only count; sources need the stopped amount; same-weekday comparison counts last week's whole current hour; COD owed and analytics name couriers differently.

## 3. Checked and correct

Money format (decimal rupee text), Pakistan days, every report's percentages (0–100), sales and month sales, operations queues, COD owed after part payments, courier payment overdue rule and Mark received, alerts and notification settings, targets, devices, dues buckets, advances, owner loans, expenses, money issues, close the month, Payments to OK, send money and PIN, price batch and stock repair routes and fingerprints. Full lists in the session audit notes.

## 4. Status in 1.0.5 (branch fix/numbers-audit)

Fixed, with tests where there is logic: AP1–AP5, AP7, AP8 and the AP9 footnote; TD1, TD2, TD3, TD4 and the TD5 labels; NU1, NU2, NU4; CO1, CO2, CO3, CO4; MK1, MK2 and the MK4/MK5 wording; MO1, MO2, MO3 (help text: the account itself is still offered, see server item 5), MO5. Demo data now follows the same rules (campaign card counted on Today, market floor = full cost, cash forecast has money coming in).

Not done yet: AP6 (campaign detail view, optional), TD5 failed deliveries and e-mails on the Brief, TD6, NU3, NU5, NU6, NU7, CO5, CO6, MK3, MO4 (meters: needs `refId`), MO6, the rest of AP9. None of these shows a wrong amount; they are wording, colour or a missing line.

Checked on a Pixel 8 in demo mode (nothing sent to live Growtize): Today, Approvals (campaign card and its approve sheet, approved in demo), Money › Cash position, I paid something › Product purchases, Market, Numbers › Sales Today and Numbers › Cash.

## 5. Status after the remaining items (branch fix/audit-remaining)

Fixed, with tests where there is logic:

- **AP6**: the approve sheet for a campaign reads `GET /marketing/:store/campaigns/:id` (§9.2) and shows subject, preview line, template, audience and anything that stops it.
- **AP9**: a stock card with 0 reads "value not set" (Growtize sends 0 for "only to investigate" too); a price batch's average says "first N sizes" when the lines loaded are fewer than the batch. The footnote stays: every decision goes through `/owner/inbox/decide`, which always asks for a fingerprint.
- **TD5**: the Brief lists failed deliveries to call and customer e-mails waiting past the reply target (`failedDeliveries`, `emailsWaiting` from the owner summary).
- **TD6**: whole hours show as "3 h", Today's courier rates as whole percentages (Growtize sends whole numbers); demo has 24 hours and whole numbers.
- **NU3**: the finished-orders note names payment fees and points, says how many orders are left out for a missing cost, and warns when no shipment cost is set.
- **NU5**: the funnel turns red only on real losses (cancelled, came back, lost…); orders still being worked, with the courier or not paid out yet stay grey.
- **NU6**: "Stopped" (cancelled, fake, no answer…), "typical" for the averaged medians, "Cost per parcel back" (returned or lost), channel mix says cancelled orders are included, stock card says how many are already on order.
- **NU7**: profit types carry `paymentFees`, `withholding`, `pointsCost`; `paymentFeesKept: true`; demo funnel has drop causes.
- **CO5**: Today says "N payments expected" (Payments' "To confirm" is expected + disputed); Payments says how many gave no amount; the parcel list covers the same 90 days as the "With the courier now" counts.
- **CO6**: "Still out or unknown" in the outcome legend; COD owed by courier in short rupees, not "Rs 0.00 m"; demo has a part-paid order (OK-20431) and a shared parcel.
- **MK3**: each offer the lowest and median leave out says why (Growtize's rule: in stock, known pack in our unit, the basis's matches, one size per shop); a note when the figures rest on matches nobody has checked.
- **MO4**: I paid something lists meters (`refs`, migration 545) under "Which meter?", with each meter's usual amount and description, and sends `refId`; account descriptions show too.
- **MO6**: an amount above the book balance warns instead of blocking (Growtize accepts it) in I paid something, expenses, advances, dues and loans; the wallet badge reads "Not linked yet"; supplier-bill and salary help text says where they are paid; payout ids typed as numbers.

Checked on the Pixel 8 in demo mode (nothing sent to live Growtize): Today, Brief, Numbers (Sales, Profit, Operations), Couriers (Overview, Payments, a payment's orders), the part-paid order, Market size, I paid something (Electricity meters, low-balance warning) and the campaign approve sheet (closed without approving).

## 6. Growtize fixes live, and the app follows them (13-12-2026)

All seven server items in §2 are fixed and live on Growtize (growtize-node PR #242, merge 8e878532, deployed 13-12-2026 19:27 PKT). Checked in the code; the new vendor-bills route answers on live. The app now follows them:

1. Today's target bar and pace compare the target with `month.targetSales` (the stores with a target) and say so when that is not every store's sales.
2. Parcels show what the courier collects (`cod.amount` = total − paid ahead) and "paid in the books" (`cod.paidInBooks`); the order fallback takes paid ahead off too.
3. Apply outcomes shows the picked store's groups and sends `storeId`, so only that store's parcels close.
4. Market shows Growtize's profit after marketing, the marketing share, labour in "Other", and the lowest price nightly pricing keeps; Today's "priced below our cost" is our own sizes under cost.
5. Send money and Book it can pay a vendor's bills: pick the vendor, tick bills (none ticked: oldest first). Never an account and a vendor together.
6. Approvals and Today show the rupees asked for only (`totalAmount`); a stock card to investigate has no amount ("value not set").
7. No app change needed (reports, same-weekday comparison and courier names are Growtize's).
