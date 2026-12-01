# Detailed Summary of Changes — December 1, 2026

This document lists all updates implemented across **Client Report**, **Division Contracts**, **Accounts Receivable**, **Billing & Dummy Invoice**, and **Notifications**, including exact formulas and every tooltip text added for end users.

---

## 1. Client Report (`/expense-tracker`)

### A. Logs Column & Activity / Change Logs Modal
- **Location**: `src/pages/ExpenseTracker.jsx`, `src/components/OrderLogsModal.jsx`, `src/utils/orderLogsService.js`
- **UI**: Added a **LOGS** column directly after **HEALTH SCORE** with a View icon button (`bx-show`).
- **Behavior**: Clicking the View icon opens the **Activity & Change Logs** modal for that order/row, showing **who** made each change, **what** changed (`Old → New` field diffs), and **when** (formatted local date & time).
- **Events Recorded**:
  - `Order Created`, `Order Draft Saved`, `Order Updated` (with field diffs for Plan, Status, Start Date, End Date, Employees, Amount)
  - `Health Score Changed` (`Old Score → New Score`)
  - `Invoice Schedule Created` (installment count, cadence, scheduled USD total)
  - `Invoice Uploaded` (Invoice Number, Invoice Date, Document, Status)
  - `Invoice Updated` / `Invoice Deleted`
  - `Payment Received` / `Payment Updated` (amount, currency, USD total, bank, payment date, TDS)
  - `Feedback Added` (feedback ID, submitter, average rating/score)
- **Filters**: Category pills (**All**, **Orders & Health**, **Schedules & Invoices**, **Payments**, **Feedback**) + text search.

### B. Feedback Count Column
- **Location**: `src/pages/ExpenseTracker.jsx`, `src/pages/CsFeedback.jsx`
- **Behavior**:
  - Added a **FEEDBACK** column displaying the count of submitted/received feedback entries matching that row's `clientName` and `division`.
  - Each count is hyperlinked (`target="_blank"`) to `/cs/feedback?company=<clientName>&division=<division>&status=Submitted`.
  - `CsFeedback.jsx` reads `company`, `division`, `status`, and `search` URL query parameters on load so the new tab opens pre-filtered to that client and division.

---

## 2. Division Contracts & Order Sync

- **Locations**: `src/utils/bankDetailsData.js`, `src/components/ContractModal.jsx`, `src/components/ContractConnectModal.jsx`, `src/pages/AddOrder.jsx`
- **Currency-Filtered Bill From & Receiving Bank Name**:
  - `getSupportedBillFromCompanies(currency)` and `getSupportedBanks(currency, billFrom)` filter dropdown options using `bankData` so only compatible entities and banks appear for the selected **Contract Currency** (e.g., `INR` → `MCHPL` / `ICICI`; `AED` → `MCHI`, `MCC`, `MR UK`, `MRC UAE`).
  - Changing **Contract Currency** or **Bill From** automatically switches invalid selections to the first valid option and updates **Bank Details link**.
- **Billing Start Date & Required Plan Start Date**:
  - Renamed **Billing Date** to **Billing Start Date**.
  - Added a mandatory **Plan Start Date** (`planStartDate`) field with required validation (`Plan Start Date is required`).
  - Selecting a Division Contract in `AddOrder.jsx` (`updateOrderFromSelectedContracts`) automatically updates the Order's **Plan Start Date** (`planStart`) from `primary.planStartDate`.
- **Invoice Remarks**:
  - Renamed **Remarks** to **Invoice Remarks** (`Appears on invoice & billing details`).

---

## 3. Invoice Duration Calculation & Remarks Prefill

