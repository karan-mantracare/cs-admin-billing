# Tooltips Reference — Dec 01, 2026

A complete reference of all tooltips implemented across **Add Order** and **Client Payments**.

---

## 1. Add Order (`src/pages/AddOrder.jsx`)

### Plan & Schedule
| Field | Tooltip |
| :--- | :--- |
| **Plan** | EAP plan defining the products, activities, and webinars assigned to this client. Managed under Corporate > Plans. |
| **Program Code** | Unique invite code employees use to access the program. |
| **Plan Start** | Start date when the plan becomes active for employees. |
| **Plan End** | Expiration date when the plan ends. |
| **Amount (USD)** | Contract value in USD. Linking a division contract auto-fills the total USD value here. |
| **Country Code** | Client's country. |
| **Provider Cost Level** | Expert tier assigned to the client based on contract profitability. |
| **Overall session limits** | Triggers a billing notification for extra sessions once reached. Leave blank for unlimited. |
| **Check Sessions** | If checked, the total sessions used will be monitored and a notification will appear in the payment summary if the limit is exceeded. |
| **No of Employees** | Maximum number of employees allowed to access the program. |

### Contract Details
| Field | Tooltip |
| :--- | :--- |
| **Contract Details** | Division contracts added on the division page. |
| **Division Contracts & Commercial Value** | Commercial contracts are created and maintained at the Division level. Select which contracts belong to this order. The total order value adds up automatically. |
| **Select Contracts (Multi-Select)** | Select the contracts added in Division Contracts for this order. |
| **Documents** | Upload or select the documents applicable for this order. |

### Details
| Field | Tooltip |
| :--- | :--- |
| **Details** | Any details related to this order. |
| **Description** | Order details for internal reference only. |
| **Domains** | Only entered email domains can access the program. Separate multiple domains with a comma (","). |

### Optional Add-ons
| Field | Tooltip |
| :--- | :--- |
| **Optional Add-ons** | Any other special add-ons for this order. |
| **Coupons** | Coupon codes employees can use for add-on services; selected codes are auto-applied. |
| **Corporate Wallet** | Allow employees to use a pre-funded corporate wallet balance for sessions. |
| **Limited Session Model** | Configure a product and form link for session requests. Only completed rows are saved on order creation. |

### App Configuration
| Field | Tooltip |
| :--- | :--- |
| **TRACKERS** | Trackers allowed for this order. |
| **MONETIZATION** | Select options that you want the employee to see. |
| **Customized Tiles (only these will be visible to the user)** | Select the tiles that will be visible to the user. |

### Access & Security
| Field | Tooltip |
| :--- | :--- |
| **Employee list restriction** | Only the employees added in the Invite list can access the program. |
| **Auto invite** | Users signing up with a matching domain or invite list see an option to join the program. |
| **Enforce OTP verification** | Shows a banner at the top to activate MFA. |
| **Sign up verification** | Require OTP verification of email/phone when employees sign up with this order's code. |
| **Enrollment fields** | Selected fields will be required when users sign up for the program. |
| **Connect Forms** | Connect intake or consent forms from EHR Forms to this order. |
| **Select Form** | The fields in this form will be used as filters in the dashboard. |

---

## 2. Client Payments (`src/pages/ClientPayments.jsx`)

### Tabs & Table Headers
| Field | Tooltip |
| :--- | :--- |
| **Client Invoices Tab** | Shows all scheduled and raised client invoices, amounts due, and current payment status. |
| **Payment History Tab** | A transaction-by-transaction log of every payment and TDS deduction received from clients. |
| **CLIENT NAME** | The corporate client company being billed. |
| **ORDER ID** | Unique ID of the client order linked to this invoice. Click to open order details. |
| **INVOICE BY DATE** | Planned date by when the invoice should be raised and sent to the client. |
| **DUE BY DATE** | Final deadline by when the client is expected to pay this invoice. |
| **INVOICE DATE** | Actual date on which the invoice was officially raised/uploaded. |
| **INVOICE LINK** | Uploaded invoice PDF filename or document link. |
| **TOTAL PAID $** | Total USD amount already received against this invoice so far. |
| **DUE (AMOUNT)** | Remaining unpaid balance in USD still owed by the client. |
| **STATUS** | Current state: To be raised, Payment pending, Partial, or Received (plus overdue days if late). |
| **ACTIONS** | Manage/upload invoice, record payment, edit schedule details, or view notifications & comments. |

### Payment History Columns
| Field | Tooltip |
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

### Modals (Invoice Upload & Record Payment)
| Field | Tooltip |
| :--- | :--- |
| **Invoice Number** | Official invoice number from your accounting system (e.g. INV-2026-001). |
| **Invoice Date** | The date printed on the raised invoice. |
| **Invoice Link** | Paste a document link/URL or let it auto-fill when you choose a PDF file. |
| **Attach Invoice PDF** | Select the raised invoice PDF from your computer to attach. |
| **Payment Date** | The date the money was received in your bank account. |
| **Received Bank** | Which company bank account received this payment. |
| **Amount Received** | How much money the client paid in the invoice currency. |
| **Amount in USD** | Automatic USD equivalent used to update your total received and balance due. |
| **Different Currency Toggle** | Click if the client paid in a different currency than the invoice currency. |
| **UTR Number** | Unique Transaction Reference: a unique bank or payment app code to track a money transfer. |
| **TDS / Withholding Tax** | Check this if the client deducted tax (TDS / Withholding Tax) before paying you. |
