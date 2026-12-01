const ORDER_LOGS_STORAGE_KEY = 'mc_order_activity_logs';

export function getCurrentActor() {
  try {
    const stored = localStorage.getItem('logged_in_user');
    if (stored) {
      const parsed = JSON.parse(stored);
      return {
        name: parsed.name || 'Karan Hinduja',
        role: parsed.role || 'Admin',
        email: parsed.email || ''
      };
    }
  } catch (e) {
    // fallback
  }
  return { name: 'Karan Hinduja', role: 'Admin', email: 'hinduja1988@gmail.com' };
}

export function formatOrderLogTimestamp(isoStr) {
  if (!isoStr) return '—';
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(d);
  } catch (e) {
    return String(isoStr);
  }
}

export function getAllOrderLogs() {
  try {
    const raw = localStorage.getItem(ORDER_LOGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.error('Failed to read order activity logs:', e);
  }
  return [];
}

/**
 * Records a new activity/change log entry for an order / Client Report row.
 */
export function logOrderActivity({
  orderId,
  expId,
  clientName = '',
  divisionName = '',
  orderName = '',
  actionType,
  summary,
  changes = [],
  metadata = {},
  actorOverride = null
}) {
  try {
    const actor = actorOverride || getCurrentActor();
    const cleanOrderId = orderId !== undefined && orderId !== null && String(orderId) !== 'Null'
      ? String(orderId).replace(/^order_/, '')
      : '';

    const entry = {
      id: `olog_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId: cleanOrderId,
      expId: expId !== undefined && expId !== null ? String(expId) : (cleanOrderId ? `order_${cleanOrderId}` : ''),
      clientName,
      divisionName,
      orderName,
      actionType: actionType || 'Updated',
      summary: summary || actionType || 'Record updated',
      changes: Array.isArray(changes) ? changes.filter(c => c && String(c.from) !== String(c.to)) : [],
      metadata,
      actor: {
        name: actor.name || 'Admin',
        role: actor.role || 'User',
        email: actor.email || ''
      },
      timestamp: new Date().toISOString()
    };

    const existing = getAllOrderLogs();
    const updated = [entry, ...existing];
    localStorage.setItem(ORDER_LOGS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('mc_order_logs_updated'));
    return entry;
  } catch (e) {
    console.error('Failed to write order activity log:', e);
    return null;
  }
}

/**
 * Computes field-level diffs between two plain objects for a given field map.
 * fieldMap: [{ key, label, format? }]
 */
export function diffObjects(oldObj = {}, newObj = {}, fieldMap = []) {
  const changes = [];
  fieldMap.forEach(({ key, label, format }) => {
    const rawOld = oldObj ? oldObj[key] : undefined;
    const rawNew = newObj ? newObj[key] : undefined;
    const strOld = rawOld === undefined || rawOld === null || rawOld === '' ? '—' : String(rawOld);
    const strNew = rawNew === undefined || rawNew === null || rawNew === '' ? '—' : String(rawNew);
    if (strOld !== strNew) {
      changes.push({
        field: label || key,
        from: format ? format(rawOld) : strOld,
        to: format ? format(rawNew) : strNew
      });
    }
  });
  return changes;
}

/**
 * Returns all logs for a specific Client Report row (combining persisted logs
 * with derived historical events from existing orders, schedules, invoices, and payments
 * if they were created before logging was enabled).
 */
export function getLogsForReportRow(expRow) {
  if (!expRow) return [];
  const rawOrderId = expRow.rawOrderId !== undefined && expRow.rawOrderId !== null
    ? String(expRow.rawOrderId)
    : String(expRow.id).replace(/^order_/, '');
  const expIdStr = String(expRow.id);

  const allPersisted = getAllOrderLogs();
  const matchedPersisted = allPersisted.filter(log => {
    if (log.expId && String(log.expId) === expIdStr) return true;
    if (rawOrderId && log.orderId && String(log.orderId) === rawOrderId) return true;
    if (log.actionType === 'Feedback Added' && expRow.clientName && log.clientName) {
      const sameClient = log.clientName.toLowerCase().trim() === expRow.clientName.toLowerCase().trim();
      const sameDiv = !log.divisionName || !expRow.division || log.divisionName.toLowerCase().trim() === expRow.division.toLowerCase().trim();
      if (sameClient && sameDiv) return true;
    }
    return false;
  });

  const derived = [];

  // 1. Check division_orders for order creation baseline if not already logged
  const hasOrderCreatedLog = matchedPersisted.some(l =>
    l.actionType === 'Order Created' || l.actionType === 'Order Draft Saved'
  );
  if (!hasOrderCreatedLog && typeof expRow.id === 'string' && expRow.id.startsWith('order_')) {
    try {
      const orders = JSON.parse(localStorage.getItem('division_orders') || '[]');
      const ord = orders.find(o => String(o.id) === rawOrderId);
      if (ord) {
        const numericTs = Number(ord.id);
        const createdIso = (!isNaN(numericTs) && numericTs > 1500000000000)
          ? new Date(numericTs).toISOString()
          : (ord.planStart ? new Date(ord.planStart).toISOString() : new Date().toISOString());
        derived.push({
          id: `derived_order_${ord.id}`,
          orderId: rawOrderId,
          expId: expIdStr,
          actionType: ord.status === 'Draft' ? 'Order Draft Saved' : 'Order Created',
          summary: `Order "${expRow.orderName}" (${ord.status || 'Active'}) initialized for ${ord.clientName || expRow.clientName}`,
          changes: [
            { field: 'Plan', from: '—', to: ord.plan || 'Standard' },
            { field: 'Contract Value', from: '—', to: `$${Number(ord.billingDetails?.amountInUSD || ord.amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}` }
          ],
          actor: { name: expRow.csResponsible || 'System', role: 'CS / Admin' },
          timestamp: createdIso,
          isDerived: true
        });
      }
    } catch (e) { /* ignore */ }
  }

  // 2. Check client_payments for schedule creation & invoice uploads not yet logged
  try {
    const payments = JSON.parse(localStorage.getItem('client_payments') || '[]');
    const orderPayments = payments.filter(p => p && String(p.orderId) === rawOrderId);

    if (orderPayments.length > 0) {
      const hasScheduleLog = matchedPersisted.some(l => l.actionType === 'Invoice Schedule Created');
      if (!hasScheduleLog) {
        const earliestId = orderPayments.reduce((min, p) => {
          const n = Number(p.id);
          return !isNaN(n) && n > 1500000000000 && n < min ? n : min;
        }, Infinity);
        const schedIso = earliestId !== Infinity
          ? new Date(earliestId).toISOString()
          : (orderPayments[0].invoiceByDate ? new Date(orderPayments[0].invoiceByDate).toISOString() : new Date().toISOString());
        const totalScheduledUsd = orderPayments.reduce((s, p) => s + (Number(p.amountDueUsd) || 0), 0);
        derived.push({
          id: `derived_sched_${rawOrderId}`,
          orderId: rawOrderId,
          expId: expIdStr,
          actionType: 'Invoice Schedule Created',
          summary: `Created ${orderPayments.length} invoice installment(s) totaling $${totalScheduledUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD`,
          changes: [],
          actor: { name: expRow.csResponsible || 'System', role: 'CS / Finance' },
          timestamp: schedIso,
          isDerived: true
        });
      }

      // Check uploaded/raised invoices
      orderPayments.forEach(p => {
        const isRaised = Boolean(
          (p.invoiceLink && p.invoiceLink !== '' && p.invoiceLink !== '-') ||
          (p.invoiceNumber && p.invoiceNumber !== '' && p.invoiceNumber !== '-') ||
          (p.invoiceDate && p.invoiceDate !== '' && p.invoiceDate !== '-')
        );
        if (isRaised) {
          const alreadyLogged = matchedPersisted.some(
            l => l.actionType === 'Invoice Uploaded' && String(l.metadata?.paymentId) === String(p.id)
          );
          if (!alreadyLogged) {
            const invNum = p.invoiceNumber || p.invoiceLink || `INV-${p.id}`;
            const invDateIso = (p.invoiceDate && p.invoiceDate !== '-')
              ? new Date(p.invoiceDate).toISOString()
              : new Date().toISOString();
            derived.push({
              id: `derived_inv_${p.id}`,
              orderId: rawOrderId,
              expId: expIdStr,
              actionType: 'Invoice Uploaded',
              summary: `Invoice ${invNum} raised/uploaded (${p.currency || 'USD'} ${Number(p.amountDue || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })})`,
              changes: [
                { field: 'Invoice Status', from: 'To be raised', to: p.status || 'Payment pending' },
                { field: 'Invoice Number', from: '—', to: invNum }
              ],
              actor: { name: 'Accounts Team', role: 'Finance' },
              timestamp: invDateIso,
              isDerived: true
            });
          }
        }
      });
    }
  } catch (e) { /* ignore */ }

  // 3. Check client_payment_records for received payments not yet logged
  try {
    const records = JSON.parse(localStorage.getItem('client_payment_records') || '[]');
    const orderRecords = records.filter(r => r && String(r.orderId) === rawOrderId);
    orderRecords.forEach(r => {
      const alreadyLogged = matchedPersisted.some(
        l => (l.actionType === 'Payment Received' || l.actionType === 'Payment Updated') &&
          String(l.metadata?.recordId) === String(r.id)
      );
      if (!alreadyLogged) {
        const payIso = r.paymentDate
          ? new Date(r.paymentDate).toISOString()
          : (r.entryDate ? new Date(r.entryDate).toISOString() : new Date().toISOString());
        derived.push({
          id: `derived_pay_${r.id}`,
          orderId: rawOrderId,
          expId: expIdStr,
          actionType: 'Payment Received',
          summary: `Received ${r.currency || 'USD'} ${Number(r.amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ($${Number(r.amountInUSD || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} USD) via ${r.receivedBank || 'Bank'}`,
          changes: [
            { field: 'Payment Amount', from: '—', to: `${r.currency || 'USD'} ${Number(r.amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}` },
            { field: 'Bank', from: '—', to: r.receivedBank || '—' }
          ],
          actor: { name: 'Finance Operations', role: 'Accounts' },
          timestamp: payIso,
          isDerived: true
        });
      }
    });
  } catch (e) { /* ignore */ }

  // 3b. Check mc_cs_feedback_submissions for client feedback added for this client/division
  try {
    const subs = JSON.parse(localStorage.getItem('mc_cs_feedback_submissions') || '[]');
    if (Array.isArray(subs)) {
      const rowClient = (expRow.clientName || '').toLowerCase().trim();
      const rowDiv = (expRow.division || '').toLowerCase().trim();
      subs.forEach(sub => {
        if (!sub || !sub.clientDetails) return;
        const subCompany = (sub.clientDetails.company || '').toLowerCase().trim();
        const subDiv = (sub.clientDetails.selectedDivision || '').toLowerCase().trim();
        const clientMatches = rowClient && subCompany && (subCompany === rowClient || subCompany.includes(rowClient) || rowClient.includes(subCompany));
        const divMatches = !subDiv || !rowDiv || subDiv === rowDiv || subDiv.includes(rowDiv) || rowDiv.includes(subDiv);
        if (clientMatches && divMatches) {
          const alreadyLogged = matchedPersisted.some(
            l => l.actionType === 'Feedback Added' && String(l.metadata?.feedbackId) === String(sub.id)
          );
          if (!alreadyLogged) {
            const scoreMap = { 'Very satisfied': 5, 'Satisfied': 4, 'Neutral': 3, 'Dissatisfied': 2, 'Very dissatisfied': 1 };
            let total = 0;
            let count = 0;
            Object.values(sub.ratings || {}).forEach(v => {
              if (scoreMap[v]) { total += scoreMap[v]; count++; }
            });
            const avgScore = count > 0 ? `${(total / count).toFixed(1)} / 5` : 'Pending';
            derived.push({
              id: `derived_fb_${sub.id}`,
              orderId: rawOrderId,
              expId: expIdStr,
              actionType: 'Feedback Added',
              summary: `Feedback ${sub.id} (${sub.status || 'Submitted'}) added by ${sub.clientDetails.name || 'Client'} — Score: ${avgScore}`,
              changes: [
                { field: 'Feedback Status', from: '—', to: sub.status || 'Submitted' },
                { field: 'Average Rating', from: '—', to: avgScore }
              ],
              actor: {
                name: sub.clientDetails.name || sub.createdBy || 'Client',
                role: sub.clientDetails.designation || 'Client / CS'
              },
              timestamp: sub.timestamp || new Date().toISOString(),
              isDerived: true
            });
          }
        }
      });
    }
  } catch (e) { /* ignore */ }

  // 4. Sample fallback logs for built-in numeric sample rows (id 1, 2, 3) if no persisted logs exist
  if (typeof expRow.id === 'number' && matchedPersisted.length === 0) {
    derived.push({
      id: `sample_created_${expRow.id}`,
      orderId: String(expRow.id),
      expId: expIdStr,
      actionType: 'Order Created',
      summary: `Order "${expRow.orderName}" created for ${expRow.clientName}`,
      changes: [
        { field: 'Contract Amount', from: '—', to: `$${Number(expRow.contractAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}` }
      ],
      actor: { name: expRow.csResponsible || 'Admin', role: 'CS Responsible' },
      timestamp: expRow.startDate ? new Date(expRow.startDate).toISOString() : '2026-01-15T09:00:00Z',
      isDerived: true
    });
    if (expRow.totalReceived > 0) {
      derived.push({
        id: `sample_pay_${expRow.id}`,
        orderId: String(expRow.id),
        expId: expIdStr,
        actionType: 'Payment Received',
        summary: `Payment of $${Number(expRow.totalReceived).toLocaleString('en-US', { minimumFractionDigits: 2 })} recorded`,
        changes: [
          { field: 'Amount Received', from: '$0.00', to: `$${Number(expRow.totalReceived).toLocaleString('en-US', { minimumFractionDigits: 2 })}` }
        ],
        actor: { name: 'Finance Operations', role: 'Accounts' },
        timestamp: expRow.startDate ? new Date(expRow.startDate).toISOString() : '2026-02-01T11:30:00Z',
        isDerived: true
      });
    }
  }

  return [...matchedPersisted, ...derived].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}