- **Locations**: `src/components/AddScheduleModal.jsx`, `src/components/EditPaymentModal.jsx`, `src/components/BillingMessageModal.jsx`
- **Calculation Logic**:
  1. **End of Month Calculation** (`getEndOfMonthStr(dateStr)`):
     - Given an `Invoice By Date` (`YYYY-MM-DD`), the last day of that month is computed using `new Date(year, month, 0).getDate()` (zero-timezone-shift calculation, accurately handling 28, 29, 30, and 31-day months).
     - Example: `2026-10-29` → `2026-10-31`; `2026-02-15` → `2026-02-28`; `2024-02-10` → `2024-02-29`.
  2. **First Invoice vs. Subsequent Invoices**:
     - Checks `client_payments` in `localStorage` for existing invoices with the same `orderId`.
     - **If it is the first invoice of the order** (no existing invoices for that `orderId` AND first installment `termIndex === 1`):
       ```text
       Invoice Duration for {{Plan Start Date}} to {{End of Month for Invoice By Date}}
       ```
       *(Falls back to `Invoice By Date` if `Plan Start Date` is not set.)*
     - **For all subsequent invoices** (`termIndex > 1` or order already has existing invoices):
       ```text
       Invoice Duration for {{Invoice By Date}} to {{End of Month for Invoice By Date}}
       ```
- **Live Updates & Editing**:
  - Changing `Invoice By Date` in **Invoice Schedule Preview** automatically recalculates any non-customized `Invoice Duration for ...` remark.
  - **Edit Scheduled Payment** (`EditPaymentModal.jsx`) displays `payment.remarks` (and prefills it using the same formula if empty on legacy rows) so users can edit and save it.
  - **Billing Details & Dummy Invoice Preview** (`BillingMessageModal.jsx`):
    - **Description** shows the Division Contract's **Invoice Remarks** (`contract.remarks`).
    - **Period Subtext** shows the scheduled/edited **Remarks** (`Invoice Duration for ...`).
    - **Current Invoice** card and **Copy Message** include both **Remarks** and **Invoice Remarks**.

---

## 4. Add Payment — UTR Number

- **Location**: `src/pages/ClientPayments.jsx`
- Added **Enter UTR Number** (`utrNumber`) directly below **Change Currency** in the **Add Payment** / **Edit Payment** modal.
- Saved on payment records and pre-populated when editing existing payment records.
- **Tooltip**: *"Unique Transaction Reference: a unique bank or payment app code to track a money transfer."*

---

## 5. Notifications Management

### A. Invoice Notifications & Comments Modal (`src/components/InvoiceNotificationModal.jsx`, `src/utils/notificationService.js`)
- **Current Subscribed Recipients**: Collapsed by default (`isRecipientsExpanded = false`) with an expand/collapse chevron.
- **Add Participant Button & Modal**: Placed `+ Add Participant` on the right of the **Current Subscribed Recipients** header, opening a 3-step modal:
  1. **Role**: `CS`, `HR`, `Accounts`, `BD`
  2. **Select User**: Dropdown populated from users added in that corporate for the selected role (with `+ Enter custom user manually` option)
  3. **Notification Type** (multi-select): `All Invoice Notification`, `All Payment Notification`

### B. Edit Division — Collapsible Notification Section (`src/pages/EditDivision.jsx`)
- Added a collapsible **Notification** accordion (collapsed by default) with:
  - **Select User Type**: `HT`, `CS`, `BD`, `Account`
  - **Users in Account**: Lists users added under the selected role (`roles`, `invites`, and `billingSpocs` for `Account`)
  - **Email Notification (Multi-Select)**: `Invoice` and `Payment` checkboxes persisted per division.

---

## 6. Accounts Receivable — Quick Guide & All Tooltips (`/client-payments`)

- **Quick Guide (`? Quick Guide` button)**: Toggleable 4-step layman guide explaining:
  1. **Schedule Invoices** (*Add Schedule / + Add Row*)
  2. **Raise & Upload Invoice** (*Copy billing message, preview dummy invoice, upload PDF & invoice number*)
  3. **Record Payment & UTR** (*Payment date, bank, amount, UTR reference, TDS*)
  4. **Understand Statuses** (*To be raised, Payment pending, Partial, Received*)
- **Floating `ArTooltip` Component**: Uses `getBoundingClientRect()` with `position: fixed` so tooltips never clip inside scrollable tables or cards.

### Complete Tooltip Reference

#### KPI Summary Cards
| Card | Tooltip Text |
| :--- | :--- |
| **Total Billed** | Total USD value of invoices that have already been raised/sent to clients. |
| **Total Received** | Total USD money actually received from clients across all recorded payments. |
| **Total Overdue** | Total unpaid USD amount whose Due By Date has already passed. |
| **To Be Billed** | Scheduled USD amount where the invoice has not been raised/uploaded yet. |

