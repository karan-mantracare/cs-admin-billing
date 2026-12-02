import { getEhrForms, saveEhrForms } from './ehrFormsData';

const SEED_FLAG = 'demo_ai_seed_v1';

export const DEMO_CLIENT = {
  id: 900001,
  name: 'Comp Demo AI Entry',
  companyName: 'Comp Demo AI Entry',
  status: 'Active',
  accountManager: 'Demo AI Entry',
  csResponsible: 'Demo AI Entry',
  country: 'India',
  email: 'demo@mantracare.com',
  remarks: 'Demo AI Entry',
  divisions: [
    {
      id: 900002,
      name: 'Div Demo AI Entry',
      divisionName: 'Div Demo AI Entry',
      status: 'Active',
      remarks: 'Demo AI Entry'
    }
  ]
};

export const DEMO_CONTRACT = {
  id: 'cont-demo-ai-1',
  divisionId: '900002',
  orderId: '900003',
  contractName: 'Cont Demo AI Entry',
  name: 'Cont Demo AI Entry',
  clientName: 'Comp Demo AI Entry',
  divisionName: 'Div Demo AI Entry',
  currency: 'USD',
  contractValue: 1200,
  amountInUSD: 1200,
  billFrom: 'MantraCare Inc',
  receivingBank: 'Mercury Bank',
  planStartDate: '2026-12-01',
  billingStartDate: '2026-12-01',
  billingFrequency: 'Monthly',
  invoiceRemarks: 'Demo AI Entry',
  remarks: 'Demo AI Entry',
  status: 'Active'
};

export const DEMO_ORDER = {
  id: '900003',
  clientId: 900001,
  clientName: 'Comp Demo AI Entry',
  divisionId: '900002',
  divisionName: 'Div Demo AI Entry',
  orderName: 'Div Demo AI Entry | 2026-12-01 - Basic EAP',
  plan: 'Basic EAP',
  programCode: 'DEMO-AI-2026',
  planStart: '2026-12-01',
  planEnd: '2027-11-30',
  amount: '1200.00',
  employees: '100',
  countryCode: 'India',
  providerCostLevel: 'Standard',
  status: 'Active',
  description: 'Demo AI Entry',
  remarks: 'Demo AI Entry',
  csResponsible: 'Demo AI Entry',
  contractDetails: {
    sessionLimits: '100',
    checkSessions: true,
    contracts: [DEMO_CONTRACT],
    remarks: 'Demo AI Entry',
    documents: [],
    v2Documents: []
  },
  billingDetails: {
    currency: 'USD',
    amountInUSD: '1200.00',
    remarks: 'Demo AI Entry'
  }
};

export const DEMO_EVENTS = [
  {
    id: 900004,
    date: '2026-12-05',
    time: '11:00 AM',
    title: 'Demo AI Entry',
    eventName: 'Demo AI Entry',
    category: 'Webinar',
    sessionType: 'webinar',
    clientName: 'Comp Demo AI Entry',
    client: 'Comp Demo AI Entry',
    divisionName: 'Div Demo AI Entry',
    division: 'Div Demo AI Entry',
    orderId: '900003',
    createdBy: 'Demo AI Entry',
    status: 'approved',
    comment: 'Demo AI Entry',
    remarks: 'Demo AI Entry',
    participants: 25
  },
  {
    id: 900005,
    date: '2026-12-10',
    time: '03:00 PM',
    title: 'Demo AI Entry',
    eventName: 'Demo AI Entry',
    category: 'Cadence',
    sessionType: 'cadence',
    clientName: 'Comp Demo AI Entry',
    client: 'Comp Demo AI Entry',
    divisionName: 'Div Demo AI Entry',
    division: 'Div Demo AI Entry',
    orderId: '900003',
    createdBy: 'Demo AI Entry',
    status: 'completed',
    comment: 'Demo AI Entry',
    remarks: 'Demo AI Entry',
    participants: 5
  }
];

export const DEMO_EXPENSE = {
  id: 900006,
  date: '2026-12-02',
  clientName: 'Comp Demo AI Entry',
  corporate: 'Comp Demo AI Entry',
  divisionName: 'Div Demo AI Entry',
  division: 'Div Demo AI Entry',
  orderId: '900003',
  expenseType: 'Demo AI Entry',
  details: 'Demo AI Entry',
  remarks: 'Demo AI Entry',
  amount: 150,
  status: 'Approved',
  addedBy: 'Demo AI Entry',
  logs: [
    {
      date: '2026-12-02',
      description: 'Demo AI Entry',
      user: 'Demo AI Entry',
      status: 'Approved'
    }
  ]
};

