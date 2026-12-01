import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGlobal } from '../context/GlobalContext';

function CustomSelect({ label, options, value, onChange, id }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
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

  const filteredOptions = options.filter(opt => 
    opt.label.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="filter-group" ref={dropdownRef}>
      <label>{label}</label>
      <div className={`custom-select ${isOpen ? 'active' : ''}`} id={id}>
        <div className="select-trigger" onClick={() => setIsOpen(!isOpen)}>
          <span>{value ? value.label : 'Select...'}</span>
          <div className="select-actions">
            {value && (
              <i className='bx bx-x clear-btn' onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }} style={{ display: 'block' }}></i>
            )}
            {!value && <i className='bx bxs-down-arrow arrow'></i>}
          </div>
        </div>
        {isOpen && (
          <div className="select-dropdown" style={{ display: 'flex' }}>
            <div className="search-box">
              <i className='bx bx-search'></i>
              <input 
                type="text" 
                placeholder="Search..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
            <ul className="options">
              {filteredOptions.map((opt, i) => (
                <li key={i} onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                  setSearchTerm('');
                }}>
                  {opt.label}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function Dashboard() {
  const navigate = useNavigate();
  
  const { events, updateEventStatus, requestReschedule, updateEventDetails, addEvent, addExpense, showToast, clients, resetEvents } = useGlobal();

  const savedOrders = JSON.parse(localStorage.getItem('division_orders') || '[]');

  const timeOptions = [
    { value: 'all', label: 'All Time' },
    { value: 'custom', label: 'Custom Time' },
    { value: '6m', label: 'Last 6 months' },
    { value: '1m', label: 'Last month' },
  ];

  const [order, setOrder] = useState({ value: 'all', label: 'All Orders' });
  const [division, setDivision] = useState({ value: 'all', label: 'All Divisions' });
  const [time, setTime] = useState(timeOptions[0]);

  const filteredOrdersForDropdown = savedOrders.filter(o => {
    if (division && division.value !== 'all') {
      return String(o.divisionId) === String(division.value) || o.divisionName === division.label;
    }
    return true;
  });

  const orderOptions = [{ value: 'all', label: 'All Orders' }, ...filteredOrdersForDropdown.map((o) => {
    const client = clients?.find(c => String(c.id) === String(o.divisionId) || c.divisionName === o.divisionName);
    return { 
      value: `${o.divisionName || 'Unknown'} | ${o.planStart} - ${o.plan}`, 
      label: `${o.divisionName || 'Unknown Division'} - ${o.planStart} - ${o.plan}`,
      clientName: client ? client.name : 'MantraCare Internal'
    };
  })];

  const filteredClientsForDropdown = (clients || []).filter(c => c.divisionName).filter(c => {
    if (order && order.value !== 'all') {
      const selectedOrder = savedOrders.find(o => `${o.divisionName || 'Unknown'} | ${o.planStart} - ${o.plan}` === order.value);
      if (selectedOrder) {
        return String(c.id) === String(selectedOrder.divisionId) || c.divisionName === selectedOrder.divisionName;
      }
    }
    return true;
  });

  const divisionOptions = [{ value: 'all', label: 'All Divisions' }, ...filteredClientsForDropdown.map(c => ({ 
    value: c.id.toString(), 
    label: c.divisionName 
  }))];

  // Add Expense State
  const [expenseModalEventId, setExpenseModalEventId] = useState(null);
  const [confirmCancelEventId, setConfirmCancelEventId] = useState(null);
  const [expenseData, setExpenseData] = useState({
    expenseType: 'Session Expense',
    deliveredBy: 'CS-Karan',
    amount: '',
    details: ''
  });

  const handleAddExpense = (e) => {
    e.preventDefault();
    const event = events.find(ev => ev.id === expenseModalEventId);
    
    addExpense({
      date: new Date().toISOString().split('T')[0],
      clientName: event?.clientName || 'MantraCare Internal',
      expenseType: expenseData.expenseType,
      details: expenseData.details,
      deliveredBy: expenseData.deliveredBy,
      amount: parseFloat(expenseData.amount),
      addedBy: 'CS-Karan',
      eventId: expenseModalEventId
    });

    showToast('Expense added successfully. Pending approval.', 5000);

    setExpenseModalEventId(null);
    setExpenseData({
      expenseType: 'Session Expense',
      deliveredBy: 'CS-Karan',
      amount: '',
      details: ''
    });
  };

  // Inline Row State
  const [isAdding, setIsAdding] = useState(false);
  const eventNameOptions = {
    webinar: ['Remote Work Wellness Webinar', 'Diversity & Inclusion Webinar'],
    seminar: ['Leadership Seminar 2026', 'Team Building Seminar'],
    assessment: ['Q3 Performance Assessment', 'Annual Culture Assessment'],
    cadence: ['Monthly CS Cadence', 'Quarterly Business Review (QBR)', 'Bi-Weekly CS Sync']
  };

  const [newActivity, setNewActivity] = useState({
    sessionDate: '',
    sessionType: 'webinar',
    sessionName: eventNameOptions.webinar[0]
  });

  const handleSaveInline = () => {
    if (!newActivity.sessionDate || !newActivity.sessionName) {
      showToast('Please fill out Date and Event Name', 3000, 'error');
      return;
    }

    let defaultOrderName = '';
    let defaultClientName = 'MantraCare Internal';
    if (order && order.value !== 'all') {
      defaultOrderName = order.value;
      const foundOrder = orderOptions.find(o => o.value === defaultOrderName);
      if (foundOrder) defaultClientName = foundOrder.clientName || 'MantraCare Internal';
    } else if (orderOptions.length > 1) {
      defaultOrderName = orderOptions[1].value;
      defaultClientName = orderOptions[1].clientName || 'MantraCare Internal';
    }

    addEvent({
      submittedOn: new Date().toISOString().split('T')[0],
      sessionName: newActivity.sessionName,
      clientName: defaultClientName,
      sessionDate: newActivity.sessionDate,
      sessionType: newActivity.sessionType,
      location: 'Online',
      expertExp: 0,
      genderPref: 'no_preference',
      budget: 0,
      otherCosts: 0,
      orderName: defaultOrderName,
      requirements: 'Generated from inline CS Calendar.',
      status: 'tentative',
      createdBy: 'CS-Karan'
    });

    setIsAdding(false);
    setNewActivity({ sessionDate: '', sessionType: 'webinar', sessionName: eventNameOptions.webinar[0] });
  };

  // Reschedule Prompt State
  const [showReschedulePrompt, setShowReschedulePrompt] = useState(false);
  const [showRescheduleDatepicker, setShowRescheduleDatepicker] = useState(false);
  const [newRescheduleDate, setNewRescheduleDate] = useState('');
  const [reschedulingEventId, setReschedulingEventId] = useState(null);

  // Today and Mark Complete State
  const [todayActionId, setTodayActionId] = useState(null);
  const [markCompleteId, setMarkCompleteId] = useState(null);
  const [participantCount, setParticipantCount] = useState('');

  const today = new Date().toISOString().split('T')[0];

  // We map the global events to the dashboard table.
  // Instead of static webinars, we use actual events.

  const renderStatus = (status, createdBy) => {
    switch (status) {
      case 'pending_confirmation': 
        return <span className="status-pill status-tentative"><i className='bx bx-time'></i> {createdBy && createdBy.startsWith('HR') ? `Added by ${createdBy}` : 'Pending Confirmation'}</span>;
      case 'provider_allocation_pending': 
        return <span className="status-pill status-approved"><i className='bx bx-user-plus'></i> Provider Allocation Pending</span>;
      case 'event_scheduled': 
        return <span className="status-pill status-complete"><i className='bx bx-check-circle'></i> Event Scheduled</span>;
      case 'event_completed': 
        return <span className="status-pill status-complete"><i className='bx bx-check-double'></i> Event Completed</span>;
      case 'reschedule_requested':
        return <span className="status-pill status-tentative" style={{ color: 'var(--orange)', borderColor: 'var(--orange)' }}><i className='bx bx-calendar-exclamation'></i> Reschedule Requested</span>;
      case 'date_change_requested':
        return <span className="status-pill status-tentative" title="Request to Change the Date: click on edit and change the session date" style={{ color: 'var(--orange)', borderColor: 'var(--orange)', cursor: 'help' }}><i className='bx bx-calendar-edit'></i> Request to Change Date</span>;
      case 'complete': 
      case 'completed':
      case 'event_completed':
        return <span className="status-pill status-approved"><i className='bx bx-check-circle'></i> Completed</span>;
      case 'approved': return <span className="status-pill status-approved"><i className='bx bx-check-circle'></i> Approved</span>;
      case 'tentative': return <span className="status-pill status-tentative"><i className='bx bx-time'></i> Tentative</span>;
      case 'canceled_by_cs':
      case 'canceled_by_hr':
        const byWhom = status === 'canceled_by_cs' ? 'CS' : 'HR';
        return <span className="status-pill" style={{ color: 'var(--text-muted)', borderColor: 'var(--text-muted)', backgroundColor: 'var(--bg-light)' }}><i className='bx bx-x-circle'></i> Canceled by {byWhom}</span>;
      default: return <span className="status-pill status-tentative"><i className='bx bx-time'></i> {status}</span>;
    }
  };

  return (
    <main className="main-content">
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
          <h1>Calendar</h1>
          <button className="btn-outline" style={{ borderColor: 'var(--red)', color: 'var(--red)', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => {
            if (window.confirm('Are you sure you want to delete all events on this page?')) {
              resetEvents();
              window.location.reload();
            }
          }}>
            <i className='bx bx-reset'></i> Reset Events
          </button>
        </div>
        
        <div className="filters">
          <CustomSelect label="Order" options={orderOptions} value={order} onChange={setOrder} id="orderSelect" />
          <CustomSelect label="Division" options={divisionOptions} value={division} onChange={setDivision} id="divisionSelect" />
          <CustomSelect label="Time Range" options={timeOptions} value={time} onChange={setTime} id="timeRangeSelect" />
        </div>

        {time?.value === 'custom' && (
          <div className="custom-date-range" id="customDateRange">
            <div className="date-input">
              <label>Start date :</label>
              <input type="date" defaultValue="2021-08-24" />
            </div>
            <div className="date-input">
              <label>End date :</label>
              <input type="date" defaultValue="2031-08-24" />
            </div>
          </div>
        )}
      </div>

      <div className="toolbar">
        <div className="status-legends">
          <span className="legend"><i className='bx bx-check-circle text-green'></i> Complete</span>
          <span className="legend"><i className='bx bx-check-circle text-green'></i> Approved</span>
          <span className="legend"><i className='bx bx-time text-orange'></i> Tentative</span>
          <span className="legend"><i className='bx bx-error-circle text-red'></i> Reschedule</span>
          <span className="legend"><i className='bx bx-x-circle text-gray'></i> Cancelled</span>
          <span className="legend"><i className='bx bx-shield-quarter text-yellow'></i> Special Approval</span>
        </div>
        <button className="btn-primary">
          <i className='bx bx-copy'></i> Use Existing Template
        </button>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>DATE</th>
              <th>UPDATE AT</th>
              <th>CREATED BY</th>
              <th>CATEGORY</th>
              <th>EVENT NAME</th>
              <th>STATUS</th>
              <th>COMMENT</th>
              <th>PARTICIPANTS</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {events
              .filter(w => {
                let matches = true;
                if (order && order.value !== 'all') {
                  matches = matches && w.orderName === order.value;
                }
                if (division && division.value !== 'all') {
                  const evOrder = savedOrders.find(o => `${o.divisionName || 'Unknown'} | ${o.planStart} - ${o.plan}` === w.orderName);
                  if (evOrder) {
                    matches = matches && (String(evOrder.divisionId) === String(division.value) || evOrder.divisionName === division.label);
                  } else {
                    // if it doesn't have an order mapped, we can't tie it to a division, hide it.
                    matches = false;
                  }
                }
                if (time && time.value !== 'all' && time.value !== 'custom') {
                  const evDate = new Date(w.sessionDate);
                  const now = new Date();
                  if (time.value === '6m') {
                    const sixMonthsAgo = new Date();
                    sixMonthsAgo.setMonth(now.getMonth() - 6);
                    matches = matches && (evDate >= sixMonthsAgo);
                  } else if (time.value === '1m') {
                    const oneMonthAgo = new Date();
                    oneMonthAgo.setMonth(now.getMonth() - 1);
                    matches = matches && (evDate >= oneMonthAgo);
                  }
                }
                return matches;
              })
              .map((w, i) => (
              <tr key={i}>
                <td style={{ whiteSpace: 'nowrap' }}>{w.sessionDate}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{w.submittedOn}</td>
                <td>
                  <div style={{ whiteSpace: 'nowrap' }}>
                    {w.createdBy || 'CS-Karan'}<br/>
                    <small style={{ color: 'var(--text-muted)' }}>{w.submittedOn}</small>
                  </div>
                </td>
                <td>
                  <span style={{
                    color: (w.sessionType || 'webinar').toLowerCase() === 'onsite' ? 'var(--orange)' : 'var(--primary)',
                    fontWeight: '500',
                    textTransform: 'capitalize'
                  }}>
                    {w.sessionType || 'Webinar'}
                  </span>
                </td>
                <td className="event-name">{w.sessionName}</td>
                <td>{renderStatus(w.status ? w.status.toLowerCase() : 'tentative', w.createdBy)}</td>
                <td className="comment">{w.comments && w.comments.length > 0 ? w.comments[0].text : '-'}</td>
                <td>{w.participantCount || 0}</td>
                <td className="actions">
                  <button className="action-btn edit" title="View" onClick={() => navigate(`/edit?id=${w.id}`)}>
                    <i className='bx bx-show'></i>
                  </button>

                  {w.status === 'event_scheduled' ? (
                    w.sessionDate > today ? (
                      <button className="action-btn delete" title="Cancel/Reschedule" onClick={() => {
                        setReschedulingEventId(w.id);
                        setShowReschedulePrompt(true);
                      }}>
                        <i className='bx bx-minus-circle'></i>
                      </button>
                    ) : w.sessionDate === today ? (
                      <button className="action-btn edit" title="Update Session" onClick={() => {
                        setTodayActionId(w.id);
                      }}>
                        <i className='bx bx-pencil'></i>
                      </button>
                    ) : (
                      <button className="action-btn" title="Mark Complete" style={{ color: 'var(--green)', background: 'transparent' }} onClick={() => {
                        setMarkCompleteId(w.id);
                      }}>
                        <i className='bx bx-check-circle' style={{ fontSize: '1.25rem' }}></i>
                      </button>
                    )
                  ) : (
                    (!w.status || (w.status.toLowerCase() !== 'canceled_by_cs' && w.status.toLowerCase() !== 'canceled_by_hr' && w.status.toLowerCase() !== 'complete' && w.status.toLowerCase() !== 'completed' && w.status.toLowerCase() !== 'event_completed')) && (
                      <button className="action-btn delete" title="Cancel" onClick={() => {
                        setConfirmCancelEventId(w.id);
                      }}>
                        <i className='bx bx-minus-circle'></i>
                      </button>
                    )
                  )}
                  {(w.status === 'complete' || w.status === 'completed' || w.status === 'event_completed') && (
                    <button className="action-btn" title="Update Session" disabled style={{ color: '#ccc', cursor: 'not-allowed', background: 'transparent' }}>
                      <i className='bx bx-pencil'></i>
                    </button>
                  )}
                </td>
              </tr>
            ))}
            
            {/* Inline Add Row */}
            {isAdding && (
              <tr style={{ background: '#f8fafc', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.05)' }}>
                <td style={{ padding: '0.75rem 0.5rem' }}>
                  <input 
                    type="date" 
                    className="form-control" 
                    style={{ padding: '0.5rem 0.75rem', width: '140px', fontSize: '0.85rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none', transition: 'border-color 0.2s' }} 
                    value={newActivity.sessionDate}
                    onChange={(e) => setNewActivity({...newActivity, sessionDate: e.target.value})}
                  />
                </td>
                <td style={{ padding: '0.75rem 0.5rem' }}>-</td>
                <td style={{ padding: '0.75rem 0.5rem', fontWeight: '500' }}>CS-Karan</td>
                <td style={{ padding: '0.75rem 0.5rem' }}>
                  <select 
                    className="form-control" 
                    style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none', transition: 'border-color 0.2s', width: '120px' }}
                    value={newActivity.sessionType}
                    onChange={(e) => {
                      const newType = e.target.value;
                      setNewActivity({
                        ...newActivity, 
                        sessionType: newType,
                        sessionName: eventNameOptions[newType][0]
                      });
                    }}
                  >
                    <option value="webinar">Webinar</option>
                    <option value="seminar">Seminar</option>
                    <option value="assessment">Assessment</option>
                    <option value="cadence">Cadence</option>
                  </select>
                </td>
                <td style={{ padding: '0.75rem 0.5rem' }}>
                  <select 
                    className="form-control" 
                    style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none', transition: 'border-color 0.2s', minWidth: '200px' }}
                    value={newActivity.sessionName}
                    onChange={(e) => setNewActivity({...newActivity, sessionName: e.target.value})}
                  >
                    {eventNameOptions[newActivity.sessionType].map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </td>
                <td style={{ padding: '0.75rem 0.5rem' }}>
                  <span className="status-pill status-tentative" style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', padding: '0.25rem 0.6rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: '600' }}>
                    <i className='bx bx-time' style={{ marginRight: '4px' }}></i> Tentative
                  </span>
                </td>
                <td style={{ padding: '0.75rem 0.5rem' }}>-</td>
                <td style={{ padding: '0.75rem 0.5rem', fontWeight: '500' }}>0</td>
                <td className="actions" style={{ gap: '0.5rem', padding: '0.75rem 0.5rem' }}>
                  <button className="btn-primary" style={{ padding: '0.4rem 1rem', fontSize: '0.85rem', borderRadius: '6px', background: '#3b82f6', border: 'none', color: 'white', fontWeight: '600' }} onClick={handleSaveInline}>
                    Save
                  </button>
                  <button className="btn-outline" style={{ padding: '0.4rem 1rem', fontSize: '0.85rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: 'white', color: '#475569', fontWeight: '600' }} onClick={() => setIsAdding(false)}>
                    Cancel
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: '1.5rem', display: 'flex' }}>
        <button 
          className="btn-primary" 
          onClick={() => setIsAdding(true)} 
          disabled={isAdding || !order || order.value === 'all' || !division || division.value === 'all'}
          title={(!order || order.value === 'all' || !division || division.value === 'all') ? "Please select both Order and Division to add an activity" : ""}
          style={{
            opacity: (!order || order.value === 'all' || !division || division.value === 'all') ? 0.6 : 1,
            cursor: (!order || order.value === 'all' || !division || division.value === 'all') ? 'not-allowed' : 'pointer'
          }}
        >
          <i className='bx bx-plus'></i> Add Activity
        </button>
      </div>

      {/* Reschedule Prompt Modal */}
      {showReschedulePrompt && (
        <div className="modal-overlay" onClick={() => { setShowReschedulePrompt(false); setShowRescheduleDatepicker(false); setReschedulingEventId(null); }}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h2>Action Not Allowed</h2>
              <button className="close-btn" onClick={() => { setShowReschedulePrompt(false); setShowRescheduleDatepicker(false); setReschedulingEventId(null); }}><i className='bx bx-x'></i></button>
            </div>
            <div className="modal-body text-center">
              {!showRescheduleDatepicker ? (
                <>
                  <p style={{ marginBottom: '1.5rem', lineHeight: '1.5' }}>
                    Since the expert is assigned it can not be Deleted. Do you instead want to raise a reschedule request?
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                    <button className="btn-primary" onClick={() => setShowRescheduleDatepicker(true)}>Yes</button>
                    <button className="btn-outline" onClick={() => setShowReschedulePrompt(false)}>No</button>
                  </div>
                </>
              ) : (
                <>
                  <p style={{ marginBottom: '1rem' }}>Please select a new date:</p>
                  <input 
                    type="date" 
                    className="form-control" 
                    value={newRescheduleDate} 
                    onChange={e => setNewRescheduleDate(e.target.value)} 
                    style={{ marginBottom: '1.5rem', width: '100%' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                    <button className="btn-primary" onClick={() => {
                      if (!newRescheduleDate) { showToast('Please select a date.', 3000, 'error'); return; }
                      if (reschedulingEventId) {
                        requestReschedule(reschedulingEventId, newRescheduleDate);
                        showToast("Request sent to the Team.", 3000);
                        setShowReschedulePrompt(false);
                        setShowRescheduleDatepicker(false);
                        setNewRescheduleDate('');
                        setReschedulingEventId(null);
                      }
                    }}>Submit Request</button>
                    <button className="btn-outline" onClick={() => { setShowReschedulePrompt(false); setShowRescheduleDatepicker(false); setNewRescheduleDate(''); setReschedulingEventId(null); }}>Cancel</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Today Action Modal */}
      {todayActionId && (
        <div className="modal-overlay" onClick={() => setTodayActionId(null)}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h2>Update Today's Session</h2>
              <button className="close-btn" onClick={() => setTodayActionId(null)}><i className='bx bx-x'></i></button>
            </div>
            <div className="modal-body text-center">
              <p style={{ marginBottom: '1.5rem', lineHeight: '1.5' }}>
                How would you like to update this session?
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '0 2rem' }}>
                <button className="btn-primary" style={{ background: 'var(--green)', borderColor: 'var(--green)' }} onClick={() => {
                  setMarkCompleteId(todayActionId);
                  setTodayActionId(null);
                }}>Mark as Complete</button>
                <button className="btn-primary" onClick={() => {
                  setReschedulingEventId(todayActionId);
                  setShowRescheduleDatepicker(true);
                  setShowReschedulePrompt(true);
                  setTodayActionId(null);
                }}>Reschedule Session</button>
                <button className="btn-outline" onClick={() => setTodayActionId(null)}>Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mark Complete Modal */}
      {markCompleteId && (
        <div className="modal-overlay" onClick={() => { setMarkCompleteId(null); setParticipantCount(''); }}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h2>Mark as Complete</h2>
              <button className="close-btn" onClick={() => { setMarkCompleteId(null); setParticipantCount(''); }}><i className='bx bx-x'></i></button>
            </div>
            <div className="modal-body">
              <div style={{ backgroundColor: 'rgba(255, 152, 0, 0.1)', borderLeft: '4px solid var(--orange)', padding: '1rem', marginBottom: '1.5rem', borderRadius: '4px' }}>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-color)' }}>
                  <i className='bx bx-error-circle' style={{ color: 'var(--orange)', marginRight: '6px', verticalAlign: 'middle', fontSize: '1.2rem' }}></i>
                  <strong>Warning:</strong> Please add any Session Expenses before proceeding. Once marked as complete, you will not be able to add any session expenses.
                </p>
              </div>
              <div className="form-group">
                <label>Update Participant Count <span className="text-red">*</span></label>
                <input 
                  type="number" 
                  className="form-control" 
                  min="0"
                  required
                  value={participantCount}
                  onChange={(e) => setParticipantCount(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
              <button className="btn-outline" onClick={() => { setMarkCompleteId(null); setParticipantCount(''); }}>Cancel</button>
              <button className="btn-primary" style={{ background: 'var(--green)', borderColor: 'var(--green)' }} onClick={() => {
                if (!participantCount) {
                  showToast('Please enter a participant count.', 3000, 'error');
                  return;
                }
                updateEventDetails(markCompleteId, { 
                  participantCount: parseInt(participantCount, 10), 
                  status: 'complete' 
                });
                setMarkCompleteId(null);
                setParticipantCount('');
              }}>Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {expenseModalEventId && (
        <div className="modal-overlay" onClick={() => setExpenseModalEventId(null)}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h2>Add Session Expense</h2>
              <button className="close-btn" onClick={() => setExpenseModalEventId(null)}><i className='bx bx-x'></i></button>
            </div>
            <form onSubmit={handleAddExpense}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Expense Type <span className="text-red">*</span></label>
                  <select 
                    className="form-control" 
                    required
                    value={expenseData.expenseType}
                    onChange={(e) => setExpenseData({...expenseData, expenseType: e.target.value})}
                  >
                    <option value="Session Expense">Session Expense</option>
                    <option value="Travel">Travel</option>
                    <option value="Equipment">Equipment</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Amount <span className="text-red">*</span></label>
                  <input 
                    type="number" 
                    className="form-control" 
                    min="0"
                    step="0.01"
                    required
                    value={expenseData.amount}
                    onChange={(e) => setExpenseData({...expenseData, amount: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>Delivered By <span className="text-red">*</span></label>
                  <input 
                    type="text" 
                    className="form-control" 
                    required
                    value={expenseData.deliveredBy}
                    onChange={(e) => setExpenseData({...expenseData, deliveredBy: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>Details</label>
                  <textarea 
                    className="form-control" 
                    rows="3"
                    value={expenseData.details}
                    onChange={(e) => setExpenseData({...expenseData, details: e.target.value})}
                  ></textarea>
                </div>
              </div>
              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                <button type="button" className="btn-outline" onClick={() => setExpenseModalEventId(null)}>Cancel</button>
                <button type="submit" className="btn-primary" style={{ background: 'var(--green)', borderColor: 'var(--green)' }}>Submit Expense</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Cancel Event Modal */}
      {confirmCancelEventId && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.4)', zIndex: 3000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(2px)'
        }}>
          <div style={{
            background: 'white', borderRadius: '12px', width: '90%', maxWidth: '400px',
            display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
            overflow: 'hidden'
          }}>
            <div style={{ padding: '1.5rem 1.5rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ width: '48px', height: '48px', background: '#fee2e2', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
                <i className='bx bx-error-circle' style={{ fontSize: '1.8rem', color: '#b91c1c' }}></i>
              </div>
              <h3 style={{ margin: '0 0 0.5rem 0', color: '#0f172a', fontSize: '1.15rem', fontWeight: '700' }}>Cancel Event</h3>
              <p style={{ margin: 0, color: '#64748b', fontSize: '0.95rem', lineHeight: '1.5' }}>
                Are you sure you want to cancel this event? This action will mark it as canceled.
              </p>
            </div>
            <div style={{ padding: '1rem 1.5rem 1.5rem', display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
              <button
                onClick={() => {
                  updateEventStatus(confirmCancelEventId, 'canceled_by_cs');
                  showToast('Event canceled successfully', 3000);
                  setConfirmCancelEventId(null);
                }}
                style={{ padding: '0.5rem 1.25rem', background: '#ef4444', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', fontSize: '0.95rem' }}
              >
                Yes, Cancel
              </button>
              <button
                onClick={() => setConfirmCancelEventId(null)}
                style={{ padding: '0.5rem 1.25rem', background: 'white', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontWeight: '500', fontSize: '0.95rem' }}
              >
                Keep Event
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default Dashboard;