#### Tabs
| Tab | Tooltip Text |
| :--- | :--- |
| **Billing and Payment** | Shows all scheduled and raised client invoices, amounts due, and current payment status. |
| **Payment Records** | A transaction-by-transaction log of every payment and TDS deduction received from clients. |

#### Billing and Payment Table Columns
| Column | Tooltip Text |
| :--- | :--- |
| **CLIENT NAME** | The corporate client company being billed. |
| **ORDER ID** | Unique ID of the client order linked to this invoice. Click to open order details. |
| **CS RESPONSIBLE** | Primary Customer Success owner managing this client account. |
| **BILLING COMPANY** | Internal entity or client billing entity name on the invoice. |
| **AMOUNT DUE $** | Base invoice amount converted into US Dollars (USD) before adjustments. |
| **AMOUNT DUE** | Original invoice amount in the client's contract currency. |
| **ADJUSTMENT AMOUNT** | Taxes (GST/VAT), discounts, or extra charges applied to the base amount. Click info icon for breakdown. |
| **CURRENCY** | Currency in which this invoice is billed (e.g., USD, EUR, INR, AED). |
| **INVOICE BY DATE** | Planned date by when the invoice should be raised and sent to the client. |
| **DUE BY DATE** | Final deadline by when the client is expected to pay this invoice. |
| **INVOICE DATE** | Actual date on which the invoice was officially raised/uploaded. |
| **INVOICE LINK** | Uploaded invoice PDF filename or document link. |
| **TOTAL PAID $** | Total USD amount already received against this invoice so far. |
| **DUE (AMOUNT)** | Remaining unpaid balance in USD still owed by the client. |
| **STATUS** | Current state: To be raised, Payment pending, Partial, or Received (plus overdue days if late). |
| **ACTIONS** | Manage/upload invoice, record payment, edit schedule details, or view notifications & comments. |

#### Payment Records Table Columns
| Column | Tooltip Text |
| :--- | :--- |
| **ENTRY DATE** | Date when this payment record was entered into the system. |
| **PAYMENT DATE** | Actual date on which the client transferred the money. |
| **RECEIVED BANK** | Bank account where the client's payment was received (or TDS deduction). |
| **INVOICE NUMBER** | Invoice number or document associated with this payment. |
| **ORDER ID** | Order ID linked to this payment. Click to open the order. |
| **INVOICE ID** | Internal schedule/invoice line ID for tracking. |
| **AMOUNT** | Amount received in the payment's original currency. |
| **CURRENCY** | Currency in which the client paid. |
| **AMOUNT IN USD** | Converted US Dollar value of this payment. |
| **REMARKS** | Notes about this payment (e.g., TDS/Withholding Tax or bank reference). Click pencil to edit. |
| **ACTION** | Request a change or deletion for this recorded payment. |

#### Manage Invoice Modal (`Upload Invoice` Tab)
| Field | Tooltip Text |
| :--- | :--- |
| **Invoice Number** | Official invoice number from your accounting system (e.g. INV-2026-001). |
| **Invoice Date** | The date printed on the raised invoice. |
| **Invoice Document** | Paste a document link/URL or let it auto-fill when you choose a PDF file. |
| **Choose File (PDF)** | Select the raised invoice PDF from your computer to attach. |

#### Add / Edit Payment Modal
| Field | Tooltip Text |
| :--- | :--- |
| **Payment Date** | The date the money was received in your bank account. |
| **Received Bank** | Which company bank account received this payment. |
| **Amount** | How much money the client paid in the invoice currency. |
| **Amount (USD)** | Automatic USD equivalent used to update your total received and balance due. |
| **Change Currency** | Click if the client paid in a different currency than the invoice currency. |
| **Enter UTR Number** | Unique Transaction Reference: a unique bank or payment app code to track a money transfer. |
| **TDS / Withholding tax Deducted** | Check this if the client deducted tax (TDS / Withholding Tax) before paying you. |