const DEMO_INVOICE = {
  id: 'INV-DEMO-AI-001',
  clientName: 'Comp Demo AI Entry',
  divisionName: 'Div Demo AI Entry',
  orderId: '900003',
  contractId: 'cont-demo-ai-1',
  contractName: 'Cont Demo AI Entry',
  csResponsible: 'Demo AI Entry',
  invoiceNumber: 'INV-DEMO-001',
  invoiceByDate: '2026-12-01',
  dueByDate: '2026-12-15',
  invoiceDate: '2026-12-01',
  currency: 'USD',
  amountDue: 1200,
  amountDueUsd: 1200,
  totalPaid: 500,
  dueAmount: 700,
  status: 'Partial',
  remarks: 'Demo AI Entry',
  invoiceRemarks: 'Demo AI Entry',
  billFrom: 'MantraCare Inc',
  receivingBank: 'Mercury Bank'
};

const DEMO_PAYMENT_RECORD = {
  id: 'rec-demo-ai-1',
  entryDate: '2026-12-02',
  paymentDate: '2026-12-02',
  receivedBank: 'Mercury Bank',
  invoiceNumber: 'INV-DEMO-001',
  orderId: '900003',
  paymentId: 'INV-DEMO-AI-001',
  amount: 500,
  currency: 'USD',
  amountInUSD: 500,
  remarks: 'Demo AI Entry'
};

const DEMO_CADENCE = {
  id: 'cad-demo-ai-1',
  clientName: 'Comp Demo AI Entry',
  divisionName: 'Div Demo AI Entry',
  orderId: '900003',
  cadenceDate: '2026-12-02',
  cadenceType: 'Monthly Review',
  status: 'Completed',
  csResponsible: 'Demo AI Entry',
  notes: 'Demo AI Entry',
  remarks: 'Demo AI Entry'
};

const DEMO_FEEDBACK = {
  id: 'fb-demo-ai-1',
  clientName: 'Comp Demo AI Entry',
  divisionName: 'Div Demo AI Entry',
  orderId: '900003',
  submittedBy: 'Demo AI Entry',
  rating: 5,
  overallScore: 5,
  comments: 'Demo AI Entry',
  remarks: 'Demo AI Entry',
  date: '2026-12-02'
};

const DEMO_ORDER_LOG = {
  id: 'log-demo-ai-1',
  orderId: '900003',
  clientName: 'Comp Demo AI Entry',
  divisionName: 'Div Demo AI Entry',
  category: 'orders',
  action: 'Order Created',
  summary: 'Demo AI Entry',
  changedBy: 'Demo AI Entry',
  userRole: 'CS Responsible',
  timestamp: '2026-12-02T10:00:00.000Z',
  changes: [{ field: 'Remarks', from: '—', to: 'Demo AI Entry' }]
};

function prependIfMissing(storageKey, items, matchFn) {
  try {
    const raw = localStorage.getItem(storageKey);
    const existing = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(existing) ? existing : [];
    const toAdd = items.filter(item => !list.some(e => matchFn(e, item)));
    if (toAdd.length > 0 || !raw) {
      localStorage.setItem(storageKey, JSON.stringify([...toAdd, ...list]));
    }
  } catch {
    // ignore storage errors
  }
}

export function ensureDemoEntries() {
  try {
    if (localStorage.getItem(SEED_FLAG)) return;

    prependIfMissing('cs-admin-clients', [DEMO_CLIENT], (e) => e?.id === DEMO_CLIENT.id || e?.name === DEMO_CLIENT.name);
    prependIfMissing('division_contracts', [DEMO_CONTRACT], (e) => e?.id === DEMO_CONTRACT.id || e?.contractName === DEMO_CONTRACT.contractName);
    prependIfMissing('division_orders', [DEMO_ORDER], (e) => String(e?.id) === String(DEMO_ORDER.id));
    prependIfMissing('cs-admin-events', DEMO_EVENTS, (e, item) => e?.id === item.id);
    prependIfMissing('cs-admin-expenses', [DEMO_EXPENSE], (e) => e?.id === DEMO_EXPENSE.id);
    prependIfMissing('client_payments', [DEMO_INVOICE], (e) => e?.id === DEMO_INVOICE.id);
    prependIfMissing('client_payment_records', [DEMO_PAYMENT_RECORD], (e) => e?.id === DEMO_PAYMENT_RECORD.id);
    prependIfMissing('mc_cs_cadence_logs', [DEMO_CADENCE], (e) => e?.id === DEMO_CADENCE.id);
    prependIfMissing('mc_cs_feedback_submissions', [DEMO_FEEDBACK], (e) => e?.id === DEMO_FEEDBACK.id);
    prependIfMissing('order_activity_logs', [DEMO_ORDER_LOG], (e) => e?.id === DEMO_ORDER_LOG.id);

    const forms = getEhrForms();
    if (!forms.some(f => f.title === 'Demo AI Entry')) {
      saveEhrForms([
        {
          id: 217,
          title: 'Demo AI Entry',
          type: 'CUSTOM',
          status: 'Active',
          services: 'Therapy',
          entries: 1,
          createdBy: 'Demo AI Entry',
          archived: false,
          clientId: '900001',
          providerId: 'PRV-101'
        },
        ...forms
      ]);
    }

    localStorage.setItem(SEED_FLAG, 'true');
  } catch {
    // ignore storage errors
  }
}
