import { useState, useRef, useEffect } from 'react';
import React from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { useGlobal } from '../context/GlobalContext';
import AddScheduleModal from '../components/AddScheduleModal';
import EditPaymentModal from '../components/EditPaymentModal';
import BillingMessageModal, { BillingMessageContent } from '../components/BillingMessageModal';
import InvoiceNotificationModal from '../components/InvoiceNotificationModal';
import UniversalFilter from '../components/UniversalFilter';
import { getPrimaryCS } from '../utils/roleUtils';
import { calculateTaxAdjustments } from '../utils/taxAdjustmentUtils';
import {
  getInvoiceUnreadCount,
  sendNewInvoiceNotification,
  sendPaymentNotification,
  sendScheduleNotification,
  sendInvoiceEditedNotification
} from '../utils/notificationService';
import { logOrderActivity, diffObjects } from '../utils/orderLogsService';

const DEFAULT_BILLING_COLUMNS = [
  { id: 'clientName', label: 'Client Name' },
  { id: 'orderId', label: 'Order ID' },
  { id: 'csResponsible', label: 'CS Responsible' },
  { id: 'billingCompany', label: 'Billing Company' },
  { id: 'amountDueUsd', label: 'Amount Due $' },
  { id: 'amountDue', label: 'Amount Due' },
  { id: 'taxAmount', label: 'Adjustment Amount' },
  { id: 'currency', label: 'Currency' },
  { id: 'invoiceByDate', label: 'Invoice By Date' },
  { id: 'dueByDate', label: 'Due By Date' },
  { id: 'invoiceDate', label: 'Invoice Date' },
  { id: 'invoiceLink', label: 'Invoice Link' },
  { id: 'totalPaid', label: 'Total Paid $' },
  { id: 'dueAmount', label: 'Due (Amount)' },
  { id: 'overdueDays', label: 'Status' },
  { id: 'actions', label: 'Actions' }
];

// Layman-friendly floating tooltip that never clips inside overflow containers
function ArTooltip({ text }) {
  const [coords, setCoords] = useState(null);
  const iconRef = useRef(null);

  const show = () => {
    if (!iconRef.current) return;
    const rect = iconRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 110;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - 115), window.innerWidth - 242);
    setCoords({
      top: openUp ? rect.top - 8 : rect.bottom + 8,
      left,
      openUp
    });
  };

  const hide = () => setCoords(null);

  return (
    <span
      ref={iconRef}
      onMouseEnter={show}
      onMouseLeave={hide}
      onClick={(e) => {
        e.stopPropagation();
        coords ? hide() : show();
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#64748b',
        cursor: 'help',
        marginLeft: '0.25rem',
        verticalAlign: 'middle'
      }}
    >
      <i className='bx bx-info-circle' style={{ fontSize: '0.88rem' }}></i>
      {coords && (
        <div
          style={{
            position: 'fixed',
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            transform: coords.openUp ? 'translateY(-100%)' : 'none',
            width: '230px',
            background: '#0f172a',
            color: '#f8fafc',
            padding: '0.55rem 0.75rem',
            borderRadius: '8px',
            fontSize: '0.76rem',
            fontWeight: '400',
            lineHeight: '1.45',
            textTransform: 'none',
            letterSpacing: 'normal',
            textAlign: 'left',
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.25)',
            zIndex: 9999,
            pointerEvents: 'none',
            whiteSpace: 'normal'
          }}
        >
          {text}
        </div>
      )}
    </span>
  );
}
// Custom Multi-Select Dropdown Component
function MultiSelectDropdown({ options, selected, onChange, placeholder }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = options.filter(opt => opt.toLowerCase().includes(search.toLowerCase()));

  const toggleOption = (opt) => {
    if (selected.includes(opt)) {
      onChange(selected.filter(item => item !== opt));
    } else {
      onChange([...selected, opt]);
    }
  };

  return (
    <div className="multi-select-container" ref={dropdownRef}>
      <div className="multi-select-input" onClick={() => setIsOpen(!isOpen)}>
        <span>{selected.length > 0 ? `${selected.length} selected` : placeholder}</span>
        <i className='bx bx-chevron-down'></i>
      </div>
      {isOpen && (
        <div className="multi-select-dropdown">
          <div className="multi-select-search">
            <input 
              type="text" 
              placeholder="Search..." 
              value={search} 
              onChange={(e) => setSearch(e.target.value)} 
            />
          </div>
          {filteredOptions.map(opt => (
            <label key={opt} className="multi-select-option">
              <input 
                type="checkbox" 
                checked={selected.includes(opt)} 
                onChange={() => toggleOption(opt)} 
              />
              {opt}
            </label>
          ))}
          {filteredOptions.length === 0 && (
            <div style={{ padding: '0.5rem 1rem', color: 'var(--text-muted)' }}>No results found</div>
          )}
        </div>
      )}
    </div>
  );
}

export const resolvePaymentStatus = (p) => {
  if (!p) return 'To be raised';

  const totalPaid = Number(p.totalPaid || 0);
  const totalDue = Number(p.amountDueUsd !== undefined ? p.amountDueUsd : (p.amountDue || 0));
  const remainingDue = p.dueAmount !== undefined ? Number(p.dueAmount) : Math.max(0, totalDue - totalPaid);

  if (p.status === 'Received' || (totalPaid > 0 && remainingDue <= 0.01)) {
    return 'Received';
  }
  if (p.status === 'Partial' || (totalPaid > 0 && remainingDue > 0.01)) {
    return 'Partial';
  }

  const hasInvoice = Boolean(
    (p.invoiceLink && p.invoiceLink !== '' && p.invoiceLink !== '-') ||
    (p.invoiceNumber && p.invoiceNumber !== '' && p.invoiceNumber !== '-') ||
    (p.invoiceDate && p.invoiceDate !== '' && p.invoiceDate !== '-') ||
    (p.status && p.status !== 'To be Raised' && p.status !== 'To be raised' && p.status !== 'Invoice Pending')
  );

  if (hasInvoice) {
    return 'Payment pending';
  }

  return 'To be raised';
};

export const getAdjustmentBreakdown = (p) => {
  if (!p) return null;
  let rawAdj = p.taxAdjustments;
  if (!rawAdj || rawAdj.length === 0) {
    if (p.contractId) {
      try {
        const contracts = JSON.parse(localStorage.getItem('division_contracts') || '[]');
        const c = contracts.find(x => String(x.id) === String(p.contractId));
        if (c?.taxAdjustments) rawAdj = c.taxAdjustments;
      } catch (e) {}
    }
  }
  if (rawAdj && rawAdj.length > 0) {
    const isTaxInc = !!(p.includingTax);
    const base = Number(p.baseAmountDue !== undefined ? p.baseAmountDue : (p.amountDue || 0));
    const calc = calculateTaxAdjustments(base, rawAdj, isTaxInc);
    const netAdj = calc.totalAdjustments - calc.totalDeductions + (isTaxInc ? 0 : calc.totalTax);
    
    const taxRows = (calc.calculatedItems || []).filter(item => {
      const t = (item.type || '').toLowerCase();
      return (t.includes('tax') && !t.includes('withhold') && !t.includes('wht')) || t.includes('gst') || t.includes('vat');
    });
    const deductRows = (calc.calculatedItems || []).filter(item => (item.type || '').toLowerCase().includes('deduct'));
    const adjRows = (calc.calculatedItems || []).filter(item => (item.type || '').toLowerCase().includes('adjust'));

    return {
      calc,
      taxRows,
      deductRows,
      adjRows,
      netAdj
    };
  }
  return null;
};

function AdjustmentBadgeWithTooltip({ p, num, isPositive }) {
  const [showTooltip, setShowTooltip] = useState(false);
  const breakdown = getAdjustmentBreakdown(p);

  const badge = (
    <span style={{
      fontWeight: '600',
      color: isPositive ? '#0284c7' : '#7c3aed',
      background: isPositive ? '#f0f9ff' : '#f5f3ff',
      border: `1px solid ${isPositive ? '#bae6fd' : '#ddd6fe'}`,
      padding: '0.15rem 0.45rem',
      borderRadius: '4px',
      fontSize: '0.8rem',
      cursor: breakdown ? 'pointer' : 'default',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.2rem'
    }}>
      {isPositive ? `+${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      {breakdown && <i className='bx bx-info-circle' style={{ fontSize: '0.75rem', opacity: 0.7 }}></i>}
    </span>
  );

  if (!breakdown || (breakdown.taxRows.length === 0 && breakdown.deductRows.length === 0 && breakdown.adjRows.length === 0)) {
    return badge;
  }

  const { taxRows, deductRows, adjRows, netAdj } = breakdown;

  return (
    <div 
      style={{ position: 'relative', display: 'inline-block' }}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      {badge}

      {showTooltip && (
        <div style={{
          position: 'absolute',
          bottom: '125%',
          left: '50%',
          transform: 'translateX(-50%)',
          backgroundColor: '#0f172a',
          color: '#ffffff',
          padding: '0.55rem 0.75rem',
          borderRadius: '6px',
          fontSize: '0.74rem',
          minWidth: '220px',
          maxWidth: '300px',
          zIndex: 9999,
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -2px rgba(0, 0, 0, 0.2)',
          pointerEvents: 'none',
          lineHeight: '1.45',
          whiteSpace: 'nowrap',
          textAlign: 'left'
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {taxRows.map((t, idx) => (
              <div key={`t-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '1.2rem', color: '#86efac' }}>
                <span>Tax{t.details ? ` (${t.details})` : ''} :</span>
                <span style={{ fontWeight: '600', fontVariantNumeric: 'tabular-nums' }}>
                  {Number(t.impactAmount || 0).toFixed(2)}
                </span>
              </div>
            ))}
            {deductRows.map((d, idx) => (
              <div key={`d-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '1.2rem', color: '#d8b4fe' }}>
                <span>Deduction{d.details ? ` (${d.details})` : ''} :</span>
                <span style={{ fontWeight: '600', fontVariantNumeric: 'tabular-nums' }}>
                  -{Math.abs(d.impactAmount || 0).toFixed(2)}
                </span>
              </div>
            ))}
            {adjRows.map((a, idx) => (
              <div key={`a-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '1.2rem', color: '#7dd3fc' }}>
                <span>Adjustments{a.details ? ` (${a.details})` : ''} :</span>
                <span style={{ fontWeight: '600', fontVariantNumeric: 'tabular-nums' }}>
                  {Number(a.impactAmount || 0).toFixed(2)}
                </span>
              </div>
            ))}
            <div style={{
              borderTop: '1px solid #334155',
              paddingTop: '0.25rem',
              marginTop: '0.15rem',
              display: 'flex',
              justifyContent: 'space-between',
              gap: '1.2rem',
              fontWeight: '700',
              color: '#ffffff'
            }}>
              <span>Total :</span>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                {netAdj.toFixed(2)}
              </span>
            </div>
          </div>

          <div style={{
            position: 'absolute',
            top: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            borderWidth: '5px',
            borderStyle: 'solid',
            borderColor: '#0f172a transparent transparent transparent'
          }} />
        </div>
      )}
    </div>
  );
}

