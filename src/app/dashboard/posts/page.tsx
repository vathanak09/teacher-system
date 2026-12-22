"use client";

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  settingsService,
  lessonService,
  methodologyService,
  deletePostPrintData,
  migratePostPrintDataIfNeeded,
  savePostPrintPresetsOnly,
} from '@/services/db';
import Papa from 'papaparse';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { useConfirm } from '@/components/ConfirmDialog';
import { AppIcon } from '@/components/AppIcons';
import SearchClearButton from '@/components/SearchClearButton';
import ColumnHeaderControl, { ActiveColumnFiltersBar } from '@/components/table/ColumnHeaderControl';
import {
  applyColumnFilters,
  extractCascadingColumnOptions,
  setColumnFilterValues,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';
import {
  getPrintDocumentCount,
  getPrintPageCount,
  hasSavedAttachedFiles,
  hasSavedGoogleDocs,
  hasSavedPdfFiles,
  hasSavedPrintPages,
  normalizePostAttachedFiles,
} from '@/components/print-doc/printDocTypes';
import LessonPrintPagesModal from '@/components/print-doc/LessonPrintPagesModal';
import { useBackClose } from '@/utils/useBackClose';

export default function PostsManagementPage() {
  const confirmDialog = useConfirm();
  const router = useRouter();


  const [lessonsPosts, setLessonsPosts] = useState<any[]>([]);
  const [methodsPosts, setMethodsPosts] = useState<any[]>([]);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [printModalPost, setPrintModalPost] = useState<any | null>(null);

  useBackClose(Boolean(printModalPost), () => setPrintModalPost(null), 'posts:print-modal');
  const [migratingLegacy, setMigratingLegacy] = useState<boolean>(false);
  const [migrationStatus, setMigrationStatus] = useState<string>('');
  
  const [role, setRole] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterTag, setFilterTag] = useState('all');
  
  // Sorting State
  const [sortColumn, setSortColumn] = useState<string>('timestamp');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [postColFilters, setPostColFilters] = useState<ColumnFiltersMap>({});

  const [availableTags, setAvailableTags] = useState<any[]>([]);

  // --- Caching Logic ---
  useEffect(() => {
    const cached_searchQuery = sessionStorage.getItem('posts_searchQuery');
    if (cached_searchQuery !== null) setSearchQuery(cached_searchQuery as any);
    const cached_filterType = sessionStorage.getItem('posts_filterType');
    if (cached_filterType !== null) setFilterType(cached_filterType as any);
    const cached_filterTag = sessionStorage.getItem('posts_filterTag');
    if (cached_filterTag !== null) setFilterTag(cached_filterTag as any);
  }, []);

  useEffect(() => { sessionStorage.setItem('posts_searchQuery', searchQuery); }, [searchQuery]);
  useEffect(() => { sessionStorage.setItem('posts_filterType', filterType); }, [filterType]);
  useEffect(() => { sessionStorage.setItem('posts_filterTag', filterTag); }, [filterTag]);
  // ----------------------

  useEffect(() => {
    const currentRole = localStorage.getItem('userRole') || '';
    setRole(currentRole);

    if (currentRole !== 'admin') return; // Only admin can access

    const unsubSettings = settingsService.subscribeOne('global', (data) => {
      if (data) {
        if (data.appTags) setAvailableTags(data.appTags);
      }
    });

    const unsubLessons = lessonService.listenAll((data) => {
      setLessonsPosts(data.map((d: any) => ({ ...d, collectionName: 'lessons' })));
    });

    const unsubMethods = methodologyService.listenAll((data) => {
      setMethodsPosts(data.map((d: any) => ({ ...d, collectionName: 'methodologies' })));
    });

    return () => {
      unsubSettings();
      unsubLessons();
      unsubMethods();
    };
  }, []);

  const handleDelete = async (id: string, collName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (await confirmDialog("តើអ្នកពិតជាចង់លុបផុសនេះមែនទេ?")) {
      const targetColl = collName === 'lessons' ? 'lessons' : 'methodologies';
      await deletePostPrintData(targetColl, id);
      if (targetColl === 'lessons') await lessonService.delete(id);
      else await methodologyService.delete(id);
    }
  };

  const legacyPrintPosts = useMemo(() => {
    const combined = [...lessonsPosts, ...methodsPosts];
    return combined.filter(
      (p) => Array.isArray(p?.printPages) || Array.isArray(p?.printPresets)
    );
  }, [lessonsPosts, methodsPosts]);

  const handleMigrateLegacyPrintData = async () => {
    if (migratingLegacy || legacyPrintPosts.length === 0) return;
    if (
      !(await confirmDialog(
        `ផ្ទេរទិន្នន័យ Print ចាស់ចំនួន ${legacyPrintPosts.length} ផុស ទៅ Subcollection (printData) ដើម្បីឱ្យទាញយកមេរៀនកាន់តែលឿន?`
      ))
    ) {
      return;
    }
    setMigratingLegacy(true);
    let doneCount = 0;
    let failedCount = 0;
    try {
      for (const post of legacyPrintPosts) {
        doneCount += 1;
        setMigrationStatus(`${doneCount}/${legacyPrintPosts.length}`);
        try {
          const coll = post.collectionName === 'methodologies' ? 'methodologies' : 'lessons';
          await migratePostPrintDataIfNeeded(coll, post);
        } catch (err) {
          console.error('Migration failed for post:', post?.id, err);
          failedCount += 1;
        }
      }
      alert(
        `បានផ្ទេរទិន្នន័យ Print រួចរាល់: ${doneCount - failedCount}/${legacyPrintPosts.length}` +
          (failedCount > 0 ? `\nបរាជ័យ: ${failedCount}` : '')
      );
    } finally {
      setMigratingLegacy(false);
      setMigrationStatus('');
    }
  };

  const openEditModal = (post: any, initialTab?: 'print' | 'html' | 'word' | 'files') => {
    const coll = post.collectionName === 'methodologies' ? 'methodologies' : 'lessons';
    const params = new URLSearchParams({
      id: String(post.id),
      collection: coll,
      returnTo: '/dashboard/posts',
    });
    if (initialTab) params.set('tab', initialTab);
    router.push(`/dashboard/lessons/editor?${params.toString()}`);
  };

  const openReadModal = (post: any) => { router.push(`/dashboard/view/${post.postCode || post.id}`); };

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const renderSortIcon = (column: string) => {
    if (sortColumn !== column) {
      return <svg style={{marginLeft: '4px', opacity: 0.3}} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 15l5 5 5-5M7 9l5-5 5 5"/></svg>;
    }
    if (sortDirection === 'asc') {
      return <svg style={{marginLeft: '4px'}} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 15l-6-6-6 6"/></svg>;
    }
    return <svg style={{marginLeft: '4px'}} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6"/></svg>;
  };







  const allPosts = [...lessonsPosts, ...methodsPosts];

  const postCodeCounts = allPosts.reduce((acc: any, post) => {
    if (post.postCode) {
      acc[post.postCode] = (acc[post.postCode] || 0) + 1;
    }
    return acc;
  }, {});

  const postColExtractors: Record<string, (post: any) => unknown> = {
    postCode: (post) => (post.postCode ? `#${post.postCode}` : ''),
    title: (post) => post.title || '',
    tags: (post) => {
      const names = (post.tags || [])
        .map((tagId: number) => availableTags.find((tg: any) => tg.id === tagId)?.name)
        .filter(Boolean);
      return names.length > 0 ? names : '';
    },
    collectionName: (post) => (post.collectionName === 'lessons' ? 'មេរៀន' : 'វិធីសាស្ត្រ'),
    author: (post) => post.author || '',
    date: (post) => post.date || '',
  };

  const baseFilteredPosts = allPosts.filter(post => {
    const searchLower = searchQuery.toLowerCase();
    const matchesSearch = post.title.toLowerCase().includes(searchLower) || (post.postCode && post.postCode.toString().includes(searchLower));
    const matchesType = filterType === 'all' || post.collectionName === filterType;
    const matchesTag = filterTag === 'all' || (post.tags && post.tags.includes(Number(filterTag)));
    return matchesSearch && matchesType && matchesTag;
  });

  const filteredAndSortedPosts = applyColumnFilters(
    baseFilteredPosts,
    postColFilters,
    postColExtractors
  ).sort((a, b) => {
    let valA = a[sortColumn];
    let valB = b[sortColumn];

    if (valA === undefined) valA = '';
    if (valB === undefined) valB = '';

    if (typeof valA === 'string') valA = valA.toLowerCase();
    if (typeof valB === 'string') valB = valB.toLowerCase();

    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });







  if (role !== 'admin') {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>អ្នកគ្មានសិទ្ធិចូលមើលទំព័រនេះទេ។</div>;
  }

  const thStyle: React.CSSProperties = {
    padding: '0.75rem 1rem', 
    color: 'var(--text-secondary)', 
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    userSelect: 'none'
  };

  const tdStyle: React.CSSProperties = {
    padding: '0.5rem 1rem',
    whiteSpace: 'nowrap',
  };

  const handleBackup = () => {
    // Only export ID, Title, Content
    const data = allPosts.map(post => ({
      'លេខកូដ (ID)': post.postCode || '',
      'ចំណងជើង': post.title || '',
      'ខ្លឹមសារ (HTML)': post.content || ''
    }));
    
    const csvStr = Papa.unparse(data);
    // Add BOM for Excel Khmer support
    const csvData = '\uFEFF' + csvStr;
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", url);
    downloadAnchorNode.setAttribute("download", `posts_backup_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const data = results.data;
        if (!data || data.length === 0) {
          alert('មិនមានទិន្នន័យសម្រាប់បញ្ចូលទេ (No data found)');
          return;
        }

        // Verify format
        const firstRow = data[0] as any;
        if (!('លេខកូដ (ID)' in firstRow) || !('ចំណងជើង' in firstRow) || !('ខ្លឹមសារ (HTML)' in firstRow)) {
          alert('ទម្រង់ឯកសារមិនត្រឹមត្រូវ! សូមប្រាកដថាអ្នកប្រើប្រាស់ឯកសារ CSV ដែលបាន Backup ពីប្រព័ន្ធនេះ។');
          return;
        }
        
        const confirmMsg = `តើអ្នកពិតជាចង់បញ្ចូលទិន្នន័យចំនួន ${data.length} ចូលក្នុងមេរៀនមែនទេ?`;
        if (!(await confirmDialog({ title: 'បញ្ជាក់ការនាំចូលទិន្នន័យ', message: confirmMsg, confirmText: 'បញ្ចូលទិន្នន័យ', variant: 'info' }))) return;

        let successCount = 0;
        let failCount = 0;
        
        for (const row of data as any[]) {
           try {
             if (!row['ចំណងជើង']) continue;
             
             const code = row['លេខកូដ (ID)'] || Math.floor(1000 + Math.random() * 9000).toString();
             
             await lessonService.add({
               title: row['ចំណងជើង'],
               content: row['ខ្លឹមសារ (HTML)'],
               postCode: code,
               editorMode: 'html',
               tags: [],
               author: typeof window !== 'undefined' ? localStorage.getItem('userName') || 'Admin' : 'Admin',
               timestamp: Date.now()
             });
             successCount++;
           } catch (err) {
             console.error(err);
             failCount++;
           }
        }
        
        alert(`បញ្ចូលទិន្នន័យបានសម្រេច: ${successCount}\nបរាជ័យ: ${failCount}`);
      },
      error: (error) => {
        alert("កំហុសក្នុងឯកសារ CSV: " + error.message);
      }
    });
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="page-container animate-fade-in">
      <div className="flex-between" style={{ marginBottom: '1rem' }}>
        <div>
          <h1>គ្រប់គ្រងផុស</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.5rem' }}>ទំព័រសម្រាប់ Admin គ្រប់គ្រងមេរៀន និង វិធីសាស្ត្រទាំងអស់</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {legacyPrintPosts.length > 0 && (
            <button
              type="button"
              disabled={migratingLegacy}
              onClick={handleMigrateLegacyPrintData}
              className="btn"
              style={{
                background: 'rgba(79, 70, 229, 0.12)',
                color: '#6366f1',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                border: '1px solid rgba(79, 70, 229, 0.35)',
                padding: '0.6rem 1rem',
                borderRadius: '8px',
                cursor: migratingLegacy ? 'wait' : 'pointer',
                fontWeight: 700,
              }}
              title="បំបែកទំព័រ Print ចាស់ៗទៅ Subcollection (printData) ដើម្បីបង្កើនល្បឿនបើកទំព័រមេរៀន"
            >
              <AppIcon name="folder" size={16} />
              <span>
                {migratingLegacy
                  ? `កំពុងផ្ទេរ ${migrationStatus}...`
                  : `ផ្ទេរ Print ចាស់ (${legacyPrintPosts.length})`}
              </span>
            </button>
          )}
          <input type="file" accept=".csv" ref={fileInputRef} style={{ display: 'none' }} onChange={handleImport} />
          <button onClick={() => fileInputRef.current?.click()} className="btn" style={{ background: 'var(--main-bg)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem', border: '1px solid var(--border-color)', padding: '0.6rem 1.2rem', borderRadius: '8px', cursor: 'pointer' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
            បញ្ចូល (Import)
          </button>
          <button onClick={handleBackup} className="btn" style={{ background: 'var(--accent-primary)', color: 'white', display: 'flex', alignItems: 'center', gap: '0.5rem', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '8px', cursor: 'pointer' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            ទាញយក Backup
          </button>
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '0.5rem 0.75rem', marginBottom: '0.75rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
          <input 
            type="text" 
            className="input-field" 
            placeholder="ស្វែងរកតាមចំណងជើង ឬ លេខកូដ..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '1rem', paddingRight: '2rem', background: 'var(--main-bg)' }}
          />
          <SearchClearButton
            visible={Boolean(searchQuery)}
            onClear={() => setSearchQuery('')}
            title="សម្អាតការស្វែងរក"
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <CustomSelectDropdown
            value={filterType}
            onChange={setFilterType}
            searchable={false}
            menuMinWidth={190}
            style={{ width: 'auto', minWidth: '150px', background: 'var(--main-bg)', padding: '0.45rem 0.75rem' }}
            options={[
              { value: 'all', label: 'ប្រភេទទាំងអស់' },
              { value: 'lessons', label: 'មេរៀន' },
              { value: 'methodologies', label: 'វិធីសាស្ត្រ' },
            ]}
          />
          <CustomSelectDropdown
            value={filterTag}
            onChange={setFilterTag}
            searchable={availableTags.length > 6}
            menuMinWidth={200}
            style={{ width: 'auto', minWidth: '150px', background: 'var(--main-bg)', padding: '0.45rem 0.75rem' }}
            options={[
              { value: 'all', label: 'ស្លាកទាំងអស់' },
              ...availableTags.map(tag => ({ value: tag.id, label: tag.name }))
            ]}
          />
        </div>
      </div>

      <ActiveColumnFiltersBar
        filters={postColFilters}
        labels={{
          postCode: 'លេខកូដ',
          title: 'ចំណងជើង',
          tags: 'ស្លាក (Tags)',
          collectionName: 'ប្រភេទ',
          author: 'អ្នកនិពន្ធ',
          date: 'កាលបរិច្ឆេទ',
        }}
        onRemoveKey={(key) =>
          setPostColFilters((prev) => setColumnFilterValues(prev, key, []))
        }
        onClearAll={() => setPostColFilters({})}
      />

      <div className="glass-panel" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid var(--border-color)', background: 'rgba(0,0,0,0.02)' }}>
              <th style={{ ...thStyle, cursor: 'default' }}>សកម្មភាព</th>
              <th style={thStyle}>
                <ColumnHeaderControl
                  label="លេខកូដ"
                  sortOrder={sortColumn === 'postCode' ? sortDirection : null}
                  onSortOrderChange={(ord) => {
                    if (!ord) { setSortColumn('timestamp'); setSortDirection('desc'); }
                    else { setSortColumn('postCode'); setSortDirection(ord); }
                  }}
                  filterOptions={extractCascadingColumnOptions(baseFilteredPosts, postColFilters, 'postCode', postColExtractors)}
                  selectedValues={postColFilters.postCode || []}
                  onFilterChange={(vals) => setPostColFilters((prev) => setColumnFilterValues(prev, 'postCode', vals))}
                />
              </th>
              <th style={thStyle}>
                <ColumnHeaderControl
                  label="ចំណងជើង"
                  sortOrder={sortColumn === 'title' ? sortDirection : null}
                  onSortOrderChange={(ord) => {
                    if (!ord) { setSortColumn('timestamp'); setSortDirection('desc'); }
                    else { setSortColumn('title'); setSortDirection(ord); }
                  }}
                  filterOptions={extractCascadingColumnOptions(baseFilteredPosts, postColFilters, 'title', postColExtractors)}
                  selectedValues={postColFilters.title || []}
                  onFilterChange={(vals) => setPostColFilters((prev) => setColumnFilterValues(prev, 'title', vals))}
                />
              </th>
              <th style={thStyle}>
                <ColumnHeaderControl
                  label="ស្លាក (Tags)"
                  filterOptions={extractCascadingColumnOptions(baseFilteredPosts, postColFilters, 'tags', postColExtractors)}
                  selectedValues={postColFilters.tags || []}
                  onFilterChange={(vals) => setPostColFilters((prev) => setColumnFilterValues(prev, 'tags', vals))}
                />
              </th>
              <th style={thStyle}>
                <ColumnHeaderControl
                  label="ប្រភេទ"
                  sortOrder={sortColumn === 'collectionName' ? sortDirection : null}
                  onSortOrderChange={(ord) => {
                    if (!ord) { setSortColumn('timestamp'); setSortDirection('desc'); }
                    else { setSortColumn('collectionName'); setSortDirection(ord); }
                  }}
                  filterOptions={extractCascadingColumnOptions(baseFilteredPosts, postColFilters, 'collectionName', postColExtractors)}
                  selectedValues={postColFilters.collectionName || []}
                  onFilterChange={(vals) => setPostColFilters((prev) => setColumnFilterValues(prev, 'collectionName', vals))}
                />
              </th>
              <th style={thStyle}>
                <ColumnHeaderControl
                  label="អ្នកនិពន្ធ"
                  sortOrder={sortColumn === 'author' ? sortDirection : null}
                  onSortOrderChange={(ord) => {
                    if (!ord) { setSortColumn('timestamp'); setSortDirection('desc'); }
                    else { setSortColumn('author'); setSortDirection(ord); }
                  }}
                  filterOptions={extractCascadingColumnOptions(baseFilteredPosts, postColFilters, 'author', postColExtractors)}
                  selectedValues={postColFilters.author || []}
                  onFilterChange={(vals) => setPostColFilters((prev) => setColumnFilterValues(prev, 'author', vals))}
                />
              </th>
              <th style={thStyle}>
                <ColumnHeaderControl
                  label="កាលបរិច្ឆេទ"
                  sortType="date"
                  sortOrder={sortColumn === 'timestamp' ? sortDirection : null}
                  onSortOrderChange={(ord) => {
                    if (!ord) { setSortColumn('timestamp'); setSortDirection('desc'); }
                    else { setSortColumn('timestamp'); setSortDirection(ord); }
                  }}
                  filterOptions={extractCascadingColumnOptions(baseFilteredPosts, postColFilters, 'date', postColExtractors)}
                  selectedValues={postColFilters.date || []}
                  onFilterChange={(vals) => setPostColFilters((prev) => setColumnFilterValues(prev, 'date', vals))}
                  preferAlignRight
                />
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredAndSortedPosts.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  រកមិនឃើញទិន្នន័យឡើយ!
                </td>
              </tr>
            ) : (
              filteredAndSortedPosts.map(post => (
                <tr key={post.id + post.collectionName} onClick={() => openReadModal(post)} style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.2s', cursor: 'pointer' }} className="hover-row">
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      {hasSavedGoogleDocs(post) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openReadModal(post);
                          }}
                          className="btn"
                          style={{
                            padding: '0.3rem 0.5rem',
                            background: 'rgba(26, 115, 232, 0.12)',
                            color: '#3b82f6',
                            border: '1px solid rgba(26, 115, 232, 0.3)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.24rem',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                          }}
                          title={`បើកមើលឯកសារ Google Docs (${post.googleDocs.length})`}
                        >
                          <AppIcon name="file-text" size={14} />
                          <span>Doc ({post.googleDocs.length})</span>
                        </button>
                      )}
                      {hasSavedPdfFiles(post) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openReadModal(post);
                          }}
                          className="btn"
                          style={{
                            padding: '0.3rem 0.5rem',
                            background: 'rgba(220, 38, 38, 0.1)',
                            color: '#ef4444',
                            border: '1px solid rgba(220, 38, 38, 0.28)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.24rem',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                          }}
                          title={`បើកមើលឯកសារ PDF (${post.pdfFiles.length})`}
                        >
                          <AppIcon name="file-text" size={14} />
                          <span>{post.pdfFiles.length}</span>
                        </button>
                      )}
                      {hasSavedAttachedFiles(post) && (() => {
                        const attCount = normalizePostAttachedFiles(post.attachedFiles).length;
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openReadModal(post);
                            }}
                            className="btn"
                            style={{
                              padding: '0.3rem 0.5rem',
                              background: 'rgba(13, 148, 136, 0.12)',
                              color: '#0f766e',
                              border: '1px solid rgba(13, 148, 136, 0.3)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.24rem',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                            }}
                            title={`បើកមើលឯកសារភ្ជាប់ (${attCount})`}
                          >
                            <AppIcon name="folder" size={14} />
                            <span>{attCount}</span>
                          </button>
                        );
                      })()}
                      {hasSavedPrintPages(post) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPrintModalPost(post);
                          }}
                          className="btn"
                          style={{
                            padding: '0.3rem 0.5rem',
                            background: 'rgba(79, 70, 229, 0.12)',
                            color: '#6366f1',
                            border: '1px solid rgba(79, 70, 229, 0.28)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                          }}
                          title={`ព្រីនឯកសារ (${getPrintDocumentCount(post)} ឯកសារ · ${getPrintPageCount(post)} ទំព័រ)`}
                        >
                          <AppIcon name="printer" size={14} />
                          <span>
                            {getPrintDocumentCount(post)}/{getPrintPageCount(post)}
                          </span>
                        </button>
                      )}
                      <button onClick={(e) => { e.stopPropagation(); openEditModal(post); }} className="btn" style={{ padding: '0.35rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', border: 'none' }} title="កែប្រែ">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                      </button>
                      <button onClick={(e) => handleDelete(post.id, post.collectionName, e)} className="btn" style={{ padding: '0.35rem', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', border: 'none' }} title="លុប">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                      </button>
                    </div>
                  </td>
                  <td style={{ ...tdStyle, fontWeight: 600, color: postCodeCounts[post.postCode] > 1 ? 'var(--danger)' : 'var(--accent-primary)' }}>
                    #{post.postCode || 'N/A'}
                    {postCodeCounts[post.postCode] > 1 && (
                      <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', background: 'var(--danger)', color: 'white', padding: '0.1rem 0.3rem', borderRadius: '4px' }}>ស្ទួន</span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, fontWeight: 500, maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {post.title}
                  </td>
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'nowrap' }}>
                      {post.tags && post.tags.map((tagId: number) => {
                        const t = availableTags.find((tg: any) => tg.id === tagId);
                        if (!t) return null;
                        return (
                          <span key={tagId} style={{ background: `${t.color}15`, color: t.color, border: `1px solid ${t.color}30`, padding: '0.15rem 0.4rem', borderRadius: '4px', fontSize: '0.7rem', whiteSpace: 'nowrap' }}>
                            {t.name}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td style={tdStyle}>
                    <span style={{ 
                      background: post.collectionName === 'lessons' ? 'rgba(59,130,246,0.1)' : 'rgba(239,68,68,0.1)', 
                      color: post.collectionName === 'lessons' ? '#3b82f6' : '#ef4444', 
                      padding: '0.15rem 0.4rem', 
                      borderRadius: '4px', 
                      fontSize: '0.75rem', 
                      fontWeight: 600 
                    }}>
                      {post.collectionName === 'lessons' ? 'មេរៀន' : 'វិធីសាស្ត្រ'}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>
                    {post.author}
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>
                    {new Date(post.timestamp).toLocaleDateString('km-KH')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <LessonPrintPagesModal
        isOpen={Boolean(printModalPost)}
        onClose={() => setPrintModalPost(null)}
        postTitle={printModalPost?.title || ''}
        postCode={printModalPost?.postCode}
        postId={printModalPost?.id}
        postCollection={printModalPost?.collectionName === 'methodologies' ? 'methodologies' : 'lessons'}
        pages={printModalPost?.printPages || []}
        presets={printModalPost?.printPresets}
        sourcePost={printModalPost}
        onSavePresets={
          printModalPost
            ? async (nextPresets) => {
                const coll = printModalPost.collectionName === 'methodologies' ? 'methodologies' : 'lessons';
                await savePostPrintPresetsOnly(coll, printModalPost.id, nextPresets, printModalPost.printPages);
                setPrintModalPost((prev: any) => (prev ? { ...prev, printPresets: nextPresets } : prev));
              }
            : undefined
        }
        onEditPrintPages={
          printModalPost
            ? () => {
                const target = printModalPost;
                setPrintModalPost(null);
                openEditModal(target, 'print');
              }
            : undefined
        }
      />


    </div>
  );
}

