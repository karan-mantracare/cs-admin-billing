import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getEhrForms, saveEhrForms } from '../utils/ehrFormsData';

const ALL_COLUMNS = [
  { key: 'id', label: 'ID' },
  { key: 'title', label: 'TITLE' },
  { key: 'type', label: 'TYPE' },
  { key: 'services', label: 'APPLICABLE SERVICES' },
  { key: 'entries', label: 'ENTRIES' },
  { key: 'createdBy', label: 'CREATED BY' }
];

function EhrForms({ onOpenSidebar }) {
  const navigate = useNavigate();
  const [forms, setForms] = useState(() => getEhrForms());
  const [activeTab, setActiveTab] = useState('forms'); // 'forms' | 'archived' | 'entries'
  const [formTypeFilter, setFormTypeFilter] = useState('All Forms');
  const [statusFilter, setStatusFilter] = useState('All Statuses');
  const [clientIdFilter, setClientIdFilter] = useState('');
  const [providerIdFilter, setProviderIdFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [sortField, setSortField] = useState('id');
  const [sortDir, setSortDir] = useState('desc');
  const [visibleCols, setVisibleCols] = useState(ALL_COLUMNS.map(c => c.key));
  const [isColsOpen, setIsColsOpen] = useState(false);
  const colsRef = useRef(null);

  // Modal states
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingForm, setEditingForm] = useState(null);
  const [viewingForm, setViewingForm] = useState(null);
  const [formDraft, setFormDraft] = useState({
    title: '',
    type: 'CUSTOM',
    status: 'Active',
    services: 'Therapy',
    clientId: '',
    providerId: '',
    createdBy: 'Admin (Karan Mehra)'
  });

  useEffect(() => {
    const sync = () => setForms(getEhrForms());
    window.addEventListener('ehr-forms-updated', sync);
    return () => window.removeEventListener('ehr-forms-updated', sync);
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (colsRef.current && !colsRef.current.contains(e.target)) {
        setIsColsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const persistForms = (nextForms) => {
    setForms(nextForms);
    saveEhrForms(nextForms);
  };

  const filteredForms = useMemo(() => {
    return forms
      .filter(item => {
        if (activeTab === 'forms' && item.archived) return false;
        if (activeTab === 'archived' && !item.archived) return false;
        if (activeTab === 'entries' && (item.archived || item.entries === 0)) return false;
        if (formTypeFilter !== 'All Forms' && item.type !== formTypeFilter) return false;
        if (statusFilter !== 'All Statuses' && item.status !== statusFilter) return false;
        if (clientIdFilter.trim() && !String(item.clientId || '').toLowerCase().includes(clientIdFilter.trim().toLowerCase())) return false;
        if (providerIdFilter.trim() && !String(item.providerId || '').toLowerCase().includes(providerIdFilter.trim().toLowerCase()) && !item.createdBy.toLowerCase().includes(providerIdFilter.trim().toLowerCase())) return false;
        if (searchQuery.trim() && !item.title.toLowerCase().includes(searchQuery.trim().toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortDir === 'asc' ? valA - valB : valB - valA;
        }
        return sortDir === 'asc'
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA));
      });
  }, [forms, activeTab, formTypeFilter, statusFilter, clientIdFilter, providerIdFilter, searchQuery, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredForms.length / rowsPerPage));
  const paginatedForms = filteredForms.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const toggleCol = (key) => {
    setVisibleCols(prev =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter(k => k !== key) : prev) : [...prev, key]
    );
  };

  const openCreateModal = () => {
    setEditingForm(null);
    setFormDraft({
      title: '',
      type: 'CUSTOM',
      status: 'Active',
      services: 'Therapy',
      clientId: '',
      providerId: '',
      createdBy: 'Admin (Karan Mehra)'
    });
    setIsFormModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingForm(item);
    setFormDraft({
      title: item.title,
      type: item.type,
      status: item.status || 'Active',
      services: item.services,
      clientId: item.clientId || '',
      providerId: item.providerId || '',
      createdBy: item.createdBy
    });
    setIsFormModalOpen(true);
  };

  const handleSaveForm = (e) => {
    e.preventDefault();
    if (!formDraft.title.trim()) return;
    if (editingForm) {
      persistForms(forms.map(f => (f.id === editingForm.id ? { ...f, ...formDraft, title: formDraft.title.trim() } : f)));
    } else {
      const nextId = forms.reduce((max, f) => Math.max(max, Number(f.id) || 0), 216) + 1;
      const newForm = {
        id: nextId,
        ...formDraft,
        title: formDraft.title.trim(),
        entries: 0,
        archived: false
      };
      persistForms([newForm, ...forms]);
    }
    setIsFormModalOpen(false);
  };

  const handleArchiveToggle = (id) => {
    persistForms(forms.map(f => (f.id === id ? { ...f, archived: !f.archived } : f)));
  };

  const handleDelete = (id) => {
    persistForms(forms.filter(f => f.id !== id));
  };

  const filterInputStyle = {
    height: '38px',
    padding: '0 0.75rem',
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    background: '#ffffff',
    fontSize: '0.85rem',
    color: '#1e293b',
    outline: 'none'
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f5f7fb', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* Top Navbar */}
      <header style={{
        height: '56px',
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 1.25rem',
        position: 'sticky',
        top: 0,
        zIndex: 30
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
          <button
            type="button"
            onClick={() => (onOpenSidebar ? onOpenSidebar() : navigate('/home'))}
            style={{ background: 'none', border: 'none', fontSize: '1.35rem', color: '#334155', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '0.25rem' }}
            title="Menu"
          >
            <i className='bx bx-menu'></i>
          </button>
          <h1 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a' }}>Forms</h1>
        </div>
        <div
          onClick={() => navigate('/home')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: '#1e3a8a', fontWeight: '700', fontSize: '1.05rem' }}
        >
          <i className='bx bx-heart-circle' style={{ color: '#0ea5e9', fontSize: '1.5rem' }}></i>
          <span>Mantra<span style={{ color: '#0ea5e9' }}>Care</span></span>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ padding: '1.25rem 2rem 2.5rem' }}>
        {/* Top Action Row */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.85rem' }}>
          <button
            type="button"
            onClick={openCreateModal}
            style={{
              background: '#2563eb',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '0.55rem 1.1rem',
              fontSize: '0.84rem',
              fontWeight: '600',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(37, 99, 235, 0.25)'
            }}
          >
            Create a New Form
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1rem' }}>
          {[
            { id: 'forms', label: 'Forms' },
            { id: 'archived', label: 'Archived' },
            { id: 'entries', label: 'Entries' }
          ].map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => { setActiveTab(tab.id); setPage(1); }}
                style={{
                  padding: '0.42rem 1.1rem',
                  borderRadius: '6px',
                  fontSize: '0.82rem',
                  fontWeight: active ? '600' : '500',
                  cursor: 'pointer',
                  background: '#ffffff',
                  color: active ? '#2563eb' : '#475569',
                  border: active ? '1.5px solid #2563eb' : '1px solid #d1d5db'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Filter Row */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: '500' }}>Form</label>
            <select
              value={formTypeFilter}
              onChange={(e) => { setFormTypeFilter(e.target.value); setPage(1); }}
              style={{ ...filterInputStyle, minWidth: '140px' }}
            >
              <option value="All Forms">All Forms</option>
              <option value="CUSTOM">CUSTOM</option>
              <option value="SESSION NOTE">SESSION NOTE</option>
              <option value="CORPORATE">CORPORATE</option>
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: '500' }}>Status</label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              style={{ ...filterInputStyle, minWidth: '140px' }}
            >
              <option value="All Statuses">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: '500' }}>Client ID</label>
            <input
              type="text"
              placeholder="Client ID"
              value={clientIdFilter}
              onChange={(e) => { setClientIdFilter(e.target.value); setPage(1); }}
              style={{ ...filterInputStyle, width: '95px' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: '500' }}>Provider ID</label>
            <input
              type="text"
              placeholder="Provider"
              value={providerIdFilter}
              onChange={(e) => { setProviderIdFilter(e.target.value); setPage(1); }}
              style={{ ...filterInputStyle, width: '95px' }}
            />
          </div>
        </div>

        {/* Search + Columns + Rows Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
          <div style={{
            flex: 1,
            minWidth: '280px',
            height: '42px',
            background: '#ffffff',
            border: '1px solid #d1d5db',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            padding: '0 0.85rem',
            gap: '0.55rem'
          }}>
            <i className='bx bx-search' style={{ color: '#94a3b8', fontSize: '1.05rem' }}></i>
            <span style={{
              fontSize: '0.72rem',
              fontWeight: '600',
              color: '#0284c7',
              background: '#e0f2fe',
              border: '1px solid #bae6fd',
              borderRadius: '4px',
              padding: '2px 7px',
              whiteSpace: 'nowrap'
            }}>
              {formTypeFilter === 'All Forms' ? 'All forms' : formTypeFilter}
            </span>
            <input
              type="text"
              placeholder="Search by Title..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                fontSize: '0.85rem',
                color: '#1e293b',
                background: 'transparent'
              }}
            />
            <span style={{ fontSize: '0.78rem', color: '#475569', whiteSpace: 'nowrap' }}>
              <strong style={{ color: '#0f172a' }}>{filteredForms.length}</strong> items
            </span>
          </div>

          <div ref={colsRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setIsColsOpen(prev => !prev)}
              style={{
                height: '42px',
                padding: '0 0.9rem',
                background: '#ffffff',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.82rem',
                fontWeight: '600',
                color: '#334155',
                cursor: 'pointer'
              }}
            >
              <i className='bx bx-columns' style={{ fontSize: '1rem' }}></i>
              Columns
            </button>
            {isColsOpen && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                right: 0,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
                padding: '0.5rem 0.75rem',
                zIndex: 40,
                minWidth: '185px'
              }}>
                {ALL_COLUMNS.map(col => (
                  <label key={col.key} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.3rem 0', fontSize: '0.82rem', color: '#1e293b', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={visibleCols.includes(col.key)}
                      onChange={() => toggleCol(col.key)}
                      style={{ accentColor: '#2563eb' }}
                    />
                    {col.label}
                  </label>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Rows:</span>
            <select
              value={rowsPerPage}
              onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}
              style={{ ...filterInputStyle, height: '42px', borderRadius: '8px' }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div style={{
          background: '#ffffff',
          borderRadius: '10px',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.08)',
          border: '1px solid #e2e8f0'
        }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: '#0b2c66', color: '#ffffff', textAlign: 'center' }}>
                  <th style={{ padding: '0.85rem 0.75rem', fontWeight: '700', fontSize: '0.72rem', letterSpacing: '0.04em', width: '130px' }}>ACTION</th>
                  {visibleCols.includes('id') && (
                    <th onClick={() => toggleSort('id')} style={{ padding: '0.85rem 0.75rem', fontWeight: '700', fontSize: '0.72rem', letterSpacing: '0.04em', cursor: 'pointer', width: '110px' }}>
                      ID <span style={{ opacity: 0.75 }}>↕</span>
                    </th>
                  )}
                  {visibleCols.includes('title') && (
                    <th onClick={() => toggleSort('title')} style={{ padding: '0.85rem 0.75rem', fontWeight: '700', fontSize: '0.72rem', letterSpacing: '0.04em', cursor: 'pointer', textAlign: 'left' }}>
                      TITLE <span style={{ opacity: 0.75 }}>↕</span>
                    </th>
                  )}
                  {visibleCols.includes('type') && (
                    <th style={{ padding: '0.85rem 0.75rem', fontWeight: '700', fontSize: '0.72rem', letterSpacing: '0.04em', width: '140px' }}>TYPE</th>
                  )}
                  {visibleCols.includes('services') && (
                    <th style={{ padding: '0.85rem 0.75rem', fontWeight: '700', fontSize: '0.72rem', letterSpacing: '0.04em' }}>APPLICABLE SERVICES</th>
                  )}
                  {visibleCols.includes('entries') && (
                    <th style={{ padding: '0.85rem 0.75rem', fontWeight: '700', fontSize: '0.72rem', letterSpacing: '0.04em', width: '110px' }}>ENTRIES</th>
                  )}
                  {visibleCols.includes('createdBy') && (
                    <th style={{ padding: '0.85rem 0.75rem', fontWeight: '700', fontSize: '0.72rem', letterSpacing: '0.04em' }}>CREATED BY</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {paginatedForms.length === 0 ? (
                  <tr>
                    <td colSpan={visibleCols.length + 1} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                      No forms found matching your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedForms.map((item, idx) => (
                    <tr
                      key={item.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: idx % 2 === 0 ? '#ffffff' : '#fafbfc'
                      }}
                    >
                      <td style={{ padding: '0.68rem 0.75rem', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', fontSize: '1rem' }}>
                          <button
                            type="button"
                            onClick={() => setViewingForm(item)}
                            title="View Form"
                            style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                          >
                            <i className='bx bx-show'></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchiveToggle(item.id)}
                            title={item.archived ? 'Restore Form' : 'Archive Form'}
                            style={{ background: 'none', border: 'none', color: '#f59e0b', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                          >
                            <i className={item.archived ? 'bx bx-archive-out' : 'bx bx-archive'}></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit Form"
                            style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                          >
                            <i className='bx bx-pencil'></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            title="Delete Form"
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                          >
                            <i className='bx bx-trash'></i>
                          </button>
                        </div>
                      </td>
                      {visibleCols.includes('id') && (
                        <td style={{ padding: '0.68rem 0.75rem', textAlign: 'center', color: '#475569', fontWeight: '500' }}>#{item.id}</td>
                      )}
                      {visibleCols.includes('title') && (
                        <td style={{ padding: '0.68rem 0.75rem', color: '#0f172a', fontWeight: '600' }}>{item.title}</td>
                      )}
                      {visibleCols.includes('type') && (
                        <td style={{ padding: '0.68rem 0.75rem', textAlign: 'center' }}>
                          <span style={{
                            display: 'inline-block',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '4px',
                            fontSize: '0.65rem',
                            fontWeight: '700',
                            letterSpacing: '0.03em',
                            background: item.type === 'SESSION NOTE' ? '#dcfce7' : '#e0ecff',
                            color: item.type === 'SESSION NOTE' ? '#15803d' : '#1d4ed8'
                          }}>
                            {item.type}
                          </span>
                        </td>
                      )}
                      {visibleCols.includes('services') && (
                        <td style={{ padding: '0.68rem 0.75rem', textAlign: 'center', color: '#475569' }}>{item.services}</td>
                      )}
                      {visibleCols.includes('entries') && (
                        <td style={{ padding: '0.68rem 0.75rem', textAlign: 'center', color: '#475569' }}>{item.entries}</td>
                      )}
                      {visibleCols.includes('createdBy') && (
                        <td style={{ padding: '0.68rem 0.75rem', textAlign: 'center', color: '#475569' }}>{item.createdBy}</td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', borderTop: '1px solid #e2e8f0', background: '#ffffff', fontSize: '0.8rem', color: '#64748b' }}>
              <span>Page {page} of {totalPages}</span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  style={{ padding: '0.3rem 0.7rem', borderRadius: '6px', border: '1px solid #d1d5db', background: '#ffffff', cursor: page === 1 ? 'not-allowed' : 'pointer', opacity: page === 1 ? 0.5 : 1 }}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page === totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  style={{ padding: '0.3rem 0.7rem', borderRadius: '6px', border: '1px solid #d1d5db', background: '#ffffff', cursor: page === totalPages ? 'not-allowed' : 'pointer', opacity: page === totalPages ? 0.5 : 1 }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Create / Edit Form Modal */}
      {isFormModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '480px', padding: '1.5rem', boxShadow: '0 20px 40px rgba(15, 23, 42, 0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a' }}>
                {editingForm ? `Edit Form #${editingForm.id}` : 'Create a New Form'}
              </h3>
              <button type="button" onClick={() => setIsFormModalOpen(false)} style={{ background: 'none', border: 'none', fontSize: '1.35rem', color: '#64748b', cursor: 'pointer' }}>×</button>
            </div>
            <form onSubmit={handleSaveForm} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#475569', marginBottom: '0.3rem' }}>Form Title *</label>
                <input
                  type="text"
                  required
                  value={formDraft.title}
                  onChange={(e) => setFormDraft({ ...formDraft, title: e.target.value })}
                  placeholder="e.g. Corporate Wellness Intake Form"
                  style={{ ...filterInputStyle, width: '100%', boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#475569', marginBottom: '0.3rem' }}>Type</label>
                  <select value={formDraft.type} onChange={(e) => setFormDraft({ ...formDraft, type: e.target.value })} style={{ ...filterInputStyle, width: '100%' }}>
                    <option value="CUSTOM">CUSTOM</option>
                    <option value="SESSION NOTE">SESSION NOTE</option>
                    <option value="CORPORATE">CORPORATE</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#475569', marginBottom: '0.3rem' }}>Applicable Services</label>
                  <input
                    type="text"
                    value={formDraft.services}
                    onChange={(e) => setFormDraft({ ...formDraft, services: e.target.value })}
                    style={{ ...filterInputStyle, width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#475569', marginBottom: '0.3rem' }}>Client ID</label>
                  <input
                    type="text"
                    value={formDraft.clientId}
                    onChange={(e) => setFormDraft({ ...formDraft, clientId: e.target.value })}
                    style={{ ...filterInputStyle, width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#475569', marginBottom: '0.3rem' }}>Status</label>
                  <select value={formDraft.status} onChange={(e) => setFormDraft({ ...formDraft, status: e.target.value })} style={{ ...filterInputStyle, width: '100%' }}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsFormModalOpen(false)} style={{ padding: '0.5rem 1rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" style={{ padding: '0.5rem 1.1rem', borderRadius: '6px', border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: '600', cursor: 'pointer' }}>
                  {editingForm ? 'Save Changes' : 'Create Form'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Form Modal */}
      {viewingForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '460px', padding: '1.5rem', boxShadow: '0 20px 40px rgba(15, 23, 42, 0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a' }}>Form #{viewingForm.id}</h3>
              <button type="button" onClick={() => setViewingForm(null)} style={{ background: 'none', border: 'none', fontSize: '1.35rem', color: '#64748b', cursor: 'pointer' }}>×</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.88rem', color: '#334155' }}>
              <div><strong>Title:</strong> {viewingForm.title}</div>
              <div><strong>Type:</strong> {viewingForm.type}</div>
              <div><strong>Applicable Services:</strong> {viewingForm.services}</div>
              <div><strong>Entries:</strong> {viewingForm.entries}</div>
              <div><strong>Created By:</strong> {viewingForm.createdBy}</div>
              <div><strong>Status:</strong> {viewingForm.status || 'Active'}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button type="button" onClick={() => setViewingForm(null)} style={{ padding: '0.45rem 1rem', borderRadius: '6px', border: 'none', background: '#0f172a', color: '#ffffff', fontWeight: '600', cursor: 'pointer' }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default EhrForms;