function ClientPayments() {
  const navigate = useNavigate();
  const { clients, showToast } = useGlobal();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const initialClient = searchParams.get('client');

  const getClientInfo = (clientName) => {
    if (!clientName) return { id: '1', name: 'Corporate' };
    const clean = String(clientName).trim().toLowerCase();
    const found = (clients || []).find(c => 
      (c.name && c.name.trim().toLowerCase() === clean) ||
      (c.clientName && c.clientName.trim().toLowerCase() === clean) ||
      (c.divisions && c.divisions.some(d => d.clientName && d.clientName.trim().toLowerCase() === clean))
    );
    if (found) return found;
    try {
      const saved = JSON.parse(localStorage.getItem('cs-admin-clients') || '[]');
      const foundSaved = saved.find(c => 
        (c.name && c.name.trim().toLowerCase() === clean) ||
        (c.clientName && c.clientName.trim().toLowerCase() === clean)
      );
      if (foundSaved) return foundSaved;
    } catch (e) {}
    return { id: clientName, name: clientName };
  };

  const resolveAdjustmentDisplay = (p) => {
    if (!p) return null;
    if (p.adjustmentAmount !== undefined && p.adjustmentAmount !== null && p.adjustmentAmount !== '') {
      return p.adjustmentAmount;
    }
    let rawAdj = p.taxAdjustments;
    if (!rawAdj || rawAdj.length === 0) {
      if (p.contractId) {
        try {
          const contracts = JSON.parse(localStorage.getItem('division_contracts') || '[]');
          const c = contracts.find(x => String(x.id) === String(p.contractId));
          if (c?.taxAdjustments) rawAdj = c.taxAdjustments;
        } catch (e) {}
      }
    }
    if (rawAdj && rawAdj.length > 0) {
      const isTaxInc = !!(p.includingTax);
      const base = Number(p.baseAmountDue !== undefined ? p.baseAmountDue : (p.amountDue || 0));
      const calc = calculateTaxAdjustments(base, rawAdj, isTaxInc);
      const netAdj = calc.totalAdjustments - calc.totalDeductions + (isTaxInc ? 0 : calc.totalTax);
      return netAdj;
    }
    return p.taxAmount;
  };

  const [isAddScheduleOpen, setIsAddScheduleOpen] = useState(false);
  const [addModalMode, setAddModalMode] = useState('schedule');
  const [initialScheduleSelection, setInitialScheduleSelection] = useState(null);
  const [activeNotificationPayment, setActiveNotificationPayment] = useState(null);
  const [, setNotificationUpdateTrigger] = useState(0);

  useEffect(() => {
    const handleNotifUpdate = () => setNotificationUpdateTrigger(prev => prev + 1);
    window.addEventListener('ar_notification_update', handleNotifUpdate);
    return () => window.removeEventListener('ar_notification_update', handleNotifUpdate);
  }, []);

  const [activeLinkFilter, setActiveLinkFilter] = useState(() => {
    const oId = searchParams.get('orderId') || location.state?.filterOrderId || location.state?.orderId || '';
    const t = searchParams.get('type') || location.state?.filterPaymentType || location.state?.type || '';
    const invId = searchParams.get('invoiceId') || location.state?.filterInvoiceId || location.state?.invoiceId || '';
    return (oId || t || invId) ? { orderId: String(oId).trim(), type: String(t).trim().toLowerCase(), invoiceId: String(invId).trim() } : null;
  });

  useEffect(() => {
    const oId = searchParams.get('orderId') || location.state?.filterOrderId || location.state?.orderId || '';
    const t = searchParams.get('type') || location.state?.filterPaymentType || location.state?.type || '';
    const invId = searchParams.get('invoiceId') || location.state?.filterInvoiceId || location.state?.invoiceId || '';
    if (oId || t || invId) {
      setActiveLinkFilter({ orderId: String(oId).trim(), type: String(t).trim().toLowerCase(), invoiceId: String(invId).trim() });
      if (String(t).toLowerCase() === 'received') {
        setActiveTab('records');
      } else if (String(t).toLowerCase() === 'due' || oId || invId) {
        setActiveTab('billing');
      }
    }
  }, [searchParams, location.state]);

  useEffect(() => {
    if (location.state?.openAddSchedule) {
      setInitialScheduleSelection({
        corporate: location.state.corporate || location.state.clientName || '',
        division: location.state.division || location.state.divisionName || '',
        orderName: location.state.orderName || '',
        orderId: location.state.orderId || '',
        contractSchedule: location.state.contractSchedule || null
      });
      setAddModalMode('schedule');
      setIsAddScheduleOpen(true);
    }
  }, [location.state]);
  
  // Generating mock data matching the new 14-column layout
  const [payments, setPayments] = useState(() => {
    try {
      const saved = localStorage.getItem('client_payments');
      if (saved) {
        let parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Heal payments if linked paymentRecords have USD amounts
          try {
            const recordsSaved = localStorage.getItem('client_payment_records');
            if (recordsSaved) {
              const recs = JSON.parse(recordsSaved);
              if (Array.isArray(recs)) {
                parsed = parsed.map(p => {
                  const matchingRecs = recs.filter(r => r && r.paymentId === p.id);
                  if (matchingRecs.length > 0) {
                    const actualPaidUsd = matchingRecs.reduce((sum, r) => {
                      const usd = (r.currency === 'USD' && Number(r.amount) >= 10 && Number(r.amountInUSD) < 2) 
                        ? Number(r.amount) 
                        : (Number(r.amountInUSD) || 0);
                      return sum + usd;
                    }, 0);
                    if (actualPaidUsd > 0 && Math.abs(p.totalPaid - actualPaidUsd) > 0.01) {
                      const newDue = Math.max(0, p.amountDueUsd - actualPaidUsd);
                      return {
                        ...p,
                        totalPaid: Number(actualPaidUsd.toFixed(2)),
                        dueAmount: Number(newDue.toFixed(2)),
                        status: newDue <= 0 ? 'Received' : 'Partial'
                      };
                    }
                  }
                  return p;
                });
              }
            }
          } catch (e) {}
          return parsed.filter(p => p != null);
        }
      }
      return [];
    } catch (e) {
      console.error("Failed to parse client_payments from localStorage", e);
      return [];
    }
  });

  const [paymentRecords, setPaymentRecords] = useState(() => {
    try {
      const saved = localStorage.getItem('client_payment_records');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter(p => p != null).map(r => {
            if (r.currency === 'USD' && Number(r.amount) >= 10 && Number(r.amountInUSD) < 2) {
              return { ...r, amountInUSD: Number(r.amount) };
            }
            return r;
          });
        }
      }
      return [
        {
          id: 'rec-1',
          entryDate: '2026-11-13',
          paymentDate: '2026-11-12',
          receivedBank: 'ICICI',
          invoiceNumber: 'N/A',
          orderId: '1793268669687',
          paymentId: 'INV-1793271523891-1793258368607.9075-0',
          amount: 150,
          currency: 'INR',
          amountInUSD: 174.42
        }
      ];
    } catch (e) {
      return [];
    }
  });

  // Change Request Modal State for Payment Records
  const [isChangeRequestModalOpen, setIsChangeRequestModalOpen] = useState(false);
  const [selectedRecordForChange, setSelectedRecordForChange] = useState(null);
  const [requestType, setRequestType] = useState('Change'); // 'Change' or 'Delete'
  const [newValue, setNewValue] = useState('');
  const [reasonForChange, setReasonForChange] = useState('');
  const [reasonForDeletion, setReasonForDeletion] = useState('');

  const handleOpenChangeRequestModal = (record) => {
    setSelectedRecordForChange(record);
    if (record.changeRequest) {
      setRequestType(record.changeRequest.requestType || 'Change');
      setNewValue(record.changeRequest.newValue || '');
      setReasonForChange(record.changeRequest.requestType === 'Change' ? (record.changeRequest.reason || '') : '');
      setReasonForDeletion(record.changeRequest.requestType === 'Delete' ? (record.changeRequest.reason || '') : '');
    } else {
      setRequestType('Change');
      setNewValue('');
      setReasonForChange('');
      setReasonForDeletion('');
    }
    setIsChangeRequestModalOpen(true);
  };

  const handleSubmitChangeRequest = (e) => {
    e.preventDefault();
    if (!selectedRecordForChange) return;

    if (requestType === 'Delete') {
      if (!reasonForDeletion.trim()) {
        alert("Please provide a reason for deletion.");
        return;
      }
    } else {
      if (!newValue.trim()) {
        alert("Please provide the updated amount.");
        return;
      }
      if (!reasonForChange.trim()) {
        alert("Please provide a reason for the change.");
        return;
      }
    }

    const changeRequestData = {
      requestType,
      newValue: requestType === 'Change' ? newValue.trim() : null,
      reason: requestType === 'Change' ? reasonForChange.trim() : reasonForDeletion.trim(),
      submittedAt: new Date().toISOString().split('T')[0],
      status: 'Pending'
    };

    setPaymentRecords(prev => prev.map(rec => {
      const match = (rec.id && selectedRecordForChange.id && rec.id === selectedRecordForChange.id) ||
        (rec.paymentId === selectedRecordForChange.paymentId && rec.entryDate === selectedRecordForChange.entryDate && String(rec.amount) === String(selectedRecordForChange.amount));
      if (match) {
        return {
          ...rec,
          changeRequest: changeRequestData
        };
      }
      return rec;
    }));

    if (showToast) {
      showToast(`Change request (${requestType}) submitted successfully!`, 4000);
    }
    setIsChangeRequestModalOpen(false);
    setSelectedRecordForChange(null);
  };

  const handleWithdrawChangeRequest = () => {
    if (!selectedRecordForChange) return;
    setPaymentRecords(prev => prev.map(rec => {
      const match = (rec.id && selectedRecordForChange.id && rec.id === selectedRecordForChange.id) ||
        (rec.paymentId === selectedRecordForChange.paymentId && rec.entryDate === selectedRecordForChange.entryDate && String(rec.amount) === String(selectedRecordForChange.amount));
      if (match) {
        const copy = { ...rec };
        delete copy.changeRequest;
        return copy;
      }
      return rec;
    }));
    if (showToast) {
      showToast("Change request withdrawn.", 3000);
    }
    setIsChangeRequestModalOpen(false);
    setSelectedRecordForChange(null);
  };

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem('client_payments', JSON.stringify(payments));
  }, [payments]);

  useEffect(() => {
    localStorage.setItem('client_payment_records', JSON.stringify(paymentRecords));
  }, [paymentRecords]);

  // Listen for storage events (e.g. when billing is scheduled from EditDivision or orders synced in AddOrder)
  useEffect(() => {
    const handleStorageUpdate = () => {
      try {
        const saved = localStorage.getItem('client_payments');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setPayments(parsed.filter(p => p != null));
          }
        }
      } catch (e) {
        console.error("Failed to reload payments on storage event", e);
      }
    };
    window.addEventListener('storage', handleStorageUpdate);
    return () => window.removeEventListener('storage', handleStorageUpdate);
  }, []);

  // Tabs
  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get('type') || location.state?.filterPaymentType || location.state?.type || '';
    return String(t).toLowerCase() === 'received' ? 'records' : 'billing';
  });

  // Search & Filter State
  const [advancedFilters, setAdvancedFilters] = useState({ conditions: [], searchText: '' });
  
  // Unique clients for the dropdown (if still needed elsewhere)
  const uniqueClients = [...new Set(payments.map(p => p?.clientName).filter(Boolean))];

  // Popup State
  const [activeUploadId, setActiveUploadId] = useState(null);
  const [activeUploadTab, setActiveUploadTab] = useState('upload'); // 'upload' or 'message'
  const [copied, setCopied] = useState(false);
  const [activePaymentId, setActivePaymentId] = useState(null);
  const [editingPaymentId, setEditingPaymentId] = useState(null);
  const [activeBillingMessage, setActiveBillingMessage] = useState(null);
  
  const [invoiceForm, setInvoiceForm] = useState({
    invoiceNumber: '',
    invoiceDate: '',
    invoiceDocument: '',
    invoiceFile: null,
    taxDetails: '',
    taxPercent: '',
    taxAmount: ''
  });
  const [invoiceErrors, setInvoiceErrors] = useState({});

  // Auto-populate invoice form when opening Manage Invoice modal
  useEffect(() => {
    if (activeUploadId !== null) {
      const p = payments.find(pay => pay.id === activeUploadId);
      if (p) {
        let defaultTax = p.taxDetails || p.clientTaxDetails || '';
        if (!defaultTax && p.contractId) {
          try {
            const contracts = JSON.parse(localStorage.getItem('division_contracts') || '[]');
            const cnt = contracts.find(c => String(c.id) === String(p.contractId));
            if (cnt?.taxDetails) defaultTax = cnt.taxDetails;
          } catch (e) {}
        }
        setInvoiceForm({
          invoiceNumber: p.invoiceNumber || (p.invoiceLink && !p.invoiceLink.endsWith('.pdf') ? p.invoiceLink : '') || '',
          invoiceDate: p.invoiceDate || new Date().toISOString().split('T')[0],
          invoiceDocument: p.invoiceLink || '',
          invoiceFile: null,
          taxDetails: defaultTax,
          taxPercent: p.taxPercent !== undefined ? p.taxPercent : '',
          taxAmount: p.taxAmount !== undefined ? p.taxAmount : ''
        });
        setInvoiceErrors({});
      }
    }
  }, [activeUploadId]);

  // Add Payment Form State
  const [paymentForm, setPaymentForm] = useState({
    paymentDate: '',
    amount: '',
    isChangeCurrency: false,
    changedCurrency: 'USD',
    exchangedAmount: '',
    receivedBank: '',
    isTdsDeducted: false,
    tdsAmount: '',
    utrNumber: ''
  });
  const [showPastPayments, setShowPastPayments] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState(null);

  // Editable Remarks State for Payment Records
  const [editingRemarksRowId, setEditingRemarksRowId] = useState(null);
  const [editingRemarksValue, setEditingRemarksValue] = useState('');
  const [showArGuide, setShowArGuide] = useState(false);

  const handleSaveRemarks = (recordId) => {
    setPaymentRecords(prev => prev.map((r, idx) => {
      if ((r.id && r.id === recordId) || idx === recordId) {
        return { ...r, remarks: editingRemarksValue.trim() };
      }
      return r;
    }));
    setEditingRemarksRowId(null);
  };
  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  // Column Visibility Management
  const [visibleColumns, setVisibleColumns] = useState(() => {
    try {
      const saved = localStorage.getItem('client_payments_visible_cols');
      if (saved) {
        let parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (!parsed.includes('taxAmount')) {
            const currIdx = parsed.indexOf('currency');
            if (currIdx >= 0) {
              parsed.splice(currIdx, 0, 'taxAmount');
            } else {
              parsed.push('taxAmount');
            }
          }
          return parsed;
        }
      }
    } catch (e) {}
    return DEFAULT_BILLING_COLUMNS.map(c => c.id);
  });
  const [showColumnManager, setShowColumnManager] = useState(false);
  const columnManagerRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('client_payments_visible_cols', JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (columnManagerRef.current && !columnManagerRef.current.contains(e.target)) {
        setShowColumnManager(false);
      }
    };
    if (showColumnManager) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showColumnManager]);

  const getCsForPayment = (p) => {
    if (p.csResponsible) return p.csResponsible;
    if (p.orderId && p.orderId !== 'Null') {
      try {
        const orders = JSON.parse(localStorage.getItem('division_orders') || '[]');
        const o = orders.find(ord => String(ord.id) === String(p.orderId));
        if (o) {
          if (o.csResponsible) return o.csResponsible;
          const cs = getPrimaryCS(o.divisionId, o.divisionName, o.clientName || p.clientName);
          if (cs) return cs;
        }
      } catch (e) {}
    }
    return getPrimaryCS(null, null, p.clientName) || 'Unassigned';
  };

  // Close active modals on Escape key press
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.keyCode === 27) {
        if (activeUploadId !== null) {
          setActiveUploadId(null);
          setInvoiceForm({ invoiceNumber: '', invoiceDate: '', invoiceFile: null });
          setInvoiceErrors({});
          setActiveUploadTab('upload');
        } else if (activePaymentId !== null) {
          setActivePaymentId(null);
          setPaymentForm({ paymentDate: '', amount: '', isChangeCurrency: false, changedCurrency: 'USD', exchangedAmount: '', receivedBank: '' });
          setEditingRecordId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeUploadId, activePaymentId]);

  // Filtering Logic
  const filteredPayments = payments.filter(p => {
    // 1. Link Filter (from URL query ?orderId=...&type=received/due&invoiceId=...)
    if (activeLinkFilter) {
      if (activeLinkFilter.invoiceId) {
        const targetInv = String(activeLinkFilter.invoiceId).toLowerCase();
        const pInvNum = String(p.invoiceNumber || '').toLowerCase();
        const pInvLink = String(p.invoiceLink || '').toLowerCase();
        const pId = String(p.id || '').toLowerCase();
        if (pInvNum !== targetInv && !pInvNum.includes(targetInv) &&
            !pInvLink.includes(targetInv) && pId !== targetInv) {
          return false;
        }
      }
      if (activeLinkFilter.orderId) {
        const targetOrder = String(activeLinkFilter.orderId).toLowerCase();
        const pOrder = String(p.orderId || '').toLowerCase();
        if (pOrder !== targetOrder && !pOrder.includes(targetOrder)) {
          return false;
        }
      }
      if (activeLinkFilter.type === 'received') {
        const status = resolvePaymentStatus(p);
        const isReceived = Number(p.totalPaid || 0) > 0 || status === 'Received' || status === 'Partial';
        if (!isReceived) return false;
      } else if (activeLinkFilter.type === 'due') {
        const status = resolvePaymentStatus(p);
        const isDue = Number(p.dueAmount || 0) > 0 || status !== 'Received';
        if (!isDue) return false;
      }
    }

    // Free text search
    const query = String(advancedFilters.searchText || '').toLowerCase();
    const csVal = getCsForPayment(p);
    const matchesSearch = !query || 
      String(p.clientName || '').toLowerCase().includes(query) || 
      String(p.orderId || '').toLowerCase().includes(query) ||
      String(p.billingCompany || '').toLowerCase().includes(query) ||
      String(p.clientBillingEntity || '').toLowerCase().includes(query) ||
      String(csVal || '').toLowerCase().includes(query);
    
    // Conditions
    let matchesConditions = true;
    for (const cond of advancedFilters.conditions) {
       // Skip empty conditions
       if (!cond.value || (Array.isArray(cond.value) && !cond.value[0] && !cond.value[1])) {
         continue;
       }

       const fieldVal = cond.fieldId === 'csResponsible' 
         ? String(csVal || '') 
         : (cond.fieldId === 'status' ? resolvePaymentStatus(p) : String(p[cond.fieldId] || ''));
       if (cond.operator === 'Is') {
          if (fieldVal.toLowerCase() !== String(cond.value || '').toLowerCase()) matchesConditions = false;
       } else if (cond.operator === 'Is not') {
          if (fieldVal.toLowerCase() === String(cond.value || '').toLowerCase()) matchesConditions = false;
       } else if (cond.operator === 'Contains') {
          if (!fieldVal.toLowerCase().includes(String(cond.value || '').toLowerCase())) matchesConditions = false;
       } else if (cond.operator === 'Not Contains') {
          if (fieldVal.toLowerCase().includes(String(cond.value || '').toLowerCase())) matchesConditions = false;
       } else if (cond.operator === 'Between' && Array.isArray(cond.value)) {
          // date logic
          const d = new Date(fieldVal);
          const start = cond.value[0] ? new Date(cond.value[0]) : new Date('1900-01-01');
          const end = cond.value[1] ? new Date(cond.value[1]) : new Date('2100-01-01');
          if (d < start || d > end) matchesConditions = false;
       } else if (cond.operator === 'Before') {
          const d = new Date(fieldVal);
          if (d >= new Date(cond.value)) matchesConditions = false;
       } else if (cond.operator === 'After') {
          const d = new Date(fieldVal);
          if (d <= new Date(cond.value)) matchesConditions = false;
       } else if (cond.operator === 'Greater than') {
          if (Number(fieldVal) <= Number(cond.value)) matchesConditions = false;
       } else if (cond.operator === 'Less than') {
          if (Number(fieldVal) >= Number(cond.value)) matchesConditions = false;
       }
    }
    
    return matchesSearch && matchesConditions;
  });

  const filteredPaymentRecords = paymentRecords.filter(r => {
    // 1. Link Filter (from URL query, activeLinkFilter or View Payment Received)
    if (activeLinkFilter) {
      if (activeLinkFilter.orderId) {
        const targetOrder = String(activeLinkFilter.orderId).toLowerCase();
        const rOrder = String(r.orderId || '').toLowerCase();
        if (rOrder !== targetOrder && !rOrder.includes(targetOrder)) {
          return false;
        }
      }
      if (activeLinkFilter.invoiceId) {
        const targetInv = String(activeLinkFilter.invoiceId).toLowerCase();
        const rInvNum = String(r.invoiceNumber || '').toLowerCase();
        const rPayId = String(r.paymentId || '').toLowerCase();
        const rId = String(r.id || '').toLowerCase();
        if (rInvNum !== targetInv && !rInvNum.includes(targetInv) &&
            rPayId !== targetInv && !rPayId.includes(targetInv) &&
            rId !== targetInv) {
          return false;
        }
      }
    }

    // 2. Free text search
    const query = String(advancedFilters.searchText || '').toLowerCase();
    if (query) {
      const matchesSearch = 
        String(r.orderId || '').toLowerCase().includes(query) ||
        String(r.paymentId || '').toLowerCase().includes(query) ||
        String(r.invoiceNumber || '').toLowerCase().includes(query) ||
        String(r.receivedBank || '').toLowerCase().includes(query) ||
        String(r.currency || '').toLowerCase().includes(query) ||
        String(r.amount || '').toLowerCase().includes(query) ||
        String(r.remarks || '').toLowerCase().includes(query);
      if (!matchesSearch) return false;
    }

    // 3. Advanced Conditions
    for (const cond of advancedFilters.conditions) {
      if (!cond.value || (Array.isArray(cond.value) && !cond.value[0] && !cond.value[1])) {
        continue;
      }
      let fieldVal = '';
      if (cond.fieldId === 'invoiceId' || cond.fieldId === 'paymentId') {
        fieldVal = String(r.paymentId || '');
      } else {
        fieldVal = String(r[cond.fieldId] || '');
      }

      if (cond.operator === 'Is') {
        if (fieldVal !== cond.value) return false;
      } else if (cond.operator === 'Is not') {
        if (fieldVal === cond.value) return false;
      } else if (cond.operator === 'Contains') {
        if (!fieldVal.toLowerCase().includes((cond.value || '').toLowerCase())) return false;
      } else if (cond.operator === 'Not Contains') {
        if (fieldVal.toLowerCase().includes((cond.value || '').toLowerCase())) return false;
      }
    }

    return true;
  });

  // Pagination Logic
  const totalItems = filteredPayments.length;
  const totalPages = Math.ceil(totalItems / rowsPerPage);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const paginatedPayments = filteredPayments.slice(startIndex, startIndex + rowsPerPage);

  const totalBilled = filteredPayments.filter(p => resolvePaymentStatus(p) !== 'To be raised').reduce((sum, p) => sum + (Number(p.amountDueUsd) || 0), 0);
  const totalReceived = filteredPayments.reduce((sum, p) => sum + (Number(p.totalPaid) || 0), 0);
  const totalOverdue = filteredPayments.filter(p => p.overdueDays > 0).reduce((sum, p) => sum + (Number(p.dueAmount) || 0), 0);
  const toBeBilled = filteredPayments.filter(p => resolvePaymentStatus(p) === 'To be raised').reduce((sum, p) => sum + (Number(p.amountDueUsd) || 0), 0);

  const handleSaveEdit = (updatedPayment) => {
    const oldPayment = payments.find(p => p.id === updatedPayment.id);
    try {
      sendInvoiceEditedNotification(updatedPayment, 'Invoice details, schedule terms, or remarks updated');
    } catch (e) {
      console.error('Failed to dispatch invoice edited notification', e);
    }
    try {
      const changes = diffObjects(oldPayment || {}, updatedPayment, [
        { key: 'amountDue', label: 'Amount Due' },
        { key: 'currency', label: 'Currency' },
        { key: 'invoiceByDate', label: 'Invoice By Date' },
        { key: 'dueByDate', label: 'Due By Date' },
        { key: 'invoiceNumber', label: 'Invoice Number' },
        { key: 'invoiceDate', label: 'Invoice Date' },
        { key: 'remarks', label: 'Remarks' },
        { key: 'status', label: 'Status' }
      ]);
      logOrderActivity({
        orderId: updatedPayment.orderId,
        clientName: updatedPayment.clientName,
        orderName: updatedPayment.orderName,
        actionType: 'Invoice Updated',
        summary: `Updated invoice ${updatedPayment.invoiceNumber || updatedPayment.id} (${updatedPayment.clientName || 'Client'})`,
        changes,
        metadata: { paymentId: updatedPayment.id }
      });
    } catch (e) {
      console.error('Failed to log invoice edit', e);
    }
    setPayments(prev => {
      if (updatedPayment.contractId) {
        return prev.map(p => {
          if (p.id === updatedPayment.id) {
            return updatedPayment;
          }
          if (String(p.contractId) === String(updatedPayment.contractId)) {
            return {
              ...p,
              orderId: updatedPayment.orderId && updatedPayment.orderId !== 'Null' ? updatedPayment.orderId : 'Null',
              orderName: updatedPayment.orderName || ''
            };
          }
          return p;
        });
      }
      return prev.map(p => p.id === updatedPayment.id ? updatedPayment : p);
    });

    if (updatedPayment.contractId) {
      try {
        const contracts = JSON.parse(localStorage.getItem('division_contracts') || '[]');
        const updated = contracts.map(c => {
          if (String(c.id) === String(updatedPayment.contractId)) {
            return {
              ...c,
              orderId: updatedPayment.orderId && updatedPayment.orderId !== 'Null' ? updatedPayment.orderId : '',
              orderName: updatedPayment.orderName || ''
            };
          }
          return c;
        });
        localStorage.setItem('division_contracts', JSON.stringify(updated));
        window.dispatchEvent(new Event('storage'));
      } catch (e) {
        console.error("Failed to sync division_contracts on payment edit", e);
      }
    }
    setEditingPaymentId(null);
  };

  const handleDeletePayment = (paymentId) => {
    const target = payments.find(p => p.id === paymentId);
    if (target) {
      try {
        logOrderActivity({
          orderId: target.orderId,
          clientName: target.clientName,
          orderName: target.orderName,
          actionType: 'Invoice Deleted',
          summary: `Deleted invoice schedule row ${target.invoiceNumber || target.id} (${target.currency || 'USD'} ${Number(target.amountDue || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })})`,
          changes: [{ field: 'Status', from: target.status || 'Scheduled', to: 'Deleted' }],
          metadata: { paymentId }
        });
      } catch (e) {}
    }
    setPayments(prev => prev.filter(p => p.id !== paymentId));
    setEditingPaymentId(null);
  };

  return (
    <main className="main-content" style={{ paddingTop: '1rem', overflowX: 'hidden' }}>
      <div className="page-header" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1, maxWidth: '500px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.4rem' }}>Accounts Receivable</h1>
            <button
              type="button"
              onClick={() => setShowArGuide(prev => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.25rem 0.65rem',
                borderRadius: '9999px',
                fontSize: '0.76rem',
                fontWeight: '600',
                cursor: 'pointer',
                border: showArGuide ? '1px solid #0284c7' : '1px solid #cbd5e1',
                background: showArGuide ? '#e0f2fe' : '#f8fafc',
                color: showArGuide ? '#0369a1' : '#475569'
              }}
              title="Open plain-English guide to Accounts Receivable"
            >
              <i className='bx bx-help-circle' style={{ fontSize: '0.95rem' }}></i>
              {showArGuide ? 'Hide Guide' : 'Quick Guide'}
            </button>
          </div>
          
          <div className="table-toolbar" style={{ margin: 0 }}>
            <UniversalFilter 
              pageName="Client Payments"
              storageKey="client_payments_universal_filters"
              initialSearchText={activeLinkFilter?.orderId || (location.state?.filterOrderId ? String(location.state.filterOrderId) : '')}
              fields={[
                { id: 'clientName', label: 'Client Name', type: 'text' },
                { id: 'orderId', label: 'Order ID', type: 'text' },
                { id: 'csResponsible', label: 'CS Responsible', type: 'text' },
                { id: 'invoiceId', label: 'Invoice ID', type: 'text' },
                { id: 'corporateName', label: 'Corporate Name', type: 'text' },
                { id: 'billingCompany', label: 'Billing Company', type: 'text' },
                { id: 'taxAmount', label: 'Adjustment Amount', type: 'number' },
                { id: 'status', label: 'Status', type: 'select', options: ['To be raised', 'Payment pending', 'Partial', 'Received'] },
                { id: 'dueByDate', label: 'Due By Date', type: 'date' },
                { id: 'invoiceByDate', label: 'Invoice By Date', type: 'date' },
                { id: 'invoiceDate', label: 'Invoice Date', type: 'date' }
              ]}
              defaultFields={['clientName', 'status', 'dueByDate']}
              onApply={(conditions, searchText) => setAdvancedFilters({ conditions, searchText })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0', background: '#fff', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-sm)', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
          {[
            { label: 'Total Billed', value: totalBilled, color: 'var(--blue)', icon: 'bx-receipt', tip: 'Total USD value of invoices that have already been raised/sent to clients.' },
            { label: 'Total Received', value: totalReceived, color: 'var(--green)', icon: 'bx-check-circle', tip: 'Total USD money actually received from clients across all recorded payments.' },
            { label: 'Total Overdue', value: totalOverdue, color: 'var(--red)', icon: 'bx-error-circle', tip: 'Total unpaid USD amount whose Due By Date has already passed.' },
            { label: 'To Be Billed', value: toBeBilled, color: '#f59e0b', icon: 'bx-time', tip: 'Scheduled USD amount where the invoice has not been raised/uploaded yet.' },
          ].map((stat, i, arr) => (
            <div key={stat.label} style={{ display: 'flex', flexDirection: 'column', padding: '0.75rem 1.25rem', borderRight: i < arr.length - 1 ? '1px solid var(--border-color)' : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.2rem' }}>
                <i className={`bx ${stat.icon}`} style={{ fontSize: '0.9rem', color: stat.color }}></i>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>{stat.label}</span>
                <ArTooltip text={stat.tip} />
              </div>
              <strong style={{ fontSize: '1.05rem', color: stat.color }}>${Number(stat.value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>
            </div>
          ))}
        </div>
      </div>

      {/* Layman-Friendly Quick Guide Panel */}
      {showArGuide && (
        <div style={{
          background: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: '10px',
          padding: '1rem 1.25rem',
          marginBottom: '1.25rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem'
        }}>
          <div>
            <div style={{ fontWeight: '700', fontSize: '0.84rem', color: '#0f172a', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <i className='bx bx-calendar-plus' style={{ color: '#0284c7' }}></i> 1. Schedule Invoices
            </div>
            <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: '1.45' }}>
              Use <strong>Add Schedule</strong> or <strong>+ Add Row</strong> to plan when each client should be billed and how much is due.
            </div>
          </div>
          <div>
            <div style={{ fontWeight: '700', fontSize: '0.84rem', color: '#0f172a', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <i className='bx bx-file-blank' style={{ color: '#2563eb' }}></i> 2. Raise &amp; Upload Invoice
            </div>
            <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: '1.45' }}>
              Click the <strong>Upload / File</strong> icon in Actions to copy the billing message, preview a dummy invoice, or upload the raised invoice PDF &amp; number.
            </div>
          </div>
          <div>
            <div style={{ fontWeight: '700', fontSize: '0.84rem', color: '#0f172a', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <i className='bx bx-money' style={{ color: '#059669' }}></i> 3. Record Payment &amp; UTR
            </div>
            <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: '1.45' }}>
              Click the <strong>Add Payment</strong> ($) icon when money arrives. Enter the payment date, bank, amount, UTR reference, and any TDS deducted.
            </div>
          </div>
          <div>
            <div style={{ fontWeight: '700', fontSize: '0.84rem', color: '#0f172a', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <i className='bx bx-info-circle' style={{ color: '#d97706' }}></i> 4. Understand Statuses
            </div>
            <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: '1.45' }}>
              <strong>To be raised:</strong> Not billed yet • <strong>Payment pending:</strong> Billed, awaiting money • <strong>Partial:</strong> Part paid • <strong>Received:</strong> Fully paid.
            </div>
          </div>
        </div>
      )}

      {/* Tabs and Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #cbd5e1', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ display: 'flex', gap: '0.25rem' }}>
          <button 
            style={{ 
              padding: '0.65rem 1.25rem', 
              background: 'none', 
              border: 'none', 
              borderBottom: activeTab === 'billing' ? '2px solid #0ea5e9' : '2px solid transparent',
              color: activeTab === 'billing' ? '#0ea5e9' : '#64748b',
              fontWeight: activeTab === 'billing' ? '600' : '500',
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '0.5rem'
            }}
            onClick={() => setActiveTab('billing')}
          >
            <i className='bx bx-table'></i>
            Billing and Payment
            <ArTooltip text="Shows all scheduled and raised client invoices, amounts due, and current payment status." />
            <span style={{ background: activeTab === 'billing' ? '#0ea5e9' : '#e2e8f0', color: activeTab === 'billing' ? 'white' : '#64748b', borderRadius: '10px', padding: '0.1rem 0.5rem', fontSize: '0.72rem', fontWeight: '700' }}>{payments.length}</span>
          </button>
          <button 
            style={{ 
              padding: '0.65rem 1.25rem', 
              background: 'none', 
              border: 'none', 
              borderBottom: activeTab === 'records' ? '2px solid #0ea5e9' : '2px solid transparent',
              color: activeTab === 'records' ? '#0ea5e9' : '#64748b',
              fontWeight: activeTab === 'records' ? '600' : '500',
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '0.5rem'
            }}
            onClick={() => setActiveTab('records')}
          >
            <i className='bx bx-money-withdraw'></i>
            Payment Records
            <ArTooltip text="A transaction-by-transaction log of every payment and TDS deduction received from clients." />
            <span style={{ background: activeTab === 'records' ? '#0ea5e9' : '#e2e8f0', color: activeTab === 'records' ? 'white' : '#64748b', borderRadius: '10px', padding: '0.1rem 0.5rem', fontSize: '0.72rem', fontWeight: '700' }}>{paymentRecords.length}</span>
          </button>
        </div>

        {/* Right side controls: Item count & Columns Button */}
        {activeTab === 'billing' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingBottom: '0.35rem', position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#64748b', fontSize: '0.85rem' }}>
              <span style={{ height: '14px', width: '1px', background: '#cbd5e1', display: 'inline-block' }}></span>
              <span><strong style={{ color: '#0f172a' }}>{filteredPayments.length}</strong> {filteredPayments.length === 1 ? 'item' : 'items'}</span>
            </div>
            
            <div ref={columnManagerRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowColumnManager(prev => !prev)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  background: showColumnManager ? '#f1f5f9' : '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '0.4rem 0.75rem',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  color: '#334155',
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                  transition: 'all 0.15s ease'
                }}
              >
                <i className='bx bx-columns' style={{ fontSize: '1rem', color: '#475569' }}></i>
                <span>Columns</span>
              </button>

              {showColumnManager && (
                <div style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  width: '240px',
                  background: '#ffffff',
                  borderRadius: '8px',
                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 8px 10px -6px rgba(0, 0, 0, 0.2)',
                  border: '1px solid #cbd5e1',
                  zIndex: 1000,
                  overflow: 'hidden'
                }}>
                  {/* Dark Popover Header matching reference image */}
                  <div style={{
                    background: '#0a192f',
                    padding: '0.65rem 0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderBottom: '1px solid #1e293b'
                  }}>
                    <div>
                      <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', fontWeight: '700' }}>
                        COLUMNS
                      </div>
                      <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#ffffff' }}>
                        {visibleColumns.length}/{DEFAULT_BILLING_COLUMNS.length} visible
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setVisibleColumns(DEFAULT_BILLING_COLUMNS.map(c => c.id));
                      }}
                      style={{
                        background: 'rgba(255, 255, 255, 0.12)',
                        border: '1px solid rgba(255, 255, 255, 0.2)',
                        borderRadius: '4px',
                        padding: '0.2rem 0.55rem',
                        color: '#93c5fd',
                        fontSize: '0.72rem',
                        fontWeight: '600',
                        cursor: 'pointer'
                      }}
                    >
                      Show all
                    </button>
                  </div>

                  {/* Checkbox items */}
                  <div style={{ maxHeight: '280px', overflowY: 'auto', padding: '0.4rem 0' }}>
                    {DEFAULT_BILLING_COLUMNS.map(col => {
                      const isChecked = visibleColumns.includes(col.id);
                      return (
                        <div
                          key={col.id}
                          onClick={() => {
                            if (isChecked) {
                              if (visibleColumns.length <= 1) return; // Keep at least one
                              setVisibleColumns(prev => prev.filter(id => id !== col.id));
                            } else {
                              setVisibleColumns(prev => [...prev, col.id]);
                            }
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.65rem',
                            padding: '0.45rem 0.85rem',
                            cursor: 'pointer',
                            userSelect: 'none',
                            fontSize: '0.82rem',
                            color: '#1e293b',
                            fontWeight: '500',
                            transition: 'background 0.15s ease'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                        >
                          <div style={{
                            width: '18px',
                            height: '18px',
                            borderRadius: '4px',
                            backgroundColor: isChecked ? '#0c2340' : '#ffffff',
                            border: isChecked ? '1px solid #0c2340' : '1.5px solid #cbd5e1',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}>
                            {isChecked && <i className='bx bx-check' style={{ color: '#ffffff', fontSize: '14px', fontWeight: 'bold' }}></i>}
                          </div>
                          <span>{col.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Active Link Filter Banner */}
      {activeLinkFilter && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: activeLinkFilter.type === 'received' ? '#f0fdf4' : '#fffbeb',
          border: `1px solid ${activeLinkFilter.type === 'received' ? '#bbf7d0' : '#fde68a'}`,
          borderRadius: '8px',
          padding: '0.65rem 1rem',
          marginBottom: '1.25rem',
          fontSize: '0.85rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <i className={`bx ${activeLinkFilter.type === 'received' ? 'bx-check-circle' : 'bx-time-five'}`} style={{ fontSize: '1.3rem', color: activeLinkFilter.type === 'received' ? '#16a34a' : '#d97706' }}></i>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: '600', color: '#0f172a' }}>
                Filtered by {activeLinkFilter.type === 'received' ? 'Payments Received' : 'Amount Due'}:
              </span>
              {activeLinkFilter.orderId && (
                <span style={{ padding: '0.2rem 0.55rem', background: '#ffffff', borderRadius: '4px', border: '1px solid #cbd5e1', fontWeight: '700', color: '#0284c7' }}>
                  Order #{activeLinkFilter.orderId}
                </span>
              )}
              {activeLinkFilter.invoiceId && (
                <span style={{ padding: '0.2rem 0.55rem', background: '#ecfdf5', borderRadius: '4px', border: '1px solid #a7f3d0', fontWeight: '700', color: '#047857' }} title={activeLinkFilter.invoiceId}>
                  Invoice: {activeLinkFilter.invoiceId}
                </span>
              )}
              {activeLinkFilter.invoiceId && activeLinkFilter.orderId && (
                <button
                  type="button"
                  onClick={() => setActiveLinkFilter(prev => ({ ...prev, invoiceId: null }))}
                  style={{ background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', textDecoration: 'underline', fontSize: '0.8rem', fontWeight: '600' }}
                  title="Switch to viewing all records for this order"
                >
                  View all for Order #{activeLinkFilter.orderId}
                </button>
              )}
              <span style={{ color: '#64748b', fontSize: '0.82rem' }}>
                ({activeTab === 'records' ? filteredPaymentRecords.length : filteredPayments.length} record{((activeTab === 'records' ? filteredPaymentRecords.length : filteredPayments.length) !== 1) ? 's' : ''})
              </span>
            </div>
          </div>
          <button
            onClick={() => {
              setActiveLinkFilter(null);
              navigate('/client-payments', { replace: true, state: {} });
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '0.3rem 0.75rem',
              fontSize: '0.8rem',
              fontWeight: '600',
              color: '#475569',
              cursor: 'pointer'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#0f172a'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.color = '#475569'; }}
          >
            <i className='bx bx-x' style={{ fontSize: '1.1rem' }}></i> Clear Filter
          </button>
        </div>
      )}

      {activeTab === 'billing' ? (
      <div className="table-container" style={{ overflowX: 'auto' }}>
        <table className="data-table" style={{ minWidth: '1600px' }}>
          <thead>
            <tr>
              {visibleColumns.includes('clientName') && <th>CLIENT NAME <ArTooltip text="The corporate client company being billed." /></th>}
              {visibleColumns.includes('orderId') && <th>ORDER ID <ArTooltip text="Unique ID of the client order linked to this invoice. Click to open order details." /></th>}
              {visibleColumns.includes('csResponsible') && <th>CS RESPONSIBLE <ArTooltip text="Primary Customer Success owner managing this client account." /></th>}
              {visibleColumns.includes('billingCompany') && <th>BILLING COMPANY <ArTooltip text="Internal entity or client billing entity name on the invoice." /></th>}
              {visibleColumns.includes('amountDueUsd') && <th>AMOUNT DUE $ <ArTooltip text="Base invoice amount converted into US Dollars (USD) before adjustments." /></th>}
              {visibleColumns.includes('amountDue') && <th>AMOUNT DUE <ArTooltip text="Original invoice amount in the client's contract currency." /></th>}
              {visibleColumns.includes('taxAmount') && <th>ADJUSTMENT AMOUNT <ArTooltip text="Taxes (GST/VAT), discounts, or extra charges applied to the base amount. Click info icon for breakdown." /></th>}
              {visibleColumns.includes('currency') && <th>CURRENCY <ArTooltip text="Currency in which this invoice is billed (e.g., USD, EUR, INR, AED)." /></th>}
              {visibleColumns.includes('invoiceByDate') && <th>INVOICE BY DATE <ArTooltip text="Planned date by when the invoice should be raised and sent to the client." /></th>}
              {visibleColumns.includes('dueByDate') && <th>DUE BY DATE <ArTooltip text="Final deadline by when the client is expected to pay this invoice." /></th>}
              {visibleColumns.includes('invoiceDate') && <th>INVOICE DATE <ArTooltip text="Actual date on which the invoice was officially raised/uploaded." /></th>}
              {visibleColumns.includes('invoiceLink') && <th>INVOICE LINK <ArTooltip text="Uploaded invoice PDF filename or document link." /></th>}
              {visibleColumns.includes('totalPaid') && <th>TOTAL PAID $ <ArTooltip text="Total USD amount already received against this invoice so far." /></th>}
              {visibleColumns.includes('dueAmount') && <th>DUE (AMOUNT) <ArTooltip text="Remaining unpaid balance in USD still owed by the client." /></th>}
              {visibleColumns.includes('overdueDays') && <th>STATUS <ArTooltip text="Current state: To be raised, Payment pending, Partial, or Received (plus overdue days if late)." /></th>}
              {visibleColumns.includes('actions') && <th style={{ minWidth: '140px' }}>ACTIONS <ArTooltip text="Manage/upload invoice, record payment, edit schedule details, or view notifications & comments." /></th>}
            </tr>
          </thead>
          <tbody>
            {paginatedPayments.map((p) => {
              const csPerson = getCsForPayment(p);
              return (
              <tr key={p.id}>
                {visibleColumns.includes('clientName') && (
                  <td className="event-name">
                    <span
                      onClick={() => {
                        const clientObj = getClientInfo(p.clientName);
                        const clientId = clientObj?.id || p.clientId || '1';
                        navigate(`/corporate/edit?id=${clientId}`, { state: { client: clientObj } });
                      }}
                      style={{ color: '#0284c7', cursor: 'pointer', fontWeight: '600' }}
                      onMouseEnter={(e) => e.currentTarget.style.textDecoration = 'underline'}
                      onMouseLeave={(e) => e.currentTarget.style.textDecoration = 'none'}
                      title={`Edit Corporate / Client: ${p.clientName}`}
                    >
                      {p.clientName}
                    </span>
                  </td>
                )}
                {visibleColumns.includes('orderId') && (
                  <td>
                    {p.orderId && p.orderId !== 'Null' ? (
                      <span
                        onClick={() => {
                          navigate(`/corporate/division/order/edit/${p.orderId}`, { 
                            state: { 
                              edit: true, 
                              orderId: p.orderId, 
                              clientName: p.clientName 
                            } 
                          });
                        }}
                        style={{ color: '#0284c7', cursor: 'pointer', fontWeight: '700' }}
                        onMouseEnter={(e) => e.currentTarget.style.textDecoration = 'underline'}
                        onMouseLeave={(e) => e.currentTarget.style.textDecoration = 'none'}
                        title={`Edit Order #${p.orderId}`}
                      >
                        {p.orderId}
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic', background: '#f8fafc', padding: '0.2rem 0.5rem', borderRadius: '4px', border: '1px dashed #cbd5e1', fontSize: '0.78rem' }}>
                        Null
                      </span>
                    )}
                  </td>
                )}
                {visibleColumns.includes('csResponsible') && (
                  <td>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span style={{ background: '#f8fafc', color: '#1e293b', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.82rem', fontWeight: '600', border: '1px solid #e2e8f0' }}>
                        {csPerson}
                      </span>
                    </div>
                  </td>
                )}
                {visibleColumns.includes('billingCompany') && (
                  <td>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span style={{ background: '#f1f5f9', color: '#0f172a', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.8rem', fontWeight: '600' }}>
                        {p.clientBillingEntity || p.billingCompany}
                      </span>
                      {p.splitPercentage && p.splitPercentage < 100 && (
                        <span style={{ background: '#dbeafe', color: '#1e40af', padding: '0.1rem 0.35rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: '700' }}>
                          {p.splitPercentage}%
                        </span>
                      )}
                    </div>
                  </td>
                )}
                {visibleColumns.includes('amountDueUsd') && (
                  <td><strong className="text-blue">${Number(p.amountDueUsd || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong></td>
                )}
                {visibleColumns.includes('amountDue') && (
                  <td>{Number(p.amountDue || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
                )}
                {visibleColumns.includes('taxAmount') && (
                  <td>
                    {(() => {
                      const adjVal = resolveAdjustmentDisplay(p);
                      if (adjVal !== undefined && adjVal !== null && adjVal !== '' && !isNaN(Number(adjVal)) && Number(adjVal) !== 0) {
                        const num = Number(adjVal);
                        const isPositive = num > 0;
                        return (
                          <AdjustmentBadgeWithTooltip p={p} num={num} isPositive={isPositive} />
                        );
                      }
                      return <span style={{ color: '#94a3b8' }}>—</span>;
                    })()}
                  </td>
                )}
                {visibleColumns.includes('currency') && (
                  <td>{p.currency}</td>
                )}
                {visibleColumns.includes('invoiceByDate') && (
                  <td>{p.invoiceByDate}</td>
                )}
                {visibleColumns.includes('dueByDate') && (
                  <td>{p.dueByDate}</td>
                )}
                {visibleColumns.includes('invoiceDate') && (
                  <td>{p.invoiceDate}</td>
                )}
                {visibleColumns.includes('invoiceLink') && (
                  <td>
                    {p.invoiceLink ? (
                      <a href="#" style={{ color: 'var(--primary)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                        <i className='bx bxs-file-pdf'></i> {p.invoiceLink}
                      </a>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                )}
                {visibleColumns.includes('totalPaid') && (
                  <td><strong className="text-green">${Number(p.totalPaid || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong></td>
                )}
                {visibleColumns.includes('dueAmount') && (
                  <td>
                    <span style={{ color: p.dueAmount > 0 ? 'var(--red)' : 'var(--text-main)', fontWeight: p.dueAmount > 0 ? '600' : '400' }}>
                      ${Number(p.dueAmount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </span>
                  </td>
                )}
                {visibleColumns.includes('overdueDays') && (
                  <td>
                    {(() => {
                      const status = resolvePaymentStatus(p);
                      const cfg = {
                        'To be raised':    { bg: '#fef9c3', color: '#a16207', icon: 'bx-time' },
                        'Payment pending': { bg: '#e0f2fe', color: '#0369a1', icon: 'bx-time-five' },
                        'Partial':         { bg: '#fff7ed', color: '#c2410c', icon: 'bx-minus-circle' },
                        'Received':        { bg: '#dcfce7', color: '#15803d', icon: 'bx-check-circle' },
                      }[status] || { bg: '#f1f5f9', color: '#475569', icon: 'bx-circle' };
                      return (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: cfg.bg, color: cfg.color, padding: '0.2rem 0.6rem', borderRadius: '20px', fontSize: '0.75rem', fontWeight: '600', whiteSpace: 'nowrap' }}>
                          <i className={`bx ${cfg.icon}`}></i>{status}
                        </span>
                      );
                    })()}
                  </td>
                )}
                {visibleColumns.includes('actions') && (
                  <td className="actions" style={{ gap: '0.35rem' }}>
                    <button className="action-btn edit" title="Edit" style={{ border: '1px solid #e2e8f0', borderRadius: '5px', padding: '0.3rem 0.5rem', background: '#fff', cursor: resolvePaymentStatus(p) !== 'To be raised' ? 'not-allowed' : 'pointer', color: '#64748b', opacity: resolvePaymentStatus(p) !== 'To be raised' ? 0.4 : 1 }} disabled={resolvePaymentStatus(p) !== 'To be raised'} onClick={() => setEditingPaymentId(p.id)}>
                      <i className='bx bx-pencil'></i>
                    </button>
                    <button title="Add Payment" style={{ border: '1px solid #bbf7d0', borderRadius: '5px', padding: '0.3rem 0.5rem', background: '#f0fdf4', cursor: 'pointer', color: '#16a34a', display: 'inline-flex', alignItems: 'center' }} onClick={() => setActivePaymentId(p.id)}>
                      <i className='bx bx-money'></i>
                    </button>
                    <button title="Upload Invoice" style={{ border: '1px solid #bfdbfe', borderRadius: '5px', padding: '0.3rem 0.5rem', background: '#eff6ff', cursor: 'pointer', color: '#2563eb', display: 'inline-flex', alignItems: 'center' }} onClick={() => setActiveUploadId(p.id)}>
                      <i className='bx bx-file-blank'></i>
                    </button>
                    <button 
                      title="Notifications & Comments" 
                      onClick={() => setActiveNotificationPayment(p)}
                      style={{ 
                        position: 'relative', 
                        border: '1px solid #c7d2fe', 
                        borderRadius: '5px', 
                        padding: '0.3rem 0.5rem', 
                        background: '#eef2ff', 
                        cursor: 'pointer', 
                        color: '#4f46e5', 
                        display: 'inline-flex', 
                        alignItems: 'center', 
                        justifyContent: 'center' 
                      }}
                    >
                      <i className='bx bx-bell'></i>
                      {(() => {
                        const unread = getInvoiceUnreadCount(p.id || p.invoiceNumber);
                        if (unread > 0) {
                          return (
                            <span style={{
                              position: 'absolute',
                              top: '-6px',
                              right: '-6px',
                              background: '#ef4444',
                              color: '#ffffff',
                              fontSize: '0.62rem',
                              fontWeight: '700',
                              borderRadius: '999px',
                              padding: '0.1rem 0.35rem',
                              lineHeight: 1,
                              minWidth: '14px',
                              textAlign: 'center',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                            }}>
                              {unread}
                            </span>
                          );
                        }
                        return null;
                      })()}
                    </button>
                  </td>
                )}
              </tr>
            );
            })}
            {filteredPayments.length === 0 && (
              <tr>
                <td colSpan={visibleColumns.length || 15} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
                  {activeLinkFilter ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                      <i className='bx bx-search-alt' style={{ fontSize: '2rem', color: '#94a3b8' }}></i>
                      <div style={{ fontWeight: '600', color: '#0f172a' }}>
                        No {activeLinkFilter.type === 'received' ? 'received payments' : 'due payments'} found for Order #{activeLinkFilter.orderId}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                        This order does not have any {activeLinkFilter.type === 'received' ? 'received payments recorded' : 'pending or due invoices'}.
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                        <button
                          onClick={() => {
                            setInitialScheduleSelection({ orderId: activeLinkFilter.orderId });
                            setAddModalMode('schedule');
                            setIsAddScheduleOpen(true);
                          }}
                          style={{ padding: '0.4rem 0.85rem', background: '#0ea5e9', color: 'white', border: 'none', borderRadius: '6px', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer' }}
                        >
                          <i className='bx bx-calendar-plus'></i> Add Schedule for Order #{activeLinkFilter.orderId}
                        </button>
                        <button
                          onClick={() => {
                            setActiveLinkFilter(null);
                            navigate('/client-payments', { replace: true, state: {} });
                          }}
                          style={{ padding: '0.4rem 0.85rem', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.8rem', fontWeight: '600', color: '#64748b', cursor: 'pointer' }}
                        >
                          Clear Filter
                        </button>
                      </div>
                    </div>
                  ) : (
                    'No records found matching your criteria.'
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        
        {/* ADD ROW & ADD SCHEDULE BUTTONS */}
        <div style={{ display: 'flex', gap: '1rem', padding: '1rem', background: '#fff', borderTop: '1px solid var(--border-color)' }}>
          <button 
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'white', color: '#0ea5e9', border: '1px dashed #0ea5e9', padding: '0.5rem 1rem', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}
            onClick={() => { setAddModalMode('row'); setIsAddScheduleOpen(true); }}
          >
            <i className='bx bx-plus'></i> Add Row
          </button>
          
          <button 
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#0ea5e9', color: 'white', border: 'none', padding: '0.5rem 1rem', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}
            onClick={() => { setAddModalMode('schedule'); setIsAddScheduleOpen(true); }}
          >
            <i className='bx bx-calendar-plus'></i> Add Schedule
          </button>
        </div>

        {totalItems > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', borderTop: '1px solid var(--border-color)', background: '#fff' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              <span>
                Showing {startIndex + 1} to {Math.min(startIndex + rowsPerPage, totalItems)} of {totalItems} entries
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label>Rows per page:</label>
                <select 
                  className="form-control" 
                  style={{ width: 'auto', padding: '0.25rem 0.5rem' }}
                  value={rowsPerPage} 
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                >
                  <option value={15}>15</option>
                  <option value={30}>30</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button 
                className="btn-outline" 
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                disabled={currentPage === 1} 
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button 
                className="btn-outline" 
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                disabled={currentPage === totalPages || totalPages === 0} 
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
      ) : (
      <div className="table-container" style={{ overflowX: 'auto' }}>
        <table className="data-table" style={{ minWidth: '1200px' }}>
          <thead>
            <tr>
              <th>ENTRY DATE <ArTooltip text="Date when this payment record was entered into the system." /></th>
              <th>PAYMENT DATE <ArTooltip text="Actual date on which the client transferred the money." /></th>
              <th>RECEIVED BANK <ArTooltip text="Bank account where the client's payment was received (or TDS deduction)." /></th>
              <th>INVOICE NUMBER <ArTooltip text="Invoice number or document associated with this payment." /></th>
              <th>ORDER ID <ArTooltip text="Order ID linked to this payment. Click to open the order." /></th>
              <th>INVOICE ID <ArTooltip text="Internal schedule/invoice line ID for tracking." /></th>
              <th>AMOUNT <ArTooltip text="Amount received in the payment's original currency." /></th>
              <th>CURRENCY <ArTooltip text="Currency in which the client paid." /></th>
              <th>AMOUNT IN USD <ArTooltip text="Converted US Dollar value of this payment." /></th>
              <th style={{ minWidth: '180px' }}>REMARKS <ArTooltip text="Notes about this payment (e.g., TDS/Withholding Tax or bank reference). Click pencil to edit." /></th>
              <th style={{ minWidth: '150px', textAlign: 'center' }}>ACTION <ArTooltip text="Request a change or deletion for this recorded payment." /></th>
            </tr>
          </thead>
          <tbody>
            {filteredPaymentRecords.map((r, i) => (
              <tr key={i}>
                <td>{r.entryDate}</td>
                <td>{r.paymentDate}</td>
                <td>{r.receivedBank || '-'}</td>
                <td><span style={{ color: '#0ea5e9', fontWeight: '500' }}>{r.invoiceNumber}</span></td>
                <td>
                  <span
                    onClick={() => {
                      navigate(`/corporate/division/order/edit/${r.orderId}`, { 
                        state: { 
                          edit: true, 
                          orderId: r.orderId 
                        } 
                      });
                    }}
                    style={{ color: '#0284c7', cursor: 'pointer', fontWeight: '700' }}
                    onMouseEnter={(e) => e.currentTarget.style.textDecoration = 'underline'}
                    onMouseLeave={(e) => e.currentTarget.style.textDecoration = 'none'}
                    title={`Edit Order #${r.orderId}`}
                  >
                    {r.orderId}
                  </span>
                </td>
                <td>
                  <span 
                    style={{ background: '#f1f5f9', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.8rem', cursor: 'pointer', color: '#0369a1', fontWeight: '500' }}
                    title={`Click to filter by Invoice ID: ${r.paymentId}`}
                    onClick={() => {
                      setActiveLinkFilter({ orderId: r.orderId, invoiceId: r.paymentId, type: 'received' });
                    }}
                  >
                    {r.paymentId}
                  </span>
                </td>
                <td><strong>{Number(r.amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong></td>
                <td>{r.currency}</td>
                <td><strong className="text-green">${Number(r.amountInUSD || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong></td>
                <td style={{ minWidth: '180px' }}>
                  {editingRemarksRowId === (r.id || i) ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <input 
                        type="text" 
                        autoFocus
                        value={editingRemarksValue}
                        onChange={(e) => setEditingRemarksValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRemarks(r.id || i);
                          if (e.key === 'Escape') setEditingRemarksRowId(null);
                        }}
                        placeholder="Enter remarks..."
                        style={{
                          padding: '0.3rem 0.5rem',
                          fontSize: '0.8rem',
                          borderRadius: '4px',
                          border: '1px solid #0284c7',
                          outline: 'none',
                          width: '100%',
                          color: '#0f172a'
                        }}
                      />
                      <button 
                        type="button"
                        onClick={() => handleSaveRemarks(r.id || i)}
                        style={{ background: '#059669', color: 'white', border: 'none', borderRadius: '4px', padding: '0.3rem 0.45rem', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                        title="Save"
                      >
                        <i className='bx bx-check'></i>
                      </button>
                      <button 
                        type="button"
                        onClick={() => setEditingRemarksRowId(null)}
                        style={{ background: '#f1f5f9', color: '#64748b', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '0.3rem 0.45rem', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                        title="Cancel"
                      >
                        <i className='bx bx-x'></i>
                      </button>
                    </div>
                  ) : (
                    <div 
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', cursor: 'pointer', padding: '0.2rem 0.4rem', borderRadius: '4px', transition: 'background 0.15s ease' }}
                      onClick={() => {
                        setEditingRemarksRowId(r.id || i);
                        setEditingRemarksValue(r.remarks || '');
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                      title="Click to edit Remarks"
                    >
                      {r.remarks ? (
                        <span style={{
                          fontSize: '0.8rem',
                          fontWeight: r.remarks.includes('TDS') ? '600' : '500',
                          color: r.remarks.includes('TDS') ? '#c2410c' : '#334155',
                          background: r.remarks.includes('TDS') ? '#ffedd5' : 'transparent',
                          padding: r.remarks.includes('TDS') ? '0.15rem 0.45rem' : '0',
                          borderRadius: '4px'
                        }}>
                          {r.remarks}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem', fontStyle: 'italic' }}>
                          Add remarks...
                        </span>
                      )}
                      <i className='bx bx-pencil' style={{ color: '#94a3b8', fontSize: '0.9rem', flexShrink: 0 }}></i>
                    </div>
                  )}
                </td>
                <td style={{ textAlign: 'center' }}>
                  {r.changeRequest ? (
                    <button
                      onClick={() => handleOpenChangeRequestModal(r)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.28rem 0.65rem',
                        borderRadius: '6px',
                        fontSize: '0.78rem',
                        fontWeight: '600',
                        border: r.changeRequest.requestType === 'Delete' ? '1px solid #fecaca' : '1px solid #bfdbfe',
                        background: r.changeRequest.requestType === 'Delete' ? '#fef2f2' : '#eff6ff',
                        color: r.changeRequest.requestType === 'Delete' ? '#dc2626' : '#2563eb',
                        cursor: 'pointer'
                      }}
                      title={`Change Request: ${r.changeRequest.requestType}`}
                    >
                      <i className={`bx ${r.changeRequest.requestType === 'Delete' ? 'bx-trash' : 'bx-edit-alt'}`}></i>
                      <span>{r.changeRequest.requestType === 'Delete' ? 'Delete Requested' : 'Change Requested'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleOpenChangeRequestModal(r)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.28rem 0.65rem',
                        fontSize: '0.78rem',
                        fontWeight: '600',
                        borderRadius: '6px',
                        color: '#0284c7',
                        border: '1px solid #bae6fd',
                        background: '#f0f9ff',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#e0f2fe'; e.currentTarget.style.borderColor = '#0284c7'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = '#f0f9ff'; e.currentTarget.style.borderColor = '#bae6fd'; }}
                      title="Request Change or Deletion"
                    >
                      <i className='bx bx-edit' style={{ fontSize: '0.95rem' }}></i>
                      <span>Request Change</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filteredPaymentRecords.length === 0 && (
              <tr>
                <td colSpan="11" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  No payment records found{activeLinkFilter?.orderId ? ` for Order #${activeLinkFilter.orderId}` : ''}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}

      {/* Filter Right Sidebar */}


      <EditPaymentModal 
        isOpen={!!editingPaymentId}
        onClose={() => setEditingPaymentId(null)}
        payment={payments.find(p => p.id === editingPaymentId)}
        onSave={handleSaveEdit}
        onDelete={handleDeletePayment}
      />


      {/* Manage Invoice Modal (Upload + Billing Message) */}
      {activeUploadId !== null && (() => {
        const payment = payments.find(p => p.id === activeUploadId);
        if (!payment) return null;
        
        let orderDetails = null;
        if (payment.orderId) {
          try {
            const saved = localStorage.getItem('division_orders');
            if (saved) {
              const orders = JSON.parse(saved);
              orderDetails = Array.isArray(orders) ? orders.find(o => String(o.id) === String(payment.orderId)) : null;
            }
          } catch (e) {}
        }

        let contract = null;
        try {
          const contracts = JSON.parse(localStorage.getItem('division_contracts') || '[]');
          if (payment.contractId) {
            contract = contracts.find(c => String(c.id) === String(payment.contractId)) || null;
          }
          if (!contract && payment.contractName) {
            contract = contracts.find(c => 
              (c.companyName && c.companyName.toLowerCase().includes(payment.contractName.toLowerCase())) ||
              (c.name && c.name.toLowerCase().includes(payment.contractName.toLowerCase()))
            ) || null;
          }
          if (!contract && payment.clientName) {
            contract = contracts.find(c => 
              (c.companyName && (c.companyName.toLowerCase().includes(payment.clientName.toLowerCase()) || payment.clientName.toLowerCase().includes(c.companyName.toLowerCase()))) ||
              (c.name && (c.name.toLowerCase().includes(payment.clientName.toLowerCase()) || payment.clientName.toLowerCase().includes(c.name.toLowerCase())))
            ) || null;
          }
          if (!contract && payment.orderId && payment.orderId !== 'Null') {
            contract = contracts.find(c => String(c.orderId) === String(payment.orderId)) || null;
          }
        } catch (e) {}

        const handleCopy = () => {
          const billing = orderDetails?.billingDetails || {};
          const clientBillingEntity = payment.clientBillingEntity || contract?.companyName || billing.billingEntity || payment.billingCompany || '—';
          const clientTaxDetails    = payment.clientTaxDetails || contract?.taxDetails || (contract?.companyEntities?.[0]?.taxDetails) || billing.taxDetails || '—';
          const contractCurrency    = contract?.contractCurrency || billing.clientCurrency || payment.currency || 'EUR';
          const rawContractVal      = contract?.contractValue ?? billing.contractValue ?? payment.contractValue ?? payment.amountDue;
          const contractValue       = rawContractVal ? `${contractCurrency} ${Number(rawContractVal).toLocaleString('en-US', { maximumFractionDigits: 2 })}` : '—';
          const rawInvoiceVal       = payment.amountDue || contract?.contractValue || 0;
          const invoiceCurrency     = payment?.currency || contractCurrency || 'EUR';

          const isTaxIncluded       = !!(payment.includingTax !== undefined ? payment.includingTax : (contract?.includingTax !== undefined ? contract.includingTax : billing.includingTax));
          const taxStatusText       = isTaxIncluded ? 'Included in Invoice Value' : 'Excluded';

          const rawTaxAdjustments   = (payment.taxAdjustments && payment.taxAdjustments.length > 0) ? payment.taxAdjustments : (contract?.taxAdjustments || []);
          const calc = calculateTaxAdjustments(rawInvoiceVal, rawTaxAdjustments, isTaxIncluded);

          const invoiceValue        = `${invoiceCurrency} ${Number(calc.finalAmountDue).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
          const invoiceDate         = payment.invoiceByDate || contract?.billingDate || '—';
          const dueByDate           = payment.dueByDate || '—';
          const servicePeriod       = `${contract?.paymentDueDays ?? billing.paymentDueDays ?? payment.paymentDueDays ?? 15} days`;
          const billFrom            = contract?.billFrom || payment.billingCompany || billing.billingCompany || 'MCC';
          const receivingBank       = payment.receivingBankName || contract?.receivingBankName || billing.receivingBank || 'AirWallex';
          const bankDetailsLink     = payment.bankDetailsLink || contract?.bankDetailsLink || billing.bankDetailsLink || null;
          const remarks             = payment.remarks || contract?.remarks || `Invoice for ${clientBillingEntity} - ${contractCurrency} ${Number(calc.finalAmountDue || rawContractVal || 0).toLocaleString()}`;

          const messageLines = [
            'Billing Message',
            '─────────────────────────────',
            `Client Billing Entity Name : ${clientBillingEntity}`,
            `Client Tax Details         : ${clientTaxDetails}`,
            `Contract Billing Currency  : ${contractCurrency}`,
            `Contract Value             : ${contractValue}`,
            '',
            'Current Invoice',
            '─────────────────────────────',
            `Invoice Value              : ${invoiceValue}`,
            `Invoice Date               : ${invoiceDate}`,
            `Due By Date                : ${dueByDate}`,
            `Remarks                    : ${remarks}`,
            `Service Period             : ${servicePeriod}`,
            `Bill From / Bank           : ${billFrom} (${receivingBank})`,
            bankDetailsLink ? `Bank Details Link          : ${bankDetailsLink}` : null,
            '',
            'Amount Details',
            '─────────────────────────────',
            'Particulars | Details | % | Amount'
          ];

          messageLines.push(`Base Amount : — | — | ${Number(calc.baseAmount).toFixed(2)} ${invoiceCurrency}`);

          const taxRows = (calc.calculatedItems || []).filter(item => {
            const t = (item.type || '').toLowerCase();
            return (t.includes('tax') && !t.includes('withhold') && !t.includes('wht')) || t.includes('gst') || t.includes('vat');
          });
          const deductRows = (calc.calculatedItems || []).filter(item => (item.type || '').toLowerCase().includes('deduct'));
          const adjRows = (calc.calculatedItems || []).filter(item => (item.type || '').toLowerCase().includes('adjust'));
          const whtRows = (calc.calculatedItems || []).filter(item => {
            const t = (item.type || '').toLowerCase();
            return t.includes('withhold') || t.includes('wht');
          });

          taxRows.forEach(item => {
            messageLines.push(`Tax${item.details ? ` (${item.details})` : ''} : ${Number(item.impactAmount || 0).toFixed(2)} | ${item.percentage ? item.percentage + '%' : '—'} |`);
          });
          deductRows.forEach(item => {
            messageLines.push(`Deduction${item.details ? ` (${item.details})` : ''} : -${Math.abs(item.impactAmount || 0).toFixed(2)} | ${item.percentage ? item.percentage + '%' : '—'} |`);
          });
          adjRows.forEach(item => {
            messageLines.push(`Adjustments${item.details ? ` (${item.details})` : ''} : ${Number(item.impactAmount || 0).toFixed(2)} | ${item.percentage ? item.percentage + '%' : '—'} |`);
          });

          const netAdj = calc.totalAdjustments - calc.totalDeductions + (isTaxIncluded ? 0 : calc.totalTax);
          const hasAdj = taxRows.length > 0 || deductRows.length > 0 || adjRows.length > 0;
          if (hasAdj) {
            messageLines.push(`Total Adjustment : — | — | ${netAdj.toFixed(2)} ${invoiceCurrency}`);
          }

          messageLines.push(`Total Invoice Value : — | — | ${calc.finalAmountDue.toFixed(2)} ${invoiceCurrency}`);

          whtRows.forEach(item => {
            messageLines.push(`Withholding Tax${item.details ? ` (${item.details})` : ''} : -${Math.abs(item.impactAmount || 0).toFixed(2)} | ${item.percentage ? item.percentage + '%' : '—'} |`);
          });
          if (calc.totalWht > 0) {
            messageLines.push(`Net Receivable : — | — | ${calc.netReceivableAfterWht.toFixed(2)} ${invoiceCurrency}`);
          }

          const messageText = messageLines.filter(l => l !== null).join('\n');

          navigator.clipboard.writeText(messageText).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        };

        const resetModal = () => {
          setActiveUploadId(null);
          setInvoiceForm({ invoiceNumber: '', invoiceDate: '', invoiceDocument: '', invoiceFile: null, taxDetails: '', taxPercent: '' });
          setInvoiceErrors({});
          setActiveUploadTab('upload');
        };

        return (
          <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
            display: 'flex', justifyContent: 'center', alignItems: 'center'
          }} onClick={resetModal}>
            <div style={{
              background: 'white', borderRadius: '12px', width: '90%', maxWidth: '560px',
              maxHeight: '90vh',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)', overflow: 'hidden', display: 'flex', flexDirection: 'column'
            }} onClick={(e) => e.stopPropagation()}>
              
              {/* Header */}
              <div style={{ background: 'linear-gradient(135deg, #2563eb, #0ea5e9)', padding: '1.25rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem', color: 'white', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <i className='bx bx-file-blank'></i> Manage Invoice
                </h2>
                <button onClick={resetModal} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', borderRadius: '6px', width: '32px', height: '32px', cursor: 'pointer', fontSize: '1.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s' }}>×</button>
              </div>
              
              {/* Tabs */}
              <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                <button 
                  onClick={() => setActiveUploadTab('upload')} 
                  style={{ 
                    flex: 1, padding: '0.85rem', background: 'transparent', border: 'none', 
                    color: activeUploadTab === 'upload' ? '#2563eb' : '#64748b', 
                    borderBottom: activeUploadTab === 'upload' ? '2px solid #2563eb' : '2px solid transparent', 
                    fontWeight: activeUploadTab === 'upload' ? '600' : '500', 
                    cursor: 'pointer', transition: 'all 0.2s ease', fontSize: '0.9rem',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
                  }}
                >
                  Upload Invoice
                </button>
                <button 
                  onClick={() => setActiveUploadTab('message')} 
                  style={{ 
                    flex: 1, padding: '0.85rem', background: 'transparent', border: 'none', 
                    color: activeUploadTab === 'message' ? '#2563eb' : '#64748b', 
                    borderBottom: activeUploadTab === 'message' ? '2px solid #2563eb' : '2px solid transparent', 
                    fontWeight: activeUploadTab === 'message' ? '600' : '500', 
                    cursor: 'pointer', transition: 'all 0.2s ease', fontSize: '0.9rem',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
                  }}
                >
                  Billing Details
                </button>
              </div>

              {/* Tab Content */}
              {activeUploadTab === 'upload' ? (
                <>
                  <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                    {/* Row 1: Invoice Number | Invoice Date */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div>
                        <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.4rem', fontSize: '0.82rem', fontWeight: '600', color: '#475569', letterSpacing: '0.02em' }}>
                          <span>Invoice Number <span style={{ color: '#ef4444' }}>*</span></span>
                          <ArTooltip text="Official invoice number from your accounting system (e.g. INV-2026-001)." />
                        </label>
                        <input 
                          type="text" 
                          placeholder="e.g. INV-2024-001" 
                          style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '8px', border: `1px solid ${invoiceErrors.invoiceNumber ? '#ef4444' : '#cbd5e1'}`, fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box', transition: 'border-color 0.2s', outline: 'none' }} 
                          value={invoiceForm.invoiceNumber}
                          onChange={(e) => { setInvoiceForm(prev => ({ ...prev, invoiceNumber: e.target.value })); setInvoiceErrors(prev => ({ ...prev, invoiceNumber: null })); }}
                          onFocus={(e) => e.target.style.borderColor = '#2563eb'}
                          onBlur={(e) => e.target.style.borderColor = invoiceErrors.invoiceNumber ? '#ef4444' : '#cbd5e1'}
                        />
                        {invoiceErrors.invoiceNumber && <p style={{ margin: '0.3rem 0 0', fontSize: '0.75rem', color: '#ef4444' }}>{invoiceErrors.invoiceNumber}</p>}
                      </div>
                      <div>
                        <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.4rem', fontSize: '0.82rem', fontWeight: '600', color: '#475569', letterSpacing: '0.02em' }}>
                          <span>Invoice Date <span style={{ color: '#ef4444' }}>*</span></span>
                          <ArTooltip text="The date printed on the raised invoice." />
                        </label>
                        <input 
                          type="date" 
                          style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '8px', border: `1px solid ${invoiceErrors.invoiceDate ? '#ef4444' : '#cbd5e1'}`, fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box', transition: 'border-color 0.2s', outline: 'none' }} 
                          value={invoiceForm.invoiceDate}
                          onChange={(e) => { setInvoiceForm(prev => ({ ...prev, invoiceDate: e.target.value })); setInvoiceErrors(prev => ({ ...prev, invoiceDate: null })); }}
                          onFocus={(e) => e.target.style.borderColor = '#2563eb'}
                          onBlur={(e) => e.target.style.borderColor = invoiceErrors.invoiceDate ? '#ef4444' : '#cbd5e1'}
                        />
                        {invoiceErrors.invoiceDate && <p style={{ margin: '0.3rem 0 0', fontSize: '0.75rem', color: '#ef4444' }}>{invoiceErrors.invoiceDate}</p>}
                      </div>
                    </div>

                    {/* Row 2: Invoice Document | Choose File */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div>
                        <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.4rem', fontSize: '0.82rem', fontWeight: '600', color: '#475569', letterSpacing: '0.02em' }}>
                          <span>Invoice Document</span>
                          <ArTooltip text="Paste a document link/URL or let it auto-fill when you choose a PDF file." />
                        </label>
                        <input 
                          type="text" 
                          placeholder="e.g. INV-Document.pdf or URL" 
                          style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box', transition: 'border-color 0.2s', outline: 'none' }} 
                          value={invoiceForm.invoiceDocument}
                          onChange={(e) => setInvoiceForm(prev => ({ ...prev, invoiceDocument: e.target.value }))}
                          onFocus={(e) => e.target.style.borderColor = '#2563eb'}
                          onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.4rem', fontSize: '0.82rem', fontWeight: '600', color: '#475569', letterSpacing: '0.02em' }}>
                          <span>Choose File <span style={{ color: '#94a3b8', fontWeight: '500' }}>(PDF)</span></span>
                          <ArTooltip text="Select the raised invoice PDF from your computer to attach." />
                        </label>
                        <input 
                          type="file" 
                          accept=".pdf" 
                          style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px dashed #cbd5e1', background: '#f8fafc', fontSize: '0.82rem', color: '#475569', boxSizing: 'border-box', cursor: 'pointer' }} 
                          onChange={(e) => {
                            const file = e.target.files[0];
                            setInvoiceForm(prev => ({
                              ...prev,
                              invoiceFile: file,
                              invoiceDocument: file ? file.name : prev.invoiceDocument
                            }));
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', padding: '0 1.5rem 1.5rem', background: 'white' }}>
                    <button style={{ padding: '0.6rem 1.25rem', background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', fontSize: '0.9rem', transition: 'all 0.2s' }} onClick={resetModal} onMouseOver={(e) => e.target.style.background = '#e2e8f0'} onMouseOut={(e) => e.target.style.background = '#f1f5f9'}>Cancel</button>
                    <button style={{ padding: '0.6rem 1.5rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem', transition: 'all 0.2s', boxShadow: '0 4px 6px rgba(37,99,235,0.2)' }} onClick={() => {
                      const errs = {};
                      if (!invoiceForm.invoiceNumber) errs.invoiceNumber = 'Invoice number is required';
                      if (!invoiceForm.invoiceDate) errs.invoiceDate = 'Invoice date is required';
                      if (Object.keys(errs).length) { setInvoiceErrors(errs); return; }
                      const finalDoc = invoiceForm.invoiceDocument || (invoiceForm.invoiceFile ? invoiceForm.invoiceFile.name : invoiceForm.invoiceNumber);

                      setPayments(prev => prev.map(p => {
                        if (p.id === activeUploadId) {
                          const currentPaid = Number(p.totalPaid || 0);
                          const totalDueUsd = Number(p.amountDueUsd || 0);
                          const updatedDueAmount = Number(Math.max(0, totalDueUsd - currentPaid).toFixed(2));

                          const updatedPayment = {
                            ...p,
                            invoiceDate: invoiceForm.invoiceDate,
                            invoiceLink: finalDoc,
                            invoiceNumber: invoiceForm.invoiceNumber,
                            dueAmount: updatedDueAmount,
                            status: updatedDueAmount <= 0 ? 'Received' : (currentPaid > 0 ? 'Partial' : 'Payment pending')
                          };

                          try {
                            sendNewInvoiceNotification(updatedPayment, {
                              invoiceNumber: invoiceForm.invoiceNumber,
                              invoiceDate: invoiceForm.invoiceDate,
                              remarks: p.remarks
                            });
                          } catch (e) {
                            console.error('Failed to dispatch new invoice notification', e);
                          }

                          try {
                            logOrderActivity({
                              orderId: updatedPayment.orderId,
                              clientName: updatedPayment.clientName,
                              orderName: updatedPayment.orderName,
                              actionType: 'Invoice Uploaded',
                              summary: `Raised/uploaded invoice ${invoiceForm.invoiceNumber} (${updatedPayment.currency || 'USD'} ${Number(updatedPayment.amountDue || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })})`,
                              changes: [
                                { field: 'Invoice Number', from: p.invoiceNumber || '—', to: invoiceForm.invoiceNumber },
                                { field: 'Invoice Date', from: p.invoiceDate || '—', to: invoiceForm.invoiceDate },
                                { field: 'Document', from: p.invoiceLink || '—', to: finalDoc },
                                { field: 'Status', from: p.status || 'To be raised', to: updatedPayment.status }
                              ],
                              metadata: { paymentId: updatedPayment.id }
                            });
                          } catch (e) {
                            console.error('Failed to log invoice upload', e);
                          }

                          return updatedPayment;
                        }
                        return p;
                      }));
                      resetModal();
                    }}><i className='bx bx-upload'></i> Upload</button>
                  </div>
                </>
              ) : (
                <BillingMessageContent 
                  payment={payment} 
                  orderDetails={orderDetails} 
                  onCopy={handleCopy} 
                  copied={copied} 
                  onUpdateRemarks={(newRemarks) => {
                    setPayments(prev => prev.map(p => p.id === payment.id ? { ...p, remarks: newRemarks } : p));
                    try {
                      const all = JSON.parse(localStorage.getItem('client_payments') || '[]');
                      const updated = all.map(p => p.id === payment.id ? { ...p, remarks: newRemarks } : p);
                      localStorage.setItem('client_payments', JSON.stringify(updated));
                      window.dispatchEvent(new Event('storage'));
                    } catch (e) {}
                  }}
                />
              )}
            </div>
          </div>
        );
      })()}

      {/* Add Payment Modal */}
      {activePaymentId !== null && (() => {
        const targetRow = payments.find(p => p.id === activePaymentId);
        if (!targetRow) return null;
        return (
          <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
            display: 'flex', justifyContent: 'center', alignItems: 'center'
          }} onClick={() => setActivePaymentId(null)}>
          <div style={{
              background: 'white', borderRadius: '10px', width: '90%', maxWidth: '420px',
              maxHeight: '90vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 10px 30px rgba(0,0,0,0.15)', overflow: 'hidden'
            }} onClick={(e) => e.stopPropagation()}>
              <div style={{ background: 'linear-gradient(135deg, #059669, #10b981)', padding: '1rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '1rem', color: 'white', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.4rem' }}><i className='bx bx-money'></i> {editingRecordId ? 'Edit Payment' : 'Add Payment'}</h2>
                <button onClick={() => { setActivePaymentId(null); setPaymentForm({ paymentDate: '', amount: '', isChangeCurrency: false, changedCurrency: 'USD', exchangedAmount: '', receivedBank: '', isTdsDeducted: false, tdsAmount: '', utrNumber: '' }); setEditingRecordId(null); }} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', borderRadius: '6px', width: '28px', height: '28px', cursor: 'pointer', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
              </div>
              <div style={{ padding: '1.25rem', overflowY: 'auto' }}>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>
                    <span>Payment Date</span>
                    <ArTooltip text="The date the money was received in your bank account." />
                  </label>
                  <input 
                    type="date" 
                    style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box' }} 
                    value={paymentForm.paymentDate}
                    onChange={(e) => setPaymentForm(prev => ({ ...prev, paymentDate: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>
                    <span>Received Bank</span>
                    <ArTooltip text="Which company bank account received this payment." />
                  </label>
                  <select 
                    style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box', backgroundColor: 'white' }} 
                    value={paymentForm.receivedBank}
                    onChange={(e) => setPaymentForm(prev => ({ ...prev, receivedBank: e.target.value }))}
                  >
                    <option value="" disabled hidden>Select Bank</option>
                    <option value="AirWallex">AirWallex</option>
                    <option value="ICICI">ICICI</option>
                    <option value="Wise">Wise</option>
                    <option value="Mercury">Mercury</option>
                    <option value="ENBD">ENBD</option>
                  </select>
                </div>
                
                {!paymentForm.isChangeCurrency ? (
                  <>
                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>
                        <span>Amount ({targetRow.currency})</span>
                        <ArTooltip text="How much money the client paid in the invoice currency." />
                      </label>
                      <input 
                        type="number" 
                        placeholder="e.g. 1500" 
                        style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box' }} 
                        value={paymentForm.amount}
                        onChange={(e) => setPaymentForm(prev => ({ ...prev, amount: e.target.value }))}
                      />
                    </div>
                    {paymentForm.amount && !isNaN(Number(paymentForm.amount)) && (
                      <div>
                        <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>
                          <span>Amount (USD)</span>
                          <ArTooltip text="Automatic USD equivalent used to update your total received and balance due." />
                        </label>
                        <div style={{ padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box', fontWeight: '500' }}>
                          ${(Number(paymentForm.amount) * (targetRow.amountDueUsd / targetRow.amountDue) || Number(paymentForm.amount)).toFixed(2)}
                        </div>
                      </div>
                    )}
                    <div style={{ textAlign: 'left', display: 'flex', alignItems: 'center' }}>
                      <button style={{ background: 'none', border: 'none', color: '#0ea5e9', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '600', padding: 0 }} onClick={() => {
                        const exchangeRate = targetRow.amountDue > 0 ? (targetRow.amountDueUsd / targetRow.amountDue) : 1;
                        const num = Number(paymentForm.amount);
                        let autoEx = '';
                        if (num && !isNaN(num)) {
                          autoEx = (num / exchangeRate).toFixed(2);
                        }
                        setPaymentForm(prev => ({ 
                          ...prev, 
                          isChangeCurrency: true,
                          changedCurrency: 'USD',
                          exchangedAmount: autoEx
                        }));
                      }}>Change Currency</button>
                      <ArTooltip text="Click if the client paid in a different currency than the invoice currency." />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>Payment Amount ({paymentForm.changedCurrency})</label>
                      <input 
                        type="number" 
                        placeholder="e.g. 100" 
                        style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box' }} 
                        value={paymentForm.amount}
                        onChange={(e) => {
                          const val = e.target.value;
                          const num = Number(val);
                          const exchangeRate = targetRow.amountDue > 0 ? (targetRow.amountDueUsd / targetRow.amountDue) : 1;
                          let autoExchanged = '';
                          if (num && !isNaN(num)) {
                            if (paymentForm.changedCurrency === 'USD') {
                              autoExchanged = (num / exchangeRate).toFixed(2);
                            } else if (paymentForm.changedCurrency === targetRow.currency) {
                              autoExchanged = num.toFixed(2);
                            } else {
                              autoExchanged = (num * exchangeRate).toFixed(2);
                            }
                          }
                          setPaymentForm(prev => ({ 
                            ...prev, 
                            amount: val,
                            exchangedAmount: autoExchanged
                          }));
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>Payment Currency</label>
                      <select 
                        style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box' }} 
                        value={paymentForm.changedCurrency}
                        onChange={(e) => {
                          const nextCurr = e.target.value;
                          const num = Number(paymentForm.amount);
                          const exchangeRate = targetRow.amountDue > 0 ? (targetRow.amountDueUsd / targetRow.amountDue) : 1;
                          let autoExchanged = '';
                          if (num && !isNaN(num)) {
                            if (nextCurr === 'USD') {
                              autoExchanged = (num / exchangeRate).toFixed(2);
                            } else if (nextCurr === targetRow.currency) {
                              autoExchanged = num.toFixed(2);
                            } else {
                              autoExchanged = (num * exchangeRate).toFixed(2);
                            }
                          }
                          setPaymentForm(prev => ({ 
                            ...prev, 
                            changedCurrency: nextCurr,
                            exchangedAmount: autoExchanged
                          }));
                        }}
                      >
                        <option value="USD">USD</option>
                        <option value="EUR">EUR</option>
                        <option value="GBP">GBP</option>
                        <option value="INR">INR</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>Deducted from Invoice ({targetRow.currency})</label>
                      <input 
                        type="number" 
                        placeholder={`e.g. ${targetRow.currency === 'EUR' ? '86.00' : '100'}`}
                        style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box' }} 
                        value={paymentForm.exchangedAmount}
                        onChange={(e) => setPaymentForm(prev => ({ ...prev, exchangedAmount: e.target.value }))}
                      />
                      <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', marginTop: '0.25rem' }}>
                        Auto-calculated: 1 {targetRow.currency} = ${(targetRow.amountDue > 0 ? (targetRow.amountDueUsd / targetRow.amountDue) : 1).toFixed(4)} USD
                      </span>
                    </div>
                    {paymentForm.amount && !isNaN(Number(paymentForm.amount)) && (
                      <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>Amount in USD</label>
                        <div style={{ padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: '0.9rem', color: '#059669', boxSizing: 'border-box', fontWeight: '700' }}>
                          ${(paymentForm.changedCurrency === 'USD' ? Number(paymentForm.amount) : (Number(paymentForm.exchangedAmount || 0) * (targetRow.amountDueUsd / targetRow.amountDue))).toFixed(2)}
                        </div>
                      </div>
                    )}
                    <div style={{ textAlign: 'left' }}>
                      <button style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '600', padding: 0 }} onClick={() => setPaymentForm(prev => ({ ...prev, isChangeCurrency: false }))}>Cancel Change</button>
                    </div>
                  </>
                )}

                {/* Enter UTR Number */}
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: '600', color: '#475569' }}>
                    <span>Enter UTR Number</span>
                    <ArTooltip text="Unique Transaction Reference: a unique bank or payment app code to track a money transfer." />
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. UTR1234567890"
                    style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box' }}
                    value={paymentForm.utrNumber || ''}
                    onChange={(e) => setPaymentForm(prev => ({ ...prev, utrNumber: e.target.value }))}
                  />
                </div>
              </div>

              {/* TDS / Withholding Tax Deducted Section */}
              <div style={{ marginBottom: '1.25rem', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.88rem', fontWeight: '600', color: '#1e293b', userSelect: 'none' }}>
                  <input 
                    type="checkbox"
                    checked={!!paymentForm.isTdsDeducted}
                    onChange={(e) => setPaymentForm(prev => ({ 
                      ...prev, 
                      isTdsDeducted: e.target.checked, 
                      tdsAmount: e.target.checked ? prev.tdsAmount : '' 
                    }))}
                    style={{ width: '16px', height: '16px', accentColor: '#059669', cursor: 'pointer' }}
                  />
                  <span>TDS / Withholding tax Deducted</span>
                  <ArTooltip text="Check this if the client deducted tax (TDS / Withholding Tax) before paying you." />
                </label>

                {paymentForm.isTdsDeducted && (
                  <div style={{ marginTop: '0.75rem', padding: '0.85rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                    <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.82rem', fontWeight: '600', color: '#475569' }}>
                      TDS / Withholding Tax Amount ({paymentForm.isChangeCurrency ? paymentForm.changedCurrency : targetRow.currency})
                    </label>
                    <input 
                      type="number"
                      step="0.01"
                      placeholder="Enter Amount"
                      style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box', outline: 'none' }}
                      value={paymentForm.tdsAmount || ''}
                      onChange={(e) => setPaymentForm(prev => ({ ...prev, tdsAmount: e.target.value }))}
                    />
                    <div style={{ marginTop: '0.5rem', fontSize: '0.78rem', color: '#0369a1', background: '#e0f2fe', border: '1px solid #bae6fd', padding: '0.5rem 0.65rem', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '0.45rem', lineHeight: '1.4' }}>
                      <i className='bx bx-info-circle' style={{ fontSize: '1.05rem', flexShrink: 0 }}></i>
                      <span>Note: TDS / Withholding tax must be in payment currency ({paymentForm.isChangeCurrency ? paymentForm.changedCurrency : targetRow.currency}) only.</span>
                    </div>
                  </div>
                )}
              </div>

              {(() => {
                const pastPayments = paymentRecords.filter(r => r.paymentId === activePaymentId);
                if (pastPayments.length === 0) return null;
                return (
                  <div style={{ marginBottom: '1.5rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                    <div 
                      style={{ fontSize: '0.9rem', color: '#0ea5e9', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: '500' }}
                      onClick={() => setShowPastPayments(!showPastPayments)}
                    >
                      <i className={`bx bx-chevron-${showPastPayments ? 'up' : 'down'}`}></i> View other payment
                    </div>
                    {showPastPayments && (
                      <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', padding: '0.5rem', background: '#e2e8f0', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', color: '#475569' }}>
                          <span>DATE</span>
                          <span>AMOUNT</span>
                          <span>CURRENCY</span>
                          <span style={{ textAlign: 'right' }}>ACTION</span>
                        </div>
                        {pastPayments.map((pp, idx) => (
                          <div key={pp.id || idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', padding: '0.5rem', background: '#f8fafc', borderRadius: '4px', border: '1px solid #e2e8f0', fontSize: '0.85rem', alignItems: 'center' }}>
                            <span style={{ color: '#475569' }}>{pp.paymentDate}</span>
                            <strong style={{ color: '#0f172a' }}>{Number(pp.amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>
                            <span style={{ color: '#475569' }}>{pp.currency}</span>
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginLeft: '1rem' }}>
                              <i className='bx bx-edit' style={{ cursor: 'pointer', color: '#0ea5e9', fontSize: '1.1rem' }} onClick={() => {
                                setEditingRecordId(pp.id);
                                const isTds = pp.remarks === 'TDS / Withholding Tax';
                                setPaymentForm({
                                  paymentDate: pp.paymentDate,
                                  amount: isTds ? '' : pp.amount,
                                  isChangeCurrency: pp.currency !== targetRow.currency,
                                  changedCurrency: pp.currency,
                                  exchangedAmount: pp.baseDeductAmount || pp.amount,
                                  receivedBank: pp.receivedBank || '',
                                  isTdsDeducted: isTds,
                                  tdsAmount: isTds ? pp.amount : '',
                                  utrNumber: pp.utrNumber || ''
                                });
                              }}></i>
                              <i className='bx bx-trash' style={{ cursor: 'pointer', color: '#ef4444', fontSize: '1.1rem' }} onClick={() => {
                                if (window.confirm("Are you sure you want to delete this payment record?")) {
                                  const deductAmtUsd = pp.amountInUSD || 0;
                                  setPaymentRecords(prev => prev.filter(r => r.id !== pp.id));
                                  setPayments(prev => prev.map(p => {
                                    if (p.id === activePaymentId) {
                                      const newTotalPaid = Math.max(0, p.totalPaid - deductAmtUsd);
                                      const newDue = p.amountDueUsd - newTotalPaid;
                                      const isInvRaised = Boolean((p.invoiceLink && p.invoiceLink !== '' && p.invoiceLink !== '-') || (p.invoiceNumber && p.invoiceNumber !== '' && p.invoiceNumber !== '-') || (p.invoiceDate && p.invoiceDate !== '' && p.invoiceDate !== '-'));
                                      return { ...p, totalPaid: newTotalPaid, dueAmount: newDue, status: newDue <= 0 ? 'Received' : (newTotalPaid > 0 ? 'Partial' : (isInvRaised ? 'Payment pending' : 'To be raised')) };
                                    }
                                    return p;
                                  }));
                                }
                              }}></i>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.75rem' }}>
                <button 
                  type="button"
                  onClick={() => {
                    setActivePaymentId(null);
                    setActiveTab('records');
                    setActiveLinkFilter({
                      orderId: targetRow.orderId,
                      invoiceId: targetRow.id,
                      type: 'received'
                    });
                  }}
                  style={{ 
                    width: '38px',
                    height: '38px',
                    padding: 0,
                    background: '#f0f9ff', 
                    color: '#0284c7', 
                    border: '1px solid #bae6fd', 
                    borderRadius: '6px', 
                    cursor: 'pointer', 
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#e0f2fe'; e.currentTarget.style.borderColor = '#7dd3fc'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = '#f0f9ff'; e.currentTarget.style.borderColor = '#bae6fd'; }}
                  title="View Payment Received (Filter by Invoice ID)"
                >
                  <i className='bx bx-receipt' style={{ fontSize: '1.3rem' }}></i>
                </button>

                <button style={{ padding: '0.55rem 1.25rem', background: '#059669', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.4rem', height: '38px' }} onClick={() => {
                  const amountVal = Number(paymentForm.amount) || 0;
                  const tdsVal = paymentForm.isTdsDeducted ? (Number(paymentForm.tdsAmount) || 0) : 0;

                  if (!paymentForm.paymentDate) {
                    alert("Please provide a valid payment date.");
                    return;
                  }
                  if (amountVal <= 0 && tdsVal <= 0) {
                    alert("Please provide a payment amount or TDS amount.");
                    return;
                  }

                  const exchangeRate = targetRow.amountDue > 0 ? (targetRow.amountDueUsd / targetRow.amountDue) : 1;
                  const payCurrency = paymentForm.isChangeCurrency ? paymentForm.changedCurrency : targetRow.currency;

                  let baseDeductAmount = amountVal;
                  let amountInUSD = amountVal;

                  if (amountVal > 0) {
                    if (paymentForm.isChangeCurrency) {
                      let enteredExchanged = Number(paymentForm.exchangedAmount);
                      // If user entered a rate (e.g. 0.80 or 0.86) instead of total converted amount
                      if (enteredExchanged > 0 && enteredExchanged < 2 && amountVal >= 10) {
                        enteredExchanged = amountVal * enteredExchanged;
                      }

                      if (payCurrency === 'USD') {
                        amountInUSD = amountVal;
                        baseDeductAmount = (enteredExchanged && enteredExchanged > 0) ? enteredExchanged : (amountVal / exchangeRate);
                      } else if (payCurrency === targetRow.currency) {
                        baseDeductAmount = amountVal;
                        amountInUSD = targetRow.currency === 'USD' ? amountVal : (amountVal * exchangeRate);
                      } else {
                        baseDeductAmount = (enteredExchanged && enteredExchanged > 0) ? enteredExchanged : amountVal;
                        amountInUSD = baseDeductAmount * exchangeRate;
                      }
                    } else {
                      // Paid in invoice currency
                      baseDeductAmount = amountVal;
                      amountInUSD = targetRow.currency === 'USD' ? amountVal : (amountVal * exchangeRate);
                    }
                  } else {
                    baseDeductAmount = 0;
                    amountInUSD = 0;
                  }

                  // TDS deduction calculation
                  let tdsAmountInUSD = 0;
                  let tdsBaseDeduct = 0;
                  if (tdsVal > 0) {
                    if (amountVal > 0) {
                      const effectiveRate = amountInUSD / amountVal;
                      tdsAmountInUSD = Number((tdsVal * effectiveRate).toFixed(2));
                      tdsBaseDeduct = Number((baseDeductAmount * (tdsVal / amountVal)).toFixed(2));
                    } else {
                      if (payCurrency === 'USD') {
                        tdsAmountInUSD = tdsVal;
                        tdsBaseDeduct = exchangeRate > 0 ? Number((tdsVal / exchangeRate).toFixed(2)) : tdsVal;
                      } else if (payCurrency === targetRow.currency) {
                        tdsBaseDeduct = tdsVal;
                        tdsAmountInUSD = targetRow.currency === 'USD' ? tdsVal : Number((tdsVal * exchangeRate).toFixed(2));
                      } else {
                        tdsBaseDeduct = tdsVal;
                        tdsAmountInUSD = Number((tdsVal * exchangeRate).toFixed(2));
                      }
                    }
                  }
                  
                  const isEditing = editingRecordId != null;
                  const oldRecord = isEditing ? paymentRecords.find(r => r.id === editingRecordId) : null;
                  const oldDeductAmountUsd = oldRecord ? (oldRecord.amountInUSD || 0) : 0;

                  // Main payment record (only created if payment amount > 0)
                  const newRecord = amountVal > 0 ? {
                    id: (isEditing && (!oldRecord?.remarks?.includes('TDS'))) ? editingRecordId : Math.random().toString(36).substring(2, 9),
                    entryDate: isEditing ? oldRecord.entryDate : new Date().toISOString().split('T')[0],
                    paymentDate: paymentForm.paymentDate,
                    invoiceNumber: targetRow.invoiceLink || 'N/A',
                    orderId: targetRow.orderId,
                    paymentId: targetRow.id,
                    amount: amountVal,
                    currency: payCurrency,
                    receivedBank: paymentForm.receivedBank || '-',
                    utrNumber: (paymentForm.utrNumber || '').trim(),
                    baseDeductAmount: Number(baseDeductAmount.toFixed(2)),
                    amountInUSD: Number(amountInUSD.toFixed(2)),
                    remarks: isEditing ? (oldRecord.remarks || '') : ''
                  } : null;

                  // TDS deduction record
                  let tdsRecord = null;
                  if (tdsVal > 0) {
                    tdsRecord = {
                      id: (isEditing && (amountVal <= 0 || oldRecord?.remarks?.includes('TDS'))) ? editingRecordId : Math.random().toString(36).substring(2, 9),
                      entryDate: isEditing ? oldRecord.entryDate : new Date().toISOString().split('T')[0],
                      paymentDate: paymentForm.paymentDate,
                      invoiceNumber: targetRow.invoiceLink || 'N/A',
                      orderId: targetRow.orderId,
                      paymentId: targetRow.id,
                      amount: tdsVal,
                      currency: payCurrency,
                      receivedBank: paymentForm.receivedBank ? `${paymentForm.receivedBank} (TDS)` : 'TDS / Tax Deduction',
                      baseDeductAmount: tdsBaseDeduct,
                      amountInUSD: tdsAmountInUSD,
                      remarks: 'TDS / Withholding Tax'
                    };
                  }
                  
                  if (isEditing) {
                    const recordToUpdate = newRecord || tdsRecord;
                    if (recordToUpdate) {
                      setPaymentRecords(prev => prev.map(r => r.id === editingRecordId ? recordToUpdate : r));
                    }
                  } else {
                    const recordsToAdd = [];
                    if (newRecord) recordsToAdd.push(newRecord);
                    if (tdsRecord) recordsToAdd.push(tdsRecord);
                    if (recordsToAdd.length > 0) {
                      setPaymentRecords(prev => [...prev, ...recordsToAdd]);
                    }
                  }

                  // Total USD impact including TDS
                  const totalPaidThisTx = (amountVal > 0 ? Number(amountInUSD.toFixed(2)) : 0) + Number(tdsAmountInUSD.toFixed(2));

                  // Dispatch Payment Notification (Zero-Amount Anti-Leakage to Primary CS & Accounts Team)
                  try {
                    sendPaymentNotification(targetRow, {
                      paymentDate: paymentForm.paymentDate,
                      receivedBank: paymentForm.receivedBank || 'Company Account',
                      enteredBy: 'Finance Operations'
                    });
                  } catch (e) {
                    console.error('Failed to dispatch payment notification', e);
                  }

                  try {
                    const invLabel = targetRow.invoiceNumber || targetRow.invoiceLink || targetRow.id;
                    const newTotalPaidPreview = (targetRow.totalPaid || 0) - oldDeductAmountUsd + totalPaidThisTx;
                    logOrderActivity({
                      orderId: targetRow.orderId,
                      clientName: targetRow.clientName,
                      orderName: targetRow.orderName,
                      actionType: isEditing ? 'Payment Updated' : 'Payment Received',
                      summary: `${isEditing ? 'Updated payment' : 'Received payment'} of ${payCurrency} ${amountVal.toLocaleString('en-US', { maximumFractionDigits: 2 })} ($${totalPaidThisTx.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD${tdsVal > 0 ? ` incl. TDS ${tdsVal}` : ''}) for invoice ${invLabel} via ${paymentForm.receivedBank || 'Company Account'}`,
                      changes: [
                        { field: 'Total Paid (USD)', from: `$${Number(targetRow.totalPaid || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`, to: `$${Number(newTotalPaidPreview).toLocaleString('en-US', { maximumFractionDigits: 2 })}` },
                        { field: 'Payment Date', from: oldRecord?.paymentDate || '—', to: paymentForm.paymentDate || '—' },
                        { field: 'Received Bank', from: oldRecord?.receivedBank || '—', to: paymentForm.receivedBank || 'Company Account' }
                      ],
                      metadata: {
                        paymentId: targetRow.id,
                        recordId: newRecord?.id || tdsRecord?.id || editingRecordId
                      }
                    });
                  } catch (e) {
                    console.error('Failed to log payment activity', e);
                  }

                  // Update Row
                  setPayments(prev => prev.map(p => {
                    if (p.id === activePaymentId) {
                      const newTotalPaid = p.totalPaid - oldDeductAmountUsd + totalPaidThisTx;
                      const newDue = Math.max(0, p.amountDueUsd - newTotalPaid);
                      
                      let newOverdueDays = p.overdueDays;
                      if (paymentForm.paymentDate && p.dueByDate) {
                        const payDate = new Date(paymentForm.paymentDate);
                        const dueDate = new Date(p.dueByDate);
                        if (!isNaN(payDate) && !isNaN(dueDate) && payDate > dueDate) {
                          const diffTime = payDate - dueDate;
                          const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
                          if (diffDays > newOverdueDays) {
                            newOverdueDays = diffDays;
                          }
                        }
                      }

                      const isInvRaised = Boolean((p.invoiceLink && p.invoiceLink !== '' && p.invoiceLink !== '-') || (p.invoiceNumber && p.invoiceNumber !== '' && p.invoiceNumber !== '-') || (p.invoiceDate && p.invoiceDate !== '' && p.invoiceDate !== '-'));
                      return { 
                        ...p, 
                        totalPaid: newTotalPaid,
                        dueAmount: newDue,
                        overdueDays: newOverdueDays,
                        status: newDue <= 0 ? 'Received' : (newTotalPaid > 0 ? 'Partial' : (isInvRaised ? 'Payment pending' : 'To be raised'))
                      };
                    }
                    return p;
                  }));
                  
                  setActivePaymentId(null);
                  setPaymentForm({ paymentDate: '', amount: '', isChangeCurrency: false, changedCurrency: 'USD', exchangedAmount: '', receivedBank: '', isTdsDeducted: false, tdsAmount: '', utrNumber: '' });
                  setShowPastPayments(false);
                  setEditingRecordId(null);
                }}
                style={{ padding: '0.5rem 1.25rem', background: '#059669', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              ><i className={`bx ${editingRecordId ? 'bx-save' : 'bx-check'}`}></i>{editingRecordId ? 'Update' : 'Save'}</button>
            </div>
            </div>
            </div>
          </div>
        );
      })()}

      {/* Add Schedule Modal */}
      <AddScheduleModal 
        isOpen={isAddScheduleOpen} 
        onClose={() => {
          setIsAddScheduleOpen(false);
          setInitialScheduleSelection(null);
        }}
        initialSelection={initialScheduleSelection}
        mode={addModalMode}
        onSave={({ formData, selectedOrder, mode, invoices }) => {
          if (invoices && invoices.length > 0) {
            setPayments(prev => [...invoices, ...prev]);
            try {
              sendScheduleNotification({
                clientName: formData.corporate || selectedOrder?.clientName || invoices[0]?.clientName,
                orderId: selectedOrder?.id || invoices[0]?.orderId || '',
                totalInstallments: invoices.length,
                frequency: formData.paymentCadence || 'Scheduled Cadence',
                csResponsible: selectedOrder?.csResponsible,
                firstInvoiceId: invoices[0]?.id
              });
            } catch (e) {
              console.error('Failed to dispatch schedule notification', e);
            }
            try {
              const totalScheduledUsd = invoices.reduce((s, inv) => s + (Number(inv.amountDueUsd) || 0), 0);
              logOrderActivity({
                orderId: selectedOrder?.id || invoices[0]?.orderId || '',
                clientName: formData.corporate || selectedOrder?.clientName || invoices[0]?.clientName || '',
                divisionName: selectedOrder?.divisionName || formData.division || '',
                orderName: selectedOrder?.orderName || invoices[0]?.orderName || '',
                actionType: 'Invoice Schedule Created',
                summary: `Created ${invoices.length} invoice installment(s) (${formData.paymentCadence || 'Scheduled Cadence'}) totaling $${totalScheduledUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD`,
                changes: [
                  { field: 'Installments', from: '0', to: String(invoices.length) },
                  { field: 'Scheduled Total', from: '$0.00', to: `$${totalScheduledUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}` }
                ]
              });
            } catch (e) {
              console.error('Failed to log schedule creation', e);
            }
            return;
          }
          if (!selectedOrder) return;
          const isRowMode = mode === 'row';
          const terms = isRowMode ? 1 : (Number(formData.paymentTerms) || 1);
          const contractValue = Number(selectedOrder.billingDetails?.contractValue) || 0;
          const contractValueUsd = Number(selectedOrder.billingDetails?.amountInUSD) || 0;
          
          let duePerTerm = 0;
          let duePerTermUsd = 0;

          if (isRowMode) {
            duePerTerm = Number(formData.amount) || 0;
            const exchangeRate = contractValue > 0 ? (contractValueUsd / contractValue) : 1;
            duePerTermUsd = duePerTerm * exchangeRate;
          } else {
            duePerTerm = contractValue / terms;
            duePerTermUsd = contractValueUsd / terms;
          }
          const currency = selectedOrder.billingDetails?.clientCurrency || 'USD';
          const billingCompany = selectedOrder.billingDetails?.billingEntity || selectedOrder.billingDetails?.companyName || selectedOrder.clientName || selectedOrder.billingDetails?.billFrom || 'N/A';
          const paymentDueDays = Number(selectedOrder.billingDetails?.paymentDueDays) || 30;

          // Generate rows
          const newRows = [];
          for (let i = 0; i < terms; i++) {
            // For invoice by date, assume starting next month 1st? The user said "1st of each month"
            // We'll calculate it from planStart if available, or just from current date + i months
            const baseDate = selectedOrder.planStart ? new Date(selectedOrder.planStart) : new Date();
            baseDate.setMonth(baseDate.getMonth() + i);
            baseDate.setDate(1);
            
            const invoiceByDateStr = baseDate.toISOString().split('T')[0];
            
            // Due by date = Invoice Date + paymentDueDays
            const dueDate = new Date(baseDate);
            dueDate.setDate(dueDate.getDate() + paymentDueDays);
            const dueByDateStr = dueDate.toISOString().split('T')[0];

            newRows.push({
              id: Date.now() + i, // Unique ID
              clientName: formData.corporate,
              orderId: selectedOrder.id.toString(),
              billingCompany: billingCompany,
              amountDueUsd: duePerTermUsd,
              amountDue: duePerTerm,
              currency: currency,
              invoiceByDate: invoiceByDateStr,
              dueByDate: dueByDateStr,
              invoiceDate: '-',
              invoiceLink: '',
              totalPaid: 0,
              dueAmount: duePerTermUsd,
              overdueDays: 0,
              status: 'To be raised',
              remarks: formData.remarks || ''
            });
          }

          setPayments(prev => [...newRows, ...prev]);

          try {
            sendScheduleNotification({
              clientName: formData.corporate || selectedOrder?.clientName,
              orderId: selectedOrder?.id || '',
              totalInstallments: terms,
              frequency: formData.paymentCadence || 'Monthly',
              csResponsible: selectedOrder?.csResponsible,
              firstInvoiceId: newRows[0]?.id
            });
          } catch (e) {
            console.error('Failed to dispatch schedule notification', e);
          }
          try {
            const totalScheduledUsd = newRows.reduce((s, r) => s + (Number(r.amountDueUsd) || 0), 0);
            logOrderActivity({
              orderId: selectedOrder?.id || '',
              clientName: formData.corporate || selectedOrder?.clientName || '',
              divisionName: selectedOrder?.divisionName || formData.division || '',
              orderName: selectedOrder?.orderName || '',
              actionType: 'Invoice Schedule Created',
              summary: `Created ${terms} invoice installment(s) (${formData.paymentCadence || 'Monthly'}) totaling $${totalScheduledUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD`,
              changes: [
                { field: 'Installments', from: '0', to: String(terms) },
                { field: 'Scheduled Total', from: '$0.00', to: `$${totalScheduledUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}` }
              ]
            });
          } catch (e) {
            console.error('Failed to log schedule creation', e);
          }
        }} 
      />

      {/* Change Request Modal for Payment Records */}
      {isChangeRequestModalOpen && selectedRecordForChange && (
        <div className="modal-overlay" onClick={() => setIsChangeRequestModalOpen(false)}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>Request Change</h2>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Payment Record for Order #{selectedRecordForChange.orderId}
                </div>
              </div>
              <button 
                type="button" 
                className="close-btn" 
                onClick={() => setIsChangeRequestModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#64748b' }}
              >
                <i className='bx bx-x'></i>
              </button>
            </div>

            <form onSubmit={handleSubmitChangeRequest}>
              <div className="modal-body" style={{ padding: '1.25rem 1.5rem' }}>
                {/* Context Card */}
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '0.85rem 1rem',
                  marginBottom: '1.25rem',
                  fontSize: '0.82rem'
                }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                    <div>
                      <span style={{ color: '#64748b' }}>Payment ID: </span>
                      <strong style={{ color: '#0f172a', wordBreak: 'break-all' }}>{selectedRecordForChange.paymentId}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Order ID: </span>
                      <strong style={{ color: '#0284c7' }}>#{selectedRecordForChange.orderId}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Payment Date: </span>
                      <strong style={{ color: '#0f172a' }}>{selectedRecordForChange.paymentDate}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Amount: </span>
                      <strong style={{ color: '#16a34a' }}>{selectedRecordForChange.amount} {selectedRecordForChange.currency}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Received Bank: </span>
                      <strong style={{ color: '#0f172a' }}>{selectedRecordForChange.receivedBank || '-'}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Invoice Number: </span>
                      <strong style={{ color: '#0f172a' }}>{selectedRecordForChange.invoiceNumber || 'N/A'}</strong>
                    </div>
                  </div>
                </div>

                {/* Request Type Selector */}
                <div style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '0.85rem', 
                  marginBottom: '1.25rem',
                  flexWrap: 'wrap'
                }}>
                  <label style={{ 
                    fontSize: '0.84rem', 
                    fontWeight: '700', 
                    color: '#0f172a', 
                    margin: 0,
                    whiteSpace: 'nowrap'
                  }}>
                    Request Type <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div
                      onClick={() => setRequestType('Change')}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.35rem 0.75rem',
                        borderRadius: '6px',
                        border: requestType === 'Change' ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                        background: requestType === 'Change' ? '#f0f9ff' : '#ffffff',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <input 
                        type="radio" 
                        name="requestType" 
                        id="reqTypeChange"
                        value="Change" 
                        checked={requestType === 'Change'} 
                        onChange={() => setRequestType('Change')} 
                        style={{ cursor: 'pointer', margin: 0 }}
                      />
                      <label 
                        htmlFor="reqTypeChange" 
                        style={{ 
                          cursor: 'pointer', 
                          fontSize: '0.84rem', 
                          fontWeight: '600', 
                          color: requestType === 'Change' ? '#0369a1' : '#475569', 
                          margin: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <i className='bx bx-edit-alt' style={{ fontSize: '0.95rem' }}></i>
                        <span>Change</span>
                      </label>
                    </div>

                    <div
                      onClick={() => setRequestType('Delete')}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.35rem 0.75rem',
                        borderRadius: '6px',
                        border: requestType === 'Delete' ? '1.5px solid #dc2626' : '1px solid #cbd5e1',
                        background: requestType === 'Delete' ? '#fef2f2' : '#ffffff',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <input 
                        type="radio" 
                        name="requestType" 
                        id="reqTypeDelete"
                        value="Delete" 
                        checked={requestType === 'Delete'} 
                        onChange={() => setRequestType('Delete')} 
                        style={{ cursor: 'pointer', margin: 0 }}
                      />
                      <label 
                        htmlFor="reqTypeDelete" 
                        style={{ 
                          cursor: 'pointer', 
                          fontSize: '0.84rem', 
                          fontWeight: '600', 
                          color: requestType === 'Delete' ? '#b91c1c' : '#475569', 
                          margin: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <i className='bx bx-trash' style={{ fontSize: '0.95rem' }}></i>
                        <span>Delete</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Conditional Fields based on Request Type */}
                {requestType === 'Delete' ? (
                  <div className="form-group" style={{ marginBottom: '1rem' }}>
                    <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#0f172a', marginBottom: '0.35rem', display: 'block' }}>
                      Reason for deletion <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <textarea 
                      className="form-control" 
                      rows={3} 
                      required 
                      placeholder="Please state the reason why this payment record should be deleted..." 
                      value={reasonForDeletion} 
                      onChange={(e) => setReasonForDeletion(e.target.value)}
                      style={{ fontSize: '0.85rem', resize: 'vertical' }}
                    />
                  </div>
                ) : (
                  <>
                    <div className="form-group" style={{ marginBottom: '1rem' }}>
                      <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#0f172a', marginBottom: '0.35rem', display: 'block' }}>
                        Update Amount <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input 
                        type="number" 
                        step="any"
                        min="0"
                        className="form-control" 
                        required 
                        placeholder="Enter updated amount" 
                        value={newValue} 
                        onChange={(e) => setNewValue(e.target.value)}
                        style={{ fontSize: '0.85rem' }}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: '1rem' }}>
                      <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#0f172a', marginBottom: '0.35rem', display: 'block' }}>
                        Reason for change <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <textarea 
                        className="form-control" 
                        rows={3} 
                        required 
                        placeholder="Please state the reason for this change..." 
                        value={reasonForChange} 
                        onChange={(e) => setReasonForChange(e.target.value)}
                        style={{ fontSize: '0.85rem', resize: 'vertical' }}
                      />
                    </div>
                  </>
                )}

                {/* Status Notice if request already exists */}
                {selectedRecordForChange.changeRequest && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    background: '#fffbeb',
                    border: '1px solid #fef3c7',
                    borderRadius: '6px',
                    padding: '0.5rem 0.75rem',
                    fontSize: '0.78rem',
                    color: '#92400e',
                    marginTop: '0.5rem'
                  }}>
                    <i className='bx bx-time' style={{ fontSize: '1rem', color: '#d97706' }}></i>
                    <span>
                      A <strong>{selectedRecordForChange.changeRequest.requestType}</strong> request is already pending review (submitted on {selectedRecordForChange.changeRequest.submittedAt}). Submitting again will update the request.
                    </span>
                  </div>
                )}
              </div>

              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.5rem', borderTop: '1px solid var(--border-color)', background: '#f8fafc' }}>
                <div>
                  {selectedRecordForChange.changeRequest && (
                    <button
                      type="button"
                      onClick={handleWithdrawChangeRequest}
                      style={{
                        background: 'none',
                        border: '1px solid #fecaca',
                        borderRadius: '6px',
                        padding: '0.45rem 0.85rem',
                        fontSize: '0.82rem',
                        color: '#dc2626',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem'
                      }}
                    >
                      <i className='bx bx-trash'></i> Withdraw Request
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button 
                    type="button" 
                    className="btn-outline" 
                    onClick={() => setIsChangeRequestModalOpen(false)}
                    style={{ padding: '0.45rem 1rem', fontSize: '0.85rem' }}
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    className="btn-primary"
                    style={{ padding: '0.45rem 1.25rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <i className='bx bx-send'></i> Submit Request
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Notification & Comments Modal */}
      <InvoiceNotificationModal
        isOpen={!!activeNotificationPayment}
        onClose={() => setActiveNotificationPayment(null)}
        payment={activeNotificationPayment}
      />

    </main>
  );
}

export default ClientPayments;
