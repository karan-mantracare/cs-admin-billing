import React, { useState, useEffect, useMemo } from 'react';
import { getLogsForReportRow, formatOrderLogTimestamp, logOrderActivity } from '../utils/orderLogsService';

const ACTION_BADGE_MAP = {
  'Order Created': { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe', icon: 'bx-plus-circle' },
  'Order Draft Saved': { bg: '#fef3c7', color: '#b45309', border: '#fde68a', icon: 'bx-edit-alt' },
  'Order Updated': { bg: '#f0f9ff', color: '#0369a1', border: '#bae6fd', icon: 'bx-refresh' },
  'Health Score Changed': { bg: '#faf5ff', color: '#7e22ce', border: '#e9d5ff', icon: 'bx-pulse' },
  'Invoice Schedule Created': { bg: '#eef2ff', color: '#4338ca', border: '#c7d2fe', icon: 'bx-calendar-plus' },
  'Invoice Uploaded': { bg: '#ecfeff', color: '#0e7490', border: '#a5f3fc', icon: 'bx-upload' },
  'Invoice Updated': { bg: '#fff7ed', color: '#c2410c', border: '#fed7aa', icon: 'bx-edit' },
  'Invoice Deleted': { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca', icon: 'bx-trash' },
  'Payment Received': { bg: '#dcfce7', color: '#15803d', border: '#86efac', icon: 'bx-check-circle' },
  'Payment Updated': { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0', icon: 'bx-money' },
  'Feedback Added': { bg: '#fefce8', color: '#a16207', border: '#fde047', icon: 'bx-message-square-detail' },
  'Comment Added': { bg: '#f0f9ff', color: '#0284c7', border: '#bae6fd', icon: 'bx-comment-detail' }
};

function OrderLogsModal({ isOpen, onClose, expRow }) {
  const [filterCategory, setFilterCategory] = useState('All');
  const [searchText, setSearchText] = useState('');
  const [commentText, setCommentText] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setFilterCategory('All');
    setSearchText('');
    setCommentText('');
    const handleUpdate = () => setRefreshTick(t => t + 1);
    window.addEventListener('mc_order_logs_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('mc_order_logs_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [isOpen, expRow?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const logs = useMemo(() => {
    if (!isOpen || !expRow) return [];
    return getLogsForReportRow(expRow);
  }, [isOpen, expRow, refreshTick]);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      if (filterCategory === 'Orders & Health') {
        if (!['Order Created', 'Order Draft Saved', 'Order Updated', 'Health Score Changed'].includes(log.actionType)) {
          return false;
        }
      } else if (filterCategory === 'Schedules & Invoices') {
        if (!['Invoice Schedule Created', 'Invoice Uploaded', 'Invoice Updated', 'Invoice Deleted'].includes(log.actionType)) {
          return false;
        }
      } else if (filterCategory === 'Payments') {
        if (!['Payment Received', 'Payment Updated'].includes(log.actionType)) {
          return false;
        }
      } else if (filterCategory === 'Feedback') {
        if (log.actionType !== 'Feedback Added') {
          return false;
        }
      } else if (filterCategory === 'Comments') {
        if (log.actionType !== 'Comment Added') {
          return false;
        }
      }

      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        const inSummary = (log.summary || '').toLowerCase().includes(q);
        const inAction = (log.actionType || '').toLowerCase().includes(q);
        const inActor = (log.actor?.name || '').toLowerCase().includes(q);
        const inChanges = (log.changes || []).some(
          c => (c.field || '').toLowerCase().includes(q) ||
               (c.from || '').toLowerCase().includes(q) ||
               (c.to || '').toLowerCase().includes(q)
        );
        return inSummary || inAction || inActor || inChanges;
      }
      return true;
    });
  }, [logs, filterCategory, searchText]);

  if (!isOpen || !expRow) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(2px)',
        zIndex: 1200,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '1rem'
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          width: '100%',
          maxWidth: '760px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 48px rgba(15, 23, 42, 0.22)',
          overflow: 'hidden',
          border: '1px solid #e2e8f0'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0f172a, #1e293b)',
            padding: '1.15rem 1.5rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            color: '#ffffff'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '8px',
                background: 'rgba(56, 189, 248, 0.18)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#38bdf8',
                fontSize: '1.25rem'
              }}
            >
              <i className='bx bx-history'></i>
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: '700', color: '#ffffff' }}>
                Activity &amp; Change Logs
              </h2>
              <div style={{ fontSize: '0.78rem', color: '#cbd5e1', marginTop: '0.15rem' }}>
                <strong style={{ color: '#f8fafc' }}>{expRow.division}</strong>
                {' • '}
                <span>{expRow.orderName}</span>
                {expRow.clientName ? ` (${expRow.clientName})` : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: 'none',
              color: '#ffffff',
              borderRadius: '6px',
              width: '32px',
              height: '32px',
              cursor: 'pointer',
              fontSize: '1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title="Close"
          >
            ×
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div
          style={{
            padding: '0.85rem 1.5rem',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem'
          }}
        >
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {['All', 'Orders & Health', 'Schedules & Invoices', 'Payments', 'Feedback', 'Comments'].map(cat => {
              const active = filterCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '9999px',
                    fontSize: '0.78rem',
                    fontWeight: active ? '600' : '500',
                    cursor: 'pointer',
                    border: active ? '1px solid #0284c7' : '1px solid #cbd5e1',
                    background: active ? '#e0f2fe' : '#ffffff',
                    color: active ? '#0369a1' : '#475569',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div style={{ position: 'relative', minWidth: '210px', flex: '0 1 240px' }}>
            <i
              className='bx bx-search'
              style={{
                position: 'absolute',
                left: '0.65rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#94a3b8',
                fontSize: '0.95rem'
              }}
            ></i>
            <input
              type="text"
              placeholder="Search user, field, action..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{
                width: '100%',
                padding: '0.38rem 0.75rem 0.38rem 2rem',
                fontSize: '0.82rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                outline: 'none',
                boxSizing: 'border-box',
                background: '#ffffff'
              }}
            />
          </div>
        </div>

        {/* Logs Timeline Body */}
        <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1, background: '#ffffff' }}>
          {filteredLogs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748b' }}>
              <i className='bx bx-history' style={{ fontSize: '2.5rem', color: '#cbd5e1', display: 'block', marginBottom: '0.5rem' }}></i>
              <div style={{ fontWeight: '600', color: '#334155', marginBottom: '0.25rem' }}>No activity logs found</div>
              <div style={{ fontSize: '0.82rem' }}>
                Changes to this order, schedules, invoices, payments, and health score will appear here.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', position: 'relative' }}>
              {filteredLogs.map((log) => {
                const badge = ACTION_BADGE_MAP[log.actionType] || {
                  bg: '#f1f5f9',
                  color: '#334155',
                  border: '#cbd5e1',
                  icon: 'bx-info-circle'
                };
                return (
                  <div
                    key={log.id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '0.9rem 1.1rem',
                      background: '#fafbfc',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.55rem'
                    }}
                  >
                    {/* Top Row: Action Badge + Timestamp */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.22rem 0.65rem',
                          borderRadius: '9999px',
                          fontSize: '0.75rem',
                          fontWeight: '700',
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`
                        }}
                      >
                        <i className={`bx ${badge.icon}`} style={{ fontSize: '0.9rem' }}></i>
                        {log.actionType}
                      </span>

                      <span style={{ fontSize: '0.78rem', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <i className='bx bx-time-five'></i>
                        {formatOrderLogTimestamp(log.timestamp)}
                      </span>
                    </div>

                    {/* Summary */}
                    <div style={{ fontSize: '0.88rem', color: '#0f172a', fontWeight: '500', lineHeight: '1.45' }}>
                      {log.summary}
                    </div>

                    {/* Field-level Changes (Who changed What: Old -> New) */}
                    {log.changes && log.changes.length > 0 && (
                      <div
                        style={{
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '6px',
                          padding: '0.55rem 0.75rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.35rem'
                        }}
                      >
                        {log.changes.map((chg, cIdx) => (
                          <div
                            key={cIdx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: '0.4rem',
                              fontSize: '0.79rem'
                            }}
                          >
                            <span style={{ fontWeight: '600', color: '#475569', minWidth: '110px' }}>
                              {chg.field}:
                            </span>
                            <span
                              style={{
                                background: '#fef2f2',
                                color: '#b91c1c',
                                padding: '0.1rem 0.45rem',
                                borderRadius: '4px',
                                textDecoration: chg.from && chg.from !== '—' ? 'line-through' : 'none'
                              }}
                            >
                              {chg.from || '—'}
                            </span>
                            <i className='bx bx-right-arrow-alt' style={{ color: '#94a3b8' }}></i>
                            <span
                              style={{
                                background: '#f0fdf4',
                                color: '#15803d',
                                padding: '0.1rem 0.45rem',
                                borderRadius: '4px',
                                fontWeight: '600'
                              }}
                            >
                              {chg.to || '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Actor Footer */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: '#64748b', marginTop: '0.1rem' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <i className='bx bx-user-circle' style={{ fontSize: '0.95rem', color: '#0284c7' }}></i>
                        Changed by <strong style={{ color: '#334155' }}>{log.actor?.name || 'System'}</strong>
                        {log.actor?.role ? <span style={{ color: '#94a3b8' }}>({log.actor.role})</span> : null}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Comment Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const text = commentText.trim();
            if (!text) return;
            logOrderActivity({
              orderId: expRow?.rawOrderId || String(expRow?.id || '').replace(/^order_/, ''),
              expId: expRow?.id,
              clientName: expRow?.clientName || '',
              divisionName: expRow?.division || '',
              orderName: expRow?.orderName || '',
              actionType: 'Comment Added',
              summary: text
            });
            setCommentText('');
          }}
          style={{
            padding: '0.8rem 1.5rem',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            gap: '0.6rem',
            alignItems: 'center'
          }}
        >
          <input
            type="text"
            placeholder="Write a comment or note for this order..."
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            style={{
              flex: 1,
              padding: '0.5rem 0.85rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.84rem',
              outline: 'none',
              background: '#ffffff'
            }}
          />
          <button
            type="submit"
            disabled={!commentText.trim()}
            style={{
              background: commentText.trim() ? '#0284c7' : '#cbd5e1',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '0.5rem 1rem',
              fontSize: '0.84rem',
              fontWeight: '600',
              cursor: commentText.trim() ? 'pointer' : 'not-allowed',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap'
            }}
          >
            <i className='bx bx-send'></i> Add Comment
          </button>
        </form>

        {/* Modal Footer */}
        <div
          style={{
            padding: '0.75rem 1.5rem',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
            Showing {filteredLogs.length} of {logs.length} log entries
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#0f172a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '0.48rem 1.15rem',
              fontSize: '0.84rem',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default OrderLogsModal;
