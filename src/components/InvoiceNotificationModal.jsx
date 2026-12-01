import React, { useState, useEffect, useRef } from 'react';
import CommentReactions from './CommentReactions';
import {
  getInvoiceParticipants,
  addInvoiceParticipant,
  removeInvoiceParticipant,
  getInvoiceActivities,
  addInvoiceComment,
  markInvoiceActivitiesRead,
  markInvoiceActivitiesUnread,
  getInvoiceUnreadCount,
  toggleInvoiceActivityReaction,
  getEmailTemplatePreview,
  formatMessageTime,
  getMessageDateCategory
} from '../utils/notificationService';

export default function InvoiceNotificationModal({ isOpen, onClose, payment }) {
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'participants' | 'emails'
  const [activities, setActivities] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [previewEmail, setPreviewEmail] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [isRecipientsExpanded, setIsRecipientsExpanded] = useState(false);
  const [isAddParticipantOpen, setIsAddParticipantOpen] = useState(false);

  const feedScrollRef = useRef(null);
  const feedBottomRef = useRef(null);

  const scrollToBottom = (behavior = 'auto') => {
    if (feedBottomRef.current) {
      feedBottomRef.current.scrollIntoView({ behavior });
    } else if (feedScrollRef.current) {
      feedScrollRef.current.scrollTop = feedScrollRef.current.scrollHeight;
    }
  };

  // Auto-fetch logged-in user identity (no dropdown)
  const loggedInUser = (() => {
    try {
      const stored = localStorage.getItem('logged_in_user');
      if (stored) return JSON.parse(stored);
    } catch { }
    return { name: 'Karan Hinduja', role: 'Admin', email: 'hinduja1988@gmail.com' };
  })();
  const currentUserName = loggedInUser.name || 'Karan Hinduja';

  // New participant form state
  const [newPartName, setNewPartName] = useState('');
  const [newPartEmail, setNewPartEmail] = useState('');
  const [newPartRole, setNewPartRole] = useState('CS');
  const [selectedCorpUserKey, setSelectedCorpUserKey] = useState('');
  const [newPartNotifTypes, setNewPartNotifTypes] = useState(['All Invoice Notification', 'All Payment Notification']);

  const invoiceKey = payment?.id || payment?.invoiceNumber || 'INV';
  const invoiceNum = payment?.invoiceNumber || (payment?.invoiceLink ? payment.invoiceLink.split('/').pop() : `INV-${payment?.id || 'N/A'}`);
  const clientName = payment?.clientName || 'Corporate Client';

  const reloadData = () => {
    if (!invoiceKey) return;
    setActivities(getInvoiceActivities(invoiceKey));
    setParticipants(getInvoiceParticipants(invoiceKey, payment));
    markInvoiceActivitiesRead(invoiceKey);
  };

  useEffect(() => {
    if (isOpen && payment) {
      reloadData();
      setActiveTab('feed');
      setPreviewEmail(null);
      setIsRecipientsExpanded(false);
      setIsAddParticipantOpen(false);
    }
  }, [isOpen, payment]);

  useEffect(() => {
    const handleUpdate = () => {
      if (isOpen && payment) {
        setActivities(getInvoiceActivities(invoiceKey));
        setParticipants(getInvoiceParticipants(invoiceKey, payment));
      }
    };
    window.addEventListener('ar_notification_update', handleUpdate);
    return () => window.removeEventListener('ar_notification_update', handleUpdate);
  }, [isOpen, payment, invoiceKey]);

  // Auto-scroll to latest message at bottom on open, tab switch, or new activity
  useEffect(() => {
    if (isOpen && activeTab === 'feed') {
      const timer = setTimeout(() => {
        scrollToBottom('auto');
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen, activeTab, activities.length]);

  const handleFeedScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    setShowScrollToBottom(scrollHeight - scrollTop - clientHeight > 100);
  };

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        if (previewEmail) {
          setPreviewEmail(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, previewEmail, onClose]);

  if (!isOpen || !payment) return null;

  const handleAddComment = (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    addInvoiceComment(invoiceKey, commentText.trim(), currentUserName, replyingTo);
    setCommentText('');
    setReplyingTo(null);
    const inputEl = document.getElementById('modal-comment-input');
    if (inputEl) inputEl.style.height = '24px';
    reloadData();
    setTimeout(() => {
      scrollToBottom('smooth');
    }, 60);
  };

  // Resolve users added in the corporate for a given role ('CS' | 'HR' | 'Accounts' | 'BD')
  const getCorporateUsersForRole = (targetRole) => {
    const users = [];
    const seen = new Set();

    const addUser = (name, email, roleLabel) => {
      const cleanEmail = (email || '').trim();
      const cleanName = (name || '').trim() || (cleanEmail ? cleanEmail.split('@')[0] : '');
      if (!cleanEmail || !cleanEmail.includes('@')) return;
      const key = cleanEmail.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      users.push({ name: cleanName, email: cleanEmail, roleLabel: roleLabel || targetRole });
    };

    const matchesTargetRole = (roleStr) => {
      const r = (roleStr || '').toLowerCase().trim();
      if (targetRole === 'CS') return r === 'cs' || r.includes('customer success');
      if (targetRole === 'HR') return r === 'hr' || r === 'ht' || r.includes('human resource');
      if (targetRole === 'Accounts') return r.includes('account') || r.includes('finance') || r.includes('billing');
      if (targetRole === 'BD') return r === 'bd' || r.includes('business development');
      return false;
    };

    try {
      const targetClientName = (payment?.clientName || '').toLowerCase().trim();
      const divIds = new Set();
      const divNames = new Set();

      if (payment?.divisionId) divIds.add(String(payment.divisionId));

      // Resolve divisionId from division_orders if orderId is present
      const orders = JSON.parse(localStorage.getItem('division_orders') || '[]');
      if (Array.isArray(orders) && payment?.orderId && payment.orderId !== 'Null') {
        const matchedOrder = orders.find(o => String(o.id) === String(payment.orderId));
        if (matchedOrder?.divisionId) divIds.add(String(matchedOrder.divisionId));
        if (matchedOrder?.divisionName) divNames.add(String(matchedOrder.divisionName));
      }

      // Check cs-admin-clients for matching corporate & its divisions
      const clients = JSON.parse(localStorage.getItem('cs-admin-clients') || '[]');
      if (Array.isArray(clients)) {
        clients.forEach(c => {
          const cName = (c.name || c.clientName || '').toLowerCase().trim();
          const clientMatch = !targetClientName || (cName && (cName === targetClientName || cName.includes(targetClientName) || targetClientName.includes(cName)));
          if (clientMatch && Array.isArray(c.divisions)) {
            c.divisions.forEach(d => {
              if (d.id) divIds.add(String(d.id));
              if (d.divisionName) divNames.add(String(d.divisionName));
              (d.roles || []).forEach(r => {
                if (matchesTargetRole(r.role)) addUser(r.name, r.email, r.role);
              });
              if (targetRole === 'Accounts') {
                (d.billingSpocs || []).forEach(s => addUser(s.name, s.email, s.department || 'Accounts'));
              }
            });
          }
        });
      }

      // Check localStorage division_roles_*, division_invites_*, onboardingFiled_*
      divIds.forEach(dId => {
        try {
          const dRoles = JSON.parse(localStorage.getItem(`division_roles_${dId}`) || '[]');
          if (Array.isArray(dRoles)) dRoles.forEach(r => { if (matchesTargetRole(r.role)) addUser(r.name, r.email, r.role); });
        } catch {}
        try {
          const dInvites = JSON.parse(localStorage.getItem(`division_invites_${dId}`) || '[]');
          if (Array.isArray(dInvites)) dInvites.forEach(inv => { if (matchesTargetRole(inv.role)) addUser(inv.name, inv.email, inv.role); });
        } catch {}
        if (targetRole === 'Accounts') {
          try {
            const onb = JSON.parse(localStorage.getItem(`onboardingFiled_${dId}`) || 'null');
            if (onb && Array.isArray(onb.billingSpocs)) {
              onb.billingSpocs.forEach(s => addUser(s.name, s.email, s.department || 'Accounts'));
            }
          } catch {}
        }
      });

      divNames.forEach(dName => {
        try {
          const dRoles = JSON.parse(localStorage.getItem(`division_roles_${dName}`) || '[]');
          if (Array.isArray(dRoles)) dRoles.forEach(r => { if (matchesTargetRole(r.role)) addUser(r.name, r.email, r.role); });
        } catch {}
      });
    } catch (e) {
      console.error('Error loading corporate users by role:', e);
    }

    return users;
  };

  const corporateUsersForSelectedRole = getCorporateUsersForRole(newPartRole);

  const handleAddParticipant = (e) => {
    e.preventDefault();
    if (!newPartEmail.trim() || !newPartEmail.includes('@')) {
      alert('Please select a user or enter a valid email address');
      return;
    }
    if (newPartNotifTypes.length === 0) {
      alert('Please select at least one Notification Type');
      return;
    }

    addInvoiceParticipant(invoiceKey, {
      name: newPartName.trim() || newPartEmail.split('@')[0],
      email: newPartEmail.trim(),
      role: newPartRole,
      notificationTypes: [...newPartNotifTypes]
    }, payment);

    setNewPartName('');
    setNewPartEmail('');
    setSelectedCorpUserKey('');
    setNewPartNotifTypes(['All Invoice Notification', 'All Payment Notification']);
    setIsAddParticipantOpen(false);
    reloadData();
  };

  const handleRemoveParticipant = (email) => {
    removeInvoiceParticipant(invoiceKey, email, payment);
    reloadData();
  };

  const getActivityIcon = (type) => {
    switch (type) {
      case 'INVOICE_CREATED':
      case 'INVOICE_UPLOADED':
        return { icon: 'bx-file-blank', color: '#2563eb', bg: '#eff6ff' };
      case 'PAYMENT_ADDED':
        return { icon: 'bx-check-circle', color: '#16a34a', bg: '#f0fdf4' };
      case 'SCHEDULE_CREATED':
        return { icon: 'bx-calendar-event', color: '#d97706', bg: '#fef3c7' };
      case 'INVOICE_EDITED':
        return { icon: 'bx-edit', color: '#7c3aed', bg: '#f5f3ff' };
      case 'COMMENT_ADDED':
      default:
        return { icon: 'bx-comment-detail', color: '#0284c7', bg: '#e0f2fe' };
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(3px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
    >
      <div
        className="modal-container"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          width: '100%',
          maxWidth: '720px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
          overflow: 'hidden'
        }}
      >
        {/* Modal Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#f8fafc'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{
                background: '#e0e7ff',
                color: '#4338ca',
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem'
              }}>
                <i className='bx bx-bell'></i>
              </span>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '700', color: '#0f172a' }}>
                Notifications & Comments
              </h2>
            </div>
            <div style={{ marginTop: '0.25rem', fontSize: '0.82rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span><strong>Invoice:</strong> <span style={{ color: '#2563eb', fontWeight: '600' }}>{invoiceNum}</span></span>
              <span>•</span>
              <span><strong>Client:</strong> {clientName}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '1.4rem',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '0.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '6px'
            }}
          >
            <i className='bx bx-x'></i>
          </button>
        </div>

        {/* Tab Navigation */}
        <div style={{
          display: 'flex',
          borderBottom: '1px solid #e2e8f0',
          background: '#ffffff',
          padding: '0 1.5rem'
        }}>
          <button
            onClick={() => setActiveTab('feed')}
            style={{
              padding: '0.75rem 1rem',
              border: 'none',
              borderBottom: activeTab === 'feed' ? '2px solid #4f46e5' : '2px solid transparent',
              background: 'transparent',
              color: activeTab === 'feed' ? '#4f46e5' : '#64748b',
              fontWeight: activeTab === 'feed' ? '600' : '500',
              fontSize: '0.875rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <i className='bx bx-history'></i> Activity & Comments
            <span style={{
              background: activeTab === 'feed' ? '#e0e7ff' : '#f1f5f9',
              color: activeTab === 'feed' ? '#4338ca' : '#64748b',
              padding: '0.1rem 0.45rem',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: '600'
            }}>
              {activities.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('participants')}
            style={{
              padding: '0.75rem 1rem',
              border: 'none',
              borderBottom: activeTab === 'participants' ? '2px solid #4f46e5' : '2px solid transparent',
              background: 'transparent',
              color: activeTab === 'participants' ? '#4f46e5' : '#64748b',
              fontWeight: activeTab === 'participants' ? '600' : '500',
              fontSize: '0.875rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <i className='bx bx-group'></i> Notification Recipients
            <span style={{
              background: activeTab === 'participants' ? '#e0e7ff' : '#f1f5f9',
              color: activeTab === 'participants' ? '#4338ca' : '#64748b',
              padding: '0.1rem 0.45rem',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: '600'
            }}>
              {participants.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('emails')}
            style={{
              padding: '0.75rem 1rem',
              border: 'none',
              borderBottom: activeTab === 'emails' ? '2px solid #4f46e5' : '2px solid transparent',
              background: 'transparent',
              color: activeTab === 'emails' ? '#4f46e5' : '#64748b',
              fontWeight: activeTab === 'emails' ? '600' : '500',
              fontSize: '0.875rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <i className='bx bx-mail-send'></i> Email Templates & Logs
          </button>
        </div>

        {/* Tab Content Area */}
        {activeTab === 'feed' ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>
            {/* Scrollable feed items */}
            <div
              ref={feedScrollRef}
              onScroll={handleFeedScroll}
              style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem', background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
            >
              {/* Feed items */}
              {activities.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#94a3b8' }}>
                  <i className='bx bx-message-square-detail' style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}></i>
                  <p style={{ margin: 0, fontWeight: '500' }}>No activity or comments recorded yet for this invoice.</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem' }}>Leave a comment below or trigger notifications via invoice updates.</p>
                </div>
              ) : (
                (() => {
                  let lastDateCategory = null;
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {activities.map((act) => {
                        const iconStyle = getActivityIcon(act.type);
                        const dateCategory = getMessageDateCategory(act.timestamp);
                        const showDateDivider = dateCategory !== lastDateCategory;
                        lastDateCategory = dateCategory;

                        return (
                          <React.Fragment key={act.id}>
                            {/* WhatsApp Centered Floating Date Divider */}
                            {showDateDivider && (
                              <div style={{ display: 'flex', justifyContent: 'center', margin: '0.65rem 0 0.35rem' }}>
                                <span style={{
                                  background: '#e2e8f0',
                                  color: '#475569',
                                  fontSize: '0.72rem',
                                  fontWeight: '600',
                                  padding: '0.2rem 0.75rem',
                                  borderRadius: '8px',
                                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                  textTransform: 'capitalize'
                                }}>
                                  {dateCategory}
                                </span>
                              </div>
                            )}

                            <div
                              style={{
                                background: '#ffffff',
                                border: '1px solid #e2e8f0',
                                borderRadius: '8px',
                                padding: '1rem',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.5rem',
                                boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.03)'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                  <span style={{
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '6px',
                                    background: iconStyle.bg,
                                    color: iconStyle.color,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '1rem'
                                  }}>
                                    <i className={`bx ${iconStyle.icon}`}></i>
                                  </span>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: '600', fontSize: '0.88rem', color: '#1e293b' }}>
                                      {act.title || 'System Notification'}
                                    </span>
                                    <span style={{ color: '#cbd5e1', fontSize: '0.8rem', userSelect: 'none' }}>|</span>
                                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                      by <span style={{ fontWeight: '500', color: '#334155' }}>{act.author || 'System'}</span>
                                    </span>
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                  {act.emailSent && (
                                    <span style={{
                                      background: '#ecfdf5',
                                      color: '#059669',
                                      border: '1px solid #a7f3d0',
                                      padding: '0.15rem 0.5rem',
                                      borderRadius: '999px',
                                      fontSize: '0.7rem',
                                      fontWeight: '600',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.25rem'
                                    }}>
                                      <i className='bx bx-check'></i> Email Dispatched
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Replying To Quote Bubble */}
                              {act.replyTo && (
                                <div style={{
                                  marginLeft: '2.3rem',
                                  marginBottom: '0.35rem',
                                  padding: '0.3rem 0.6rem',
                                  background: '#f8fafc',
                                  borderLeft: '3px solid #6366f1',
                                  borderRadius: '4px',
                                  fontSize: '0.74rem'
                                }}>
                                  <div style={{ fontWeight: '600', color: '#4338ca', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <i className='bx bx-reply' style={{ transform: 'rotate(180deg)' }}></i>
                                    <span>Replying to {act.replyTo.author}</span>
                                  </div>
                                  <div style={{
                                    color: '#475569',
                                    fontStyle: 'italic',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    marginTop: '0.1rem'
                                  }}>
                                    "{act.replyTo.text}"
                                  </div>
                                </div>
                              )}

                              <div style={{ fontSize: '0.85rem', color: '#334155', lineHeight: '1.45', paddingLeft: '2.3rem' }}>
                                {act.summary}
                              </div>

                              {/* Comment Reactions, Reply Action & Bottom-Right Timestamp */}
                              <div style={{ paddingLeft: '2.3rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.15rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                                  <CommentReactions
                                    reactions={act.reactions}
                                    currentUserName={currentUserName}
                                    onToggleReaction={(emoji) => {
                                      toggleInvoiceActivityReaction(invoiceKey, act.id, emoji, currentUserName);
                                      reloadData();
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingTo({
                                        id: act.id,
                                        author: act.author || act.title || 'User',
                                        text: act.summary || ''
                                      });
                                      const inputEl = document.getElementById('modal-comment-input');
                                      if (inputEl) inputEl.focus();
                                    }}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: '#64748b',
                                      fontSize: '0.74rem',
                                      fontWeight: '500',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.25rem',
                                      padding: '0.15rem 0.4rem',
                                      borderRadius: '4px'
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.color = '#4f46e5'}
                                    onMouseLeave={(e) => e.currentTarget.style.color = '#64748b'}
                                    title="Reply to this comment"
                                  >
                                    <i className='bx bx-reply' style={{ fontSize: '0.9rem' }}></i> Reply
                                  </button>
                                </div>

                                {/* Time shown in bottom right corner */}
                                <div style={{ fontSize: '0.67rem', color: '#94a3b8', marginLeft: 'auto' }}>
                                  {formatMessageTime(act.timestamp)}
                                </div>
                              </div>
                            </div>
                          </React.Fragment>
                        );
                      })}
                      <div ref={feedBottomRef} />
                    </div>
                  );
                })()
              )}
            </div>

            {/* Floating Scroll to Bottom Button */}
            {showScrollToBottom && (
              <button
                type="button"
                onClick={() => scrollToBottom('smooth')}
                style={{
                  position: 'absolute',
                  bottom: '72px',
                  right: '24px',
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#475569',
                  cursor: 'pointer',
                  zIndex: 10,
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#f1f5f9';
                  e.currentTarget.style.transform = 'scale(1.05)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#ffffff';
                  e.currentTarget.style.transform = 'scale(1)';
                }}
                title="Scroll to latest messages"
              >
                <i className='bx bx-chevron-down' style={{ fontSize: '1.4rem' }}></i>
              </button>
            )}

            {/* Add Comment Section - Fixed at Bottom */}
            <div style={{
              flexShrink: 0,
              padding: '0.75rem 1.5rem',
              borderTop: '1px solid #e2e8f0',
              background: '#ffffff',
              position: 'relative'
            }}>
              {/* Quoted Reply Preview */}
              {replyingTo && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: '6px',
                  padding: '0.3rem 0.65rem',
                  marginBottom: '0.4rem',
                  fontSize: '0.75rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', overflow: 'hidden' }}>
                    <i className='bx bx-reply' style={{ color: '#2563eb', fontSize: '1rem', transform: 'rotate(180deg)' }}></i>
                    <span style={{ color: '#1e40af', fontWeight: '600' }}>Replying to {replyingTo.author}:</span>
                    <span style={{ color: '#3b82f6', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      "{replyingTo.text.slice(0, 60)}{replyingTo.text.length > 60 ? '...' : ''}"
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#64748b',
                      cursor: 'pointer',
                      fontSize: '0.95rem',
                      display: 'flex',
                      alignItems: 'center',
                      padding: '0 0.2rem'
                    }}
                    title="Cancel reply"
                  >
                    <i className='bx bx-x'></i>
                  </button>
                </div>
              )}

              {/* Emoji Popover Picker */}
              {showEmojiPicker && (
                <div style={{
                  position: 'absolute',
                  bottom: '100%',
                  right: '44px',
                  marginBottom: '6px',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
                  padding: '0.35rem 0.5rem',
                  display: 'flex',
                  gap: '0.3rem',
                  zIndex: 50
                }}>
                  {['👍', '❤️', '😊', '🎉', '👏', '✅', '🔥', '💬', '🙌', '🚀'].map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setCommentText(prev => prev + emoji);
                        setShowEmojiPicker(false);
                        const inputEl = document.getElementById('modal-comment-input');
                        if (inputEl) inputEl.focus();
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '1.15rem',
                        padding: '0.2rem',
                        borderRadius: '4px',
                        lineHeight: 1
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                      onMouseLeave={e => e.currentTarget.style.background = 'none'}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {/* Single-line sleek input bar */}
              <form
                onSubmit={handleAddComment}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '24px',
                  padding: '0.2rem 0.35rem 0.2rem 0.85rem',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                <textarea
                  id="modal-comment-input"
                  rows={1}
                  value={commentText}
                  onChange={(e) => {
                    setCommentText(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleAddComment(e);
                      e.target.style.height = '24px';
                    }
                  }}
                  placeholder={replyingTo ? `Reply to ${replyingTo.author}...` : "Write a comment..."}
                  style={{
                    flex: 1,
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.84rem',
                    color: '#1e293b',
                    background: 'transparent',
                    padding: '0.2rem 0',
                    fontFamily: 'inherit',
                    lineHeight: '1.4',
                    height: '24px',
                    minHeight: '24px',
                    maxHeight: '120px',
                    resize: 'none',
                    overflowY: 'auto'
                  }}
                />

                {/* Emoji button */}
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker(prev => !prev)}
                  style={{
                    background: showEmojiPicker ? '#e0e7ff' : 'none',
                    border: 'none',
                    color: showEmojiPicker ? '#4f46e5' : '#64748b',
                    cursor: 'pointer',
                    fontSize: '1.2rem',
                    padding: '0.3rem',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  title="Insert emoji"
                >
                  <i className='bx bx-smile'></i>
                </button>

                {/* Send Icon button */}
                <button
                  type="submit"
                  disabled={!commentText.trim()}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    border: 'none',
                    background: commentText.trim() ? '#4f46e5' : '#e2e8f0',
                    color: commentText.trim() ? '#ffffff' : '#94a3b8',
                    cursor: commentText.trim() ? 'pointer' : 'not-allowed',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.05rem',
                    flexShrink: 0
                  }}
                  title="Send comment"
                >
                  <i className='bx bx-send' style={{ transform: 'translateX(1px)' }}></i>
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem', background: '#f8fafc' }}>

            {/* TAB 2: PARTICIPANTS TAB */}
            {activeTab === 'participants' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                  fontSize: '0.8rem',
                  color: '#166534',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.5rem'
                }}>
                  <i className='bx bx-bell-plus' style={{ fontSize: '1.1rem', marginTop: '0.1rem' }}></i>
                  <div>
                    <strong>Automatic Email Subscriptions:</strong> All active participants listed below receive automated email notifications when invoices are uploaded, modified, payments recorded, or schedules added.
                  </div>
                </div>

                {/* Participant List (Collapsed by default) */}
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                  <div
                    onClick={() => setIsRecipientsExpanded(prev => !prev)}
                    style={{
                      padding: '0.75rem 1rem',
                      background: '#f8fafc',
                      borderBottom: isRecipientsExpanded ? '1px solid #e2e8f0' : 'none',
                      fontWeight: '600',
                      fontSize: '0.85rem',
                      color: '#1e293b',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <span>Current Subscribed Recipients ({participants.length})</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsAddParticipantOpen(true);
                        }}
                        style={{
                          background: '#4f46e5',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '0.32rem 0.7rem',
                          fontSize: '0.76rem',
                          fontWeight: '600',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem'
                        }}
                      >
                        <i className='bx bx-user-plus' style={{ fontSize: '0.9rem' }}></i> Add Participant
                      </button>
                      <i
                        className={`bx ${isRecipientsExpanded ? 'bx-chevron-up' : 'bx-chevron-down'}`}
                        style={{ fontSize: '1.2rem', color: '#64748b' }}
                      ></i>
                    </div>
                  </div>
                  {isRecipientsExpanded && (
                    <div style={{ divideY: '1px solid #e2e8f0' }}>
                      {participants.map((p) => (
                        <div
                          key={p.email}
                          style={{
                            padding: '0.85rem 1rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            borderBottom: '1px solid #f1f5f9'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <span style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              background: p.isDefault ? '#e0e7ff' : '#f1f5f9',
                              color: p.isDefault ? '#4338ca' : '#475569',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: '700',
                              fontSize: '0.82rem'
                            }}>
                              {p.name.charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <div style={{ fontWeight: '600', fontSize: '0.88rem', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                {p.name}
                                {p.isDefault && (
                                  <span style={{ background: '#e0e7ff', color: '#4338ca', fontSize: '0.68rem', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: '600' }}>
                                    Default System
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.35rem' }}>
                                <span>{p.email} • <span style={{ color: '#475569', fontWeight: '500' }}>{p.role}</span></span>
                                {Array.isArray(p.notificationTypes) && p.notificationTypes.map(nt => (
                                  <span key={nt} style={{ background: '#eff6ff', color: '#1d4ed8', fontSize: '0.67rem', padding: '0.08rem 0.4rem', borderRadius: '4px', fontWeight: '600', border: '1px solid #bfdbfe' }}>
                                    {nt}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div>
                            {p.isDefault ? (
                              <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                                <i className='bx bx-lock-alt'></i> Required
                              </span>
                            ) : (
                              <button
                                onClick={() => handleRemoveParticipant(p.email)}
                                style={{
                                  background: '#fee2e2',
                                  border: '1px solid #fecaca',
                                  color: '#dc2626',
                                  borderRadius: '4px',
                                  padding: '0.25rem 0.6rem',
                                  fontSize: '0.74rem',
                                  cursor: 'pointer',
                                  fontWeight: '600',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem'
                                }}
                              >
                                <i className='bx bx-trash'></i> Remove
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Add Participant Modal */}
                {isAddParticipantOpen && (
                  <div
                    style={{
                      position: 'fixed',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      backgroundColor: 'rgba(15, 23, 42, 0.55)',
                      zIndex: 1300,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '1rem'
                    }}
                    onClick={() => setIsAddParticipantOpen(false)}
                  >
                    <div
                      style={{
                        background: '#ffffff',
                        borderRadius: '10px',
                        width: '100%',
                        maxWidth: '440px',
                        boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                        overflow: 'hidden',
                        border: '1px solid #e2e8f0'
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div
                        style={{
                          padding: '0.9rem 1.25rem',
                          background: '#f8fafc',
                          borderBottom: '1px solid #e2e8f0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <div style={{ fontWeight: '700', fontSize: '0.95rem', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <i className='bx bx-user-plus' style={{ color: '#4f46e5', fontSize: '1.15rem' }}></i>
                          Add Notification Participant
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsAddParticipantOpen(false)}
                          style={{
                            background: 'none',
                            border: 'none',
                            fontSize: '1.25rem',
                            color: '#64748b',
                            cursor: 'pointer',
                            lineHeight: 1
                          }}
                        >
                          ×
                        </button>
                      </div>

                      <form onSubmit={handleAddParticipant} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                        {/* Step 1: Role */}
                        <div>
                          <label style={{ display: 'block', fontSize: '0.78rem', color: '#475569', fontWeight: '600', marginBottom: '0.3rem' }}>
                            Role <span style={{ color: '#ef4444' }}>*</span>
                          </label>
                          <select
                            value={newPartRole}
                            onChange={(e) => {
                              const nextRole = e.target.value;
                              setNewPartRole(nextRole);
                              setSelectedCorpUserKey('');
                              setNewPartName('');
                              setNewPartEmail('');
                            }}
                            style={{
                              width: '100%',
                              padding: '0.55rem 0.75rem',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              fontSize: '0.85rem',
                              background: '#fff',
                              boxSizing: 'border-box'
                            }}
                          >
                            <option value="CS">CS</option>
                            <option value="HR">HR</option>
                            <option value="Accounts">Accounts</option>
                            <option value="BD">BD</option>
                          </select>
                        </div>

                        {/* Step 2: Users Added in Corporate for Selected Role */}
                        <div>
                          <label style={{ display: 'block', fontSize: '0.78rem', color: '#475569', fontWeight: '600', marginBottom: '0.3rem' }}>
                            Select User ({newPartRole}) <span style={{ color: '#ef4444' }}>*</span>
                          </label>
                          <select
                            value={selectedCorpUserKey}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSelectedCorpUserKey(val);
                              if (val === '__custom__' || val === '') {
                                setNewPartName('');
                                setNewPartEmail('');
                              } else {
                                const found = corporateUsersForSelectedRole.find(u => u.email === val);
                                if (found) {
                                  setNewPartName(found.name);
                                  setNewPartEmail(found.email);
                                }
                              }
                            }}
                            required
                            style={{
                              width: '100%',
                              padding: '0.55rem 0.75rem',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              fontSize: '0.85rem',
                              background: '#fff',
                              boxSizing: 'border-box'
                            }}
                          >
                            <option value="" disabled>
                              {corporateUsersForSelectedRole.length > 0
                                ? `Select ${newPartRole} user from corporate...`
                                : `No ${newPartRole} users found in corporate`}
                            </option>
                            {corporateUsersForSelectedRole.map(u => (
                              <option key={u.email} value={u.email}>
                                {u.name} ({u.email})
                              </option>
                            ))}
                            <option value="__custom__">+ Enter custom user manually</option>
                          </select>
                        </div>

                        {/* Custom User Inputs when selected */}
                        {selectedCorpUserKey === '__custom__' && (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                            <div>
                              <label style={{ display: 'block', fontSize: '0.74rem', color: '#475569', fontWeight: '600', marginBottom: '0.25rem' }}>
                                Full Name
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. John Doe"
                                value={newPartName}
                                onChange={(e) => setNewPartName(e.target.value)}
                                style={{
                                  width: '100%',
                                  padding: '0.45rem 0.65rem',
                                  borderRadius: '6px',
                                  border: '1px solid #cbd5e1',
                                  fontSize: '0.82rem',
                                  boxSizing: 'border-box'
                                }}
                              />
                            </div>
                            <div>
                              <label style={{ display: 'block', fontSize: '0.74rem', color: '#475569', fontWeight: '600', marginBottom: '0.25rem' }}>
                                Email Address *
                              </label>
                              <input
                                type="email"
                                required
                                placeholder="john@mantracare.com"
                                value={newPartEmail}
                                onChange={(e) => setNewPartEmail(e.target.value)}
                                style={{
                                  width: '100%',
                                  padding: '0.45rem 0.65rem',
                                  borderRadius: '6px',
                                  border: '1px solid #cbd5e1',
                                  fontSize: '0.82rem',
                                  boxSizing: 'border-box'
                                }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Step 3: Notification Type */}
                        <div>
                          <label style={{ display: 'block', fontSize: '0.78rem', color: '#475569', fontWeight: '600', marginBottom: '0.4rem' }}>
                            Notification Type <span style={{ color: '#ef4444' }}>*</span>
                          </label>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            {['All Invoice Notification', 'All Payment Notification'].map(notifType => {
                              const checked = newPartNotifTypes.includes(notifType);
                              return (
                                <label
                                  key={notifType}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.55rem',
                                    padding: '0.5rem 0.75rem',
                                    borderRadius: '6px',
                                    border: checked ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                                    background: checked ? '#eef2ff' : '#ffffff',
                                    color: checked ? '#3730a3' : '#334155',
                                    fontSize: '0.84rem',
                                    fontWeight: checked ? '600' : '500',
                                    cursor: 'pointer',
                                    userSelect: 'none'
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      setNewPartNotifTypes(prev =>
                                        prev.includes(notifType)
                                          ? prev.filter(t => t !== notifType)
                                          : [...prev, notifType]
                                      );
                                    }}
                                    style={{ accentColor: '#4f46e5', width: '15px', height: '15px', cursor: 'pointer' }}
                                  />
                                  <span>{notifType}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.35rem' }}>
                          <button
                            type="button"
                            onClick={() => setIsAddParticipantOpen(false)}
                            style={{
                              background: '#f1f5f9',
                              color: '#475569',
                              border: '1px solid #cbd5e1',
                              borderRadius: '6px',
                              padding: '0.5rem 1rem',
                              fontSize: '0.84rem',
                              fontWeight: '600',
                              cursor: 'pointer'
                            }}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            style={{
                              background: '#4f46e5',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '6px',
                              padding: '0.5rem 1.1rem',
                              fontSize: '0.84rem',
                              fontWeight: '600',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem'
                            }}
                          >
                            <i className='bx bx-plus'></i> Add Participant
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            )}

                {/* TAB 3: EMAIL TEMPLATES & LOGS */}
                {activeTab === 'emails' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Interactive Clickable Template showcase cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                      {/* 1. New Invoice Template Card */}
                      <div
                        onClick={() => setPreviewEmail(getEmailTemplatePreview('NEW_INVOICE', payment))}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '1rem',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease-in-out',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between'
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.borderColor = '#2563eb';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(37,99,235,0.1)';
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.borderColor = '#cbd5e1';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                        title="Click to preview New Invoice Email Template"
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ background: '#eff6ff', color: '#2563eb', padding: '0.35rem', borderRadius: '6px', fontSize: '1.1rem', display: 'inline-flex' }}>
                                <i className='bx bx-file-blank'></i>
                              </span>
                              <strong style={{ fontSize: '0.88rem', color: '#1e293b' }}>1. New Invoice Template</strong>
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#2563eb', background: '#eff6ff', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: '600' }}>
                              Click to view
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b', lineHeight: '1.45' }}>
                            Sent on new invoice upload. Includes client name, billing entity, invoice ID, dates, remarks, bill from, and direct portal link. Zero amounts included.
                          </p>
                        </div>
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                          <span style={{ color: '#2563eb', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <i className='bx bx-search-alt'></i> View Email & Portal Button &rarr;
                          </span>
                          <span style={{ color: '#94a3b8' }}>Zero-amount</span>
                        </div>
                      </div>

                      {/* 2. Payment Template Card */}
                      <div
                        onClick={() => setPreviewEmail(getEmailTemplatePreview('PAYMENT', payment))}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '1rem',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease-in-out',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between'
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.borderColor = '#059669';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(5,150,105,0.1)';
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.borderColor = '#cbd5e1';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                        title="Click to preview Payment Email Template"
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ background: '#ecfdf5', color: '#059669', padding: '0.35rem', borderRadius: '6px', fontSize: '1.1rem', display: 'inline-flex' }}>
                                <i className='bx bx-check-circle'></i>
                              </span>
                              <strong style={{ fontSize: '0.88rem', color: '#1e293b' }}>2. Payment Template</strong>
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#059669', background: '#ecfdf5', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: '600' }}>
                              Click to view
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b', lineHeight: '1.45' }}>
                            Sent on payment recorded. Includes client name, invoice reference, payment date, receiving bank, and direct payment tab link. Zero amounts included.
                          </p>
                        </div>
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                          <span style={{ color: '#059669', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <i className='bx bx-search-alt'></i> View Email & Portal Button &rarr;
                          </span>
                          <span style={{ color: '#94a3b8' }}>Zero-amount</span>
                        </div>
                      </div>

                      {/* 3. Schedule Template Card */}
                      <div
                        onClick={() => setPreviewEmail(getEmailTemplatePreview('SCHEDULE', payment))}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '1rem',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease-in-out',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between'
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.borderColor = '#d97706';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(217,119,6,0.1)';
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.borderColor = '#cbd5e1';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                        title="Click to preview Schedule Email Template"
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ background: '#fef3c7', color: '#d97706', padding: '0.35rem', borderRadius: '6px', fontSize: '1.1rem', display: 'inline-flex' }}>
                                <i className='bx bx-calendar-event'></i>
                              </span>
                              <strong style={{ fontSize: '0.88rem', color: '#1e293b' }}>3. Schedule Template</strong>
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#d97706', background: '#fef3c7', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: '600' }}>
                              Click to view
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b', lineHeight: '1.45' }}>
                            Sent on schedule created. Includes client name, order ID, cadence, installment count, and filtered schedule link. Zero amounts included.
                          </p>
                        </div>
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                          <span style={{ color: '#d97706', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <i className='bx bx-search-alt'></i> View Email & Portal Button &rarr;
                          </span>
                          <span style={{ color: '#94a3b8' }}>Zero-amount</span>
                        </div>
                      </div>

                      {/* 4. Invoice Edited Template Card */}
                      <div
                        onClick={() => setPreviewEmail(getEmailTemplatePreview('INVOICE_EDITED', payment))}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '1rem',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease-in-out',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between'
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.borderColor = '#7c3aed';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(124,58,237,0.1)';
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.borderColor = '#cbd5e1';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                        title="Click to preview Invoice Edited Email Template"
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ background: '#f5f3ff', color: '#7c3aed', padding: '0.35rem', borderRadius: '6px', fontSize: '1.1rem', display: 'inline-flex' }}>
                                <i className='bx bx-edit'></i>
                              </span>
                              <strong style={{ fontSize: '0.88rem', color: '#1e293b' }}>4. Invoice Edited Template</strong>
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#7c3aed', background: '#f5f3ff', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: '600' }}>
                              Click to view
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b', lineHeight: '1.45' }}>
                            Sent on invoice modifications. Includes invoice ID, client name, modified fields summary, and direct link. Zero amounts included.
                          </p>
                        </div>
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                          <span style={{ color: '#7c3aed', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <i className='bx bx-search-alt'></i> View Email & Portal Button &rarr;
                          </span>
                          <span style={{ color: '#94a3b8' }}>Zero-amount</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Modal Footer */}
            <div style={{
              padding: '0.85rem 1.5rem',
              borderTop: '1px solid #e2e8f0',
              background: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ fontSize: '0.76rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <i className='bx bx-check-shield' style={{ color: '#16a34a', fontSize: '1rem' }}></i>
                Zero-Amount Email Transmission Active
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <button
                  onClick={() => {
                    markInvoiceActivitiesUnread(invoiceKey);
                    onClose();
                  }}
                  style={{
                    padding: '0.45rem 1rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#64748b',
                    fontSize: '0.82rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                  title="Flag this invoice as unread"
                >
                  <i className='bx bx-envelope'></i> Mark as Unread
                </button>
                <button
                  onClick={onClose}
                  style={{
                    padding: '0.45rem 1.25rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>

      {/* Nested Email HTML Preview Modal */}
        {previewEmail && (
          <div
            onClick={() => setPreviewEmail(null)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.65)',
              backdropFilter: 'blur(4px)',
              zIndex: 10000,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1.5rem'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: '#ffffff',
                borderRadius: '10px',
                maxWidth: '680px',
                width: '100%',
                maxHeight: '85vh',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                overflow: 'hidden'
              }}
            >
              <div style={{
                padding: '1rem 1.25rem',
                borderBottom: '1px solid #e2e8f0',
                background: '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: '700', textTransform: 'uppercase', color: '#047857', background: '#ecfdf5', padding: '0.15rem 0.55rem', borderRadius: '4px' }}>
                    {previewEmail.templateTitle || 'Email Notification Preview'}
                  </span>
                  <div style={{ fontWeight: '600', fontSize: '0.9rem', color: '#0f172a', marginTop: '0.35rem', lineHeight: '1.4' }}>
                    <span style={{ color: '#64748b', fontWeight: '500' }}>Subject:</span> {previewEmail.subject}
                  </div>
                </div>
                <button
                  onClick={() => setPreviewEmail(null)}
                  style={{ background: 'none', border: 'none', fontSize: '1.3rem', color: '#94a3b8', cursor: 'pointer' }}
                >
                  <i className='bx bx-x'></i>
                </button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem', background: '#f1f5f9' }}>
                <div
                  dangerouslySetInnerHTML={{ __html: previewEmail.htmlBody }}
                  style={{ borderRadius: '8px', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                />
              </div>

              <div style={{ padding: '0.75rem 1.25rem', borderTop: '1px solid #e2e8f0', background: '#fff', display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => setPreviewEmail(null)}
                  style={{
                    padding: '0.4rem 1rem',
                    borderRadius: '6px',
                    background: '#2563eb',
                    color: '#fff',
                    border: 'none',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      );
}
