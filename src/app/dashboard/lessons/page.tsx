"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  settingsService,
  lessonService,
  methodologyService,
  standalonePrintService,
  deletePostPrintData,
  savePostPrintPresetsOnly,
} from '@/services/db';

import MultiSortDropdown from '@/components/MultiSortDropdown';
import ColumnHeaderControl, { ActiveColumnFiltersBar } from '@/components/table/ColumnHeaderControl';
import {
  applyColumnFilters,
  extractCascadingColumnOptions,
  setColumnFilterValues,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';
import { usePersistedSortRules, sortListByRules } from '@/utils/multiSort';
import SearchClearButton from '@/components/SearchClearButton';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { useConfirm } from '@/components/ConfirmDialog';
import { AppIcon } from '@/components/AppIcons';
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
import PrintPostsManagerPanel from '@/components/print-doc/PrintPostsManagerPanel';
import {
  canAddPrintPageToPost,
  canDeletePost,
  canEditPostContent,
} from '@/components/print-doc/printDocPermissions';
import { useBackClose } from '@/utils/useBackClose';

type PostCategory = 'lessons' | 'methodologies';
type LessonsPageTab = 'all' | PostCategory | 'printPosts';

export default function LessonsAndMethodologiesPage() {
  const confirmDialog = useConfirm();
  const router = useRouter();

  const [lessonsPosts, setLessonsPosts] = useState<any[]>([]);
  const [methodsPosts, setMethodsPosts] = useState<any[]>([]);
  const [standalonePrints, setStandalonePrints] = useState<any[]>([]);

  const [role, setRole] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [userId, setUserId] = useState('');

  // Search, Filter, Sort states
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filterType, setFilterType] = useState<LessonsPageTab>('all');
  const [filterAuthor, setFilterAuthor] = useState('all');
  const [lessonColFilters, setLessonColFilters] = useState<ColumnFiltersMap>({});
  const [sortRules, setSortRules] = usePersistedSortRules(
    'bsis_sort_rules_lessons_v1',
    ['popular', 'views', 'date', 'title', 'postCode', 'collectionName', 'author'],
    [{ field: 'date', order: 'desc' }],
    () => {
      if (typeof window === 'undefined') return null;
      const by = sessionStorage.getItem('lessons_sortBy');
      const order = sessionStorage.getItem('lessons_sortOrder');
      if (by) return [{ field: by, order: order === 'asc' ? 'asc' : 'desc' }];
      return null;
    }
  );
  const [filterTagsByGroup, setFilterTagsByGroup] = useState<Record<number, string>>({});

  // Tag & Tag Group lists
  const [availableTags, setAvailableTags] = useState<any[]>([]);
  const [tagGroups, setTagGroups] = useState<any[]>([]);

  // Print preview modal state
  const [printModalPost, setPrintModalPost] = useState<any | null>(null);

  useBackClose(Boolean(printModalPost), () => setPrintModalPost(null), 'lessons:print-modal');

  const getService = (collName: PostCategory) =>
    collName === 'lessons' ? lessonService : methodologyService;

  // --- Caching Logic ---
  useEffect(() => {
    const cached_searchQuery = sessionStorage.getItem('lessons_searchQuery');
    if (cached_searchQuery !== null) setSearchQuery(cached_searchQuery);
    const cached_viewMode = sessionStorage.getItem('lessons_viewMode');
    if (cached_viewMode === 'grid' || cached_viewMode === 'list') setViewMode(cached_viewMode);
    const cached_filterType = sessionStorage.getItem('lessons_filterType');
    const currentRole = localStorage.getItem('userRole') || '';
    const canSeePrintTab = currentRole === 'admin' || currentRole === 'teacher';
    if (
      cached_filterType === 'all' ||
      cached_filterType === 'lessons' ||
      cached_filterType === 'methodologies' ||
      (cached_filterType === 'printPosts' && canSeePrintTab)
    ) {
      setFilterType(cached_filterType);
    }
    const cached_filterAuthor = sessionStorage.getItem('lessons_filterAuthor');
    if (cached_filterAuthor !== null) setFilterAuthor(cached_filterAuthor);
  }, []);

  useEffect(() => { sessionStorage.setItem('lessons_searchQuery', searchQuery); }, [searchQuery]);
  useEffect(() => { sessionStorage.setItem('lessons_viewMode', viewMode); }, [viewMode]);
  useEffect(() => { sessionStorage.setItem('lessons_filterType', filterType); }, [filterType]);
  useEffect(() => { sessionStorage.setItem('lessons_filterAuthor', filterAuthor); }, [filterAuthor]);
  // ----------------------

  useEffect(() => {
    const storedRole = localStorage.getItem('userRole') || '';
    setRole(storedRole);
    setAuthorName(localStorage.getItem('userName') || 'Admin');
    setUserId(localStorage.getItem('userId') || '');

    const unsubSettings = settingsService.subscribeOne('global', (data) => {
      if (data) {
        if (data.appTags) setAvailableTags(data.appTags);
        if (data.appTagGroups) setTagGroups(data.appTagGroups);
      }
    });

    const unsubLessons = lessonService.listenAll((data) => {
      setLessonsPosts(data.map((d: any) => ({ ...d, collectionName: 'lessons' as PostCategory })));
    });

    const unsubMethods = methodologyService.listenAll((data) => {
      setMethodsPosts(data.map((d: any) => ({ ...d, collectionName: 'methodologies' as PostCategory })));
    });

    const unsubStandalone =
      storedRole === 'admin' || storedRole === 'teacher'
        ? standalonePrintService.listenAll((data) => {
            setStandalonePrints(
              data.map((d: any) => ({ ...d, collectionName: 'standalonePrints' }))
            );
          })
        : () => {};

    return () => {
      unsubLessons();
      unsubMethods();
      unsubStandalone();
      unsubSettings();
    };
  }, []);

  const openCreateModal = () => {
    if (filterType === 'printPosts') {
      router.push('/dashboard/lessons/editor?collection=standalonePrints&tab=print&returnTo=/dashboard/lessons');
      return;
    }
    const defaultCategory: PostCategory = filterType === 'methodologies' ? 'methodologies' : 'lessons';
    router.push(`/dashboard/lessons/editor?category=${defaultCategory}&returnTo=/dashboard/lessons`);
  };

  const openEditModal = (
    post: any,
    e?: React.MouseEvent,
    initialTab?: 'print' | 'html' | 'word',
    mode?: 'addPrintPage'
  ) => {
    e?.stopPropagation();
    const coll =
      post.collectionName === 'standalonePrints'
        ? 'standalonePrints'
        : post.collectionName === 'methodologies'
        ? 'methodologies'
        : 'lessons';
    const params = new URLSearchParams({
      id: String(post.id),
      collection: coll,
      returnTo: '/dashboard/lessons',
    });
    if (initialTab) params.set('tab', initialTab);
    if (mode) params.set('mode', mode);
    router.push(`/dashboard/lessons/editor?${params.toString()}`);
  };

  const openReadModal = (post: any) => {
    router.push(`/dashboard/view/${post.postCode || post.id}`);
  };

  const handleDelete = async (id: string, collName: PostCategory, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canDeletePost({ role })) return;
    const label = collName === 'lessons' ? 'មេរៀន' : 'វិធីសាស្ត្រ';
    if (await confirmDialog(`តើអ្នកពិតជាចង់លុប${label}នេះមែនទេ?`)) {
      await deletePostPrintData(collName, id);
      await getService(collName).delete(id);
    }
  };

  const toggleLike = (e: React.MouseEvent, post: any) => {
    e.stopPropagation();
    if (!userId) return;
    const currentLikes = post.likes || [];
    const hasLiked = currentLikes.includes(userId);
    const newLikes = hasLiked
      ? currentLikes.filter((id: string) => id !== userId)
      : [...currentLikes, userId];

    getService(post.collectionName).update(post.id, { likes: newLikes });
  };

  const handleShare = (e: React.MouseEvent, postCode: string | undefined, id: string) => {
    e.stopPropagation();
    const code = postCode || id;
    const url = `${window.location.origin}/p/${code}`;
    navigator.clipboard.writeText(url).then(() => {
      alert('Link ត្រូវបានចម្លង: ' + url);
    });
  };

  const getExcerpt = (html: string) => {
    if (typeof window !== 'undefined') {
      const tmp = document.createElement("DIV");
      tmp.innerHTML = html;
      const text = tmp.textContent || tmp.innerText || "";
      return text.substring(0, 100) + (text.length > 100 ? "..." : "");
    }
    return "";
  };

  const allPosts = [...lessonsPosts, ...methodsPosts];
  const canManagePrintPosts = role === 'admin' || role === 'teacher';
  const totalPrintPostsCount =
    allPosts.filter((p) => hasSavedPrintPages(p)).length + standalonePrints.length;

  const filteredPosts = allPosts
    .filter(post => {
      const searchLower = searchQuery.toLowerCase();
      const matchesSearch =
        (post.title || '').toLowerCase().includes(searchLower) ||
        (post.postCode && post.postCode.toString().toLowerCase().includes(searchLower));
      const matchesType = filterType === 'all' || post.collectionName === filterType;
      const matchesFilter =
        filterAuthor === 'all' ||
        (filterAuthor === 'mine' && post.author === authorName) ||
        (filterAuthor === 'others' && post.author !== authorName) ||
        (filterAuthor === 'favorites' && post.likes && post.likes.includes(userId));

      const matchesGroupTags = Object.keys(filterTagsByGroup).every(groupId => {
        const tagId = filterTagsByGroup[Number(groupId)];
        if (!tagId || tagId === 'all') return true;
        return post.tags && post.tags.includes(Number(tagId));
      });

      return matchesSearch && matchesType && matchesFilter && matchesGroupTags;
    });

  const lessonColExtractors: Record<string, (post: any) => unknown> = {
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

  const colFilteredLessons = applyColumnFilters(
    filteredPosts,
    lessonColFilters,
    lessonColExtractors
  );

  const filteredAndSortedPosts = sortListByRules(
    colFilteredLessons,
    sortRules,
    (post, field) => {
      if (field === 'popular') return (post.views || 0) + (post.likes?.length || 0);
      if (field === 'views') return post.views || 0;
      if (field === 'date') return post.timestamp || 0;
      if (field === 'collectionName') return post.collectionName === 'lessons' ? 'មេរៀន' : 'វិធីសាស្ត្រ';
      return post[field] ?? '';
    }
  );

  return (
    <>
      <div className="page-container animate-fade-in">
        <div className="flex-between" style={{ marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ margin: 0 }}>មេរៀន & វិធីសាស្ត្រ</h1>
            <p style={{ color: 'var(--text-secondary)', marginTop: '0.5rem', marginBottom: 0 }}>
              កន្លែងចែករំលែកមេរៀន វិធីសាស្ត្របង្រៀន និងឯកសារផ្សេងៗ
            </p>
          </div>
          {(role === 'admin' || role === 'teacher') && (
            <button className="btn btn-primary" onClick={openCreateModal}>
              + បង្កើតថ្មី
            </button>
          )}
        </div>

        {/* Category Tabs (All / Lessons / Methodologies / Print Posts) */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          {[
            { value: 'all', label: `ទាំងអស់ (${allPosts.length})` },
            { value: 'lessons', label: `មេរៀន (${lessonsPosts.length})` },
            { value: 'methodologies', label: `វិធីសាស្ត្រ (${methodsPosts.length})` },
            ...(canManagePrintPosts
              ? [{ value: 'printPosts', label: `🖨️ Print Posts (${totalPrintPostsCount})` }]
              : []),
          ].map(tab => {
            const isSelected = filterType === tab.value;
            const isPrintTab = tab.value === 'printPosts';
            return (
              <button
                key={tab.value}
                onClick={() => setFilterType(tab.value as LessonsPageTab)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '8px',
                  border: `1px solid ${
                    isSelected
                      ? isPrintTab
                        ? '#4f46e5'
                        : 'var(--primary-color)'
                      : isPrintTab
                      ? 'rgba(79, 70, 229, 0.35)'
                      : 'var(--border-color)'
                  }`,
                  background: isSelected
                    ? isPrintTab
                      ? '#4f46e5'
                      : 'var(--primary-color)'
                    : isPrintTab
                    ? 'rgba(79, 70, 229, 0.08)'
                    : 'var(--card-bg)',
                  color: isSelected
                    ? 'white'
                    : isPrintTab
                    ? '#4f46e5'
                    : 'var(--text-primary)',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filterType === 'printPosts' && canManagePrintPosts ? (
          <PrintPostsManagerPanel
            lessonsPosts={lessonsPosts}
            methodsPosts={methodsPosts}
            standalonePrints={standalonePrints}
            availableTags={availableTags}
            role={role}
            userId={userId}
            authorName={authorName}
            onCreateStandalone={() =>
              router.push('/dashboard/lessons/editor?collection=standalonePrints&tab=print&returnTo=/dashboard/lessons')
            }
            onOpenPrintPreview={(post) => setPrintModalPost(post)}
            onEditPrintPost={(post, opts) =>
              openEditModal(
                post,
                undefined,
                'print',
                opts?.addPrintPageMode ? 'addPrintPage' : undefined
              )
            }
            onOpenLinkedPost={(post) => openReadModal(post)}
          />
        ) : (
        <>

        {/* Search, Filter, Sort Controls */}
        <div className="glass-panel" style={{ padding: '0.5rem 0.75rem', marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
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
            {/* Dynamic Tag Group Filters */}
            {tagGroups.map(group => {
              const groupTags = availableTags.filter(tag => tag.groupId === group.id);
              if (groupTags.length === 0) return null;
              return (
                <CustomSelectDropdown
                  key={group.id}
                  value={filterTagsByGroup[group.id] || 'all'}
                  onChange={(v) => setFilterTagsByGroup({ ...filterTagsByGroup, [group.id]: v })}
                  searchable={groupTags.length > 6}
                  menuMinWidth={190}
                  style={{ width: 'auto', minWidth: '140px', background: 'var(--main-bg)', padding: '0.45rem 0.75rem' }}
                  options={[
                    { value: 'all', label: `${group.name}ទាំងអស់` },
                    ...groupTags.map(tag => ({ value: tag.id, label: tag.name }))
                  ]}
                />
              );
            })}

            <CustomSelectDropdown
              value={filterAuthor}
              onChange={setFilterAuthor}
              searchable={false}
              menuMinWidth={180}
              style={{ width: 'auto', minWidth: '130px', background: 'var(--main-bg)', padding: '0.45rem 0.75rem' }}
              options={[
                { value: 'all', label: 'ទាំងអស់' },
                { value: 'favorites', label: 'ដែលខ្ញុំពេញចិត្ត' },
                { value: 'mine', label: 'របស់ខ្ញុំ' },
                { value: 'others', label: 'របស់អ្នកដទៃ' },
              ]}
            />

            <MultiSortDropdown
              options={[
                { value: 'popular', label: 'ពេញនិយមជាងគេ' },
                { value: 'views', label: 'អ្នកចូលមើល' },
                { value: 'date', label: 'កាលបរិច្ឆេទ' },
                { value: 'title', label: 'ចំណងជើង' },
                { value: 'postCode', label: 'លេខកូដ' }
              ]}
              rules={sortRules}
              defaultRules={[{ field: 'date', order: 'desc' }]}
              onChange={setSortRules}
            />
            <div style={{ display: 'flex', gap: '0.25rem', background: 'var(--bg-secondary)', padding: '0.25rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <button onClick={() => setViewMode('grid')} style={{ padding: '0.4rem', borderRadius: '6px', border: 'none', background: viewMode === 'grid' ? 'var(--primary-color)' : 'transparent', color: viewMode === 'grid' ? 'white' : 'var(--text-secondary)', cursor: 'pointer' }} title="Grid View">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
              </button>
              <button onClick={() => setViewMode('list')} style={{ padding: '0.4rem', borderRadius: '6px', border: 'none', background: viewMode === 'list' ? 'var(--primary-color)' : 'transparent', color: viewMode === 'list' ? 'white' : 'var(--text-secondary)', cursor: 'pointer' }} title="List View">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'list' && (
          <ActiveColumnFiltersBar
            filters={lessonColFilters}
            labels={{
              postCode: 'លេខកូដ',
              title: 'ចំណងជើង',
              tags: 'ស្លាក (Tags)',
              collectionName: 'ប្រភេទ',
              author: 'អ្នកនិពន្ធ',
              date: 'កាលបរិច្ឆេទ',
            }}
            onRemoveKey={(key) =>
              setLessonColFilters((prev) => setColumnFilterValues(prev, key, []))
            }
            onClearAll={() => setLessonColFilters({})}
          />
        )}

        {filteredAndSortedPosts.length === 0 ? (
          <div className="glass-panel" style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            {searchQuery ? "រកមិនឃើញទិន្នន័យដែលត្រូវគ្នានឹងការស្វែងរកទេ!" : "មិនទាន់មានមេរៀន ឬ វិធីសាស្ត្រណាមួយនៅឡើយទេ!"}
          </div>
        ) : viewMode === 'list' ? (
          <div className="glass-panel" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)', background: 'rgba(0,0,0,0.02)' }}>
                  <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem', borderBottom: '1px solid var(--border-color)', whiteSpace: 'nowrap' }}>
                    <ColumnHeaderControl
                      label="លេខកូដ"
                      sortField="postCode"
                      sortRules={sortRules}
                      onSortRulesChange={setSortRules}
                      filterOptions={extractCascadingColumnOptions(filteredPosts, lessonColFilters, 'postCode', lessonColExtractors)}
                      selectedValues={lessonColFilters.postCode || []}
                      onFilterChange={(vals) => setLessonColFilters((prev) => setColumnFilterValues(prev, 'postCode', vals))}
                    />
                  </th>
                  <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem', borderBottom: '1px solid var(--border-color)', whiteSpace: 'nowrap' }}>
                    <ColumnHeaderControl
                      label="ចំណងជើង"
                      sortField="title"
                      sortRules={sortRules}
                      onSortRulesChange={setSortRules}
                      filterOptions={extractCascadingColumnOptions(filteredPosts, lessonColFilters, 'title', lessonColExtractors)}
                      selectedValues={lessonColFilters.title || []}
                      onFilterChange={(vals) => setLessonColFilters((prev) => setColumnFilterValues(prev, 'title', vals))}
                    />
                  </th>
                  <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem', borderBottom: '1px solid var(--border-color)', whiteSpace: 'nowrap' }}>
                    <ColumnHeaderControl
                      label="ស្លាក (Tags)"
                      filterOptions={extractCascadingColumnOptions(filteredPosts, lessonColFilters, 'tags', lessonColExtractors)}
                      selectedValues={lessonColFilters.tags || []}
                      onFilterChange={(vals) => setLessonColFilters((prev) => setColumnFilterValues(prev, 'tags', vals))}
                    />
                  </th>
                  <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem', borderBottom: '1px solid var(--border-color)', whiteSpace: 'nowrap' }}>
                    <ColumnHeaderControl
                      label="ប្រភេទ"
                      sortField="collectionName"
                      sortRules={sortRules}
                      onSortRulesChange={setSortRules}
                      filterOptions={extractCascadingColumnOptions(filteredPosts, lessonColFilters, 'collectionName', lessonColExtractors)}
                      selectedValues={lessonColFilters.collectionName || []}
                      onFilterChange={(vals) => setLessonColFilters((prev) => setColumnFilterValues(prev, 'collectionName', vals))}
                    />
                  </th>
                  <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem', borderBottom: '1px solid var(--border-color)', whiteSpace: 'nowrap' }}>
                    <ColumnHeaderControl
                      label="អ្នកនិពន្ធ"
                      sortField="author"
                      sortRules={sortRules}
                      onSortRulesChange={setSortRules}
                      filterOptions={extractCascadingColumnOptions(filteredPosts, lessonColFilters, 'author', lessonColExtractors)}
                      selectedValues={lessonColFilters.author || []}
                      onFilterChange={(vals) => setLessonColFilters((prev) => setColumnFilterValues(prev, 'author', vals))}
                    />
                  </th>
                  <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem', borderBottom: '1px solid var(--border-color)', whiteSpace: 'nowrap' }}>
                    <ColumnHeaderControl
                      label="កាលបរិច្ឆេទ"
                      sortField="date"
                      sortRules={sortRules}
                      onSortRulesChange={setSortRules}
                      sortType="date"
                      filterOptions={extractCascadingColumnOptions(filteredPosts, lessonColFilters, 'date', lessonColExtractors)}
                      selectedValues={lessonColFilters.date || []}
                      onFilterChange={(vals) => setLessonColFilters((prev) => setColumnFilterValues(prev, 'date', vals))}
                    />
                  </th>
                  <th style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem', borderBottom: '1px solid var(--border-color)', whiteSpace: 'nowrap', cursor: 'default' }}>សកម្មភាព</th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSortedPosts.map(post => {
                  const isLesson = post.collectionName === 'lessons';
                  return (
                    <tr key={`${post.collectionName}-${post.id}`} onClick={() => openReadModal(post)} style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.2s', cursor: 'pointer' }} className="hover-row">
                      <td style={{ padding: '1rem', fontSize: '0.95rem', borderBottom: '1px solid var(--border-color)', verticalAlign: 'middle', whiteSpace: 'nowrap', fontWeight: 600, color: 'var(--accent-primary)' }}>
                        #{post.postCode || 'N/A'}
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.95rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-color)', verticalAlign: 'middle', whiteSpace: 'nowrap', fontWeight: 500, maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          {post.title}
                          {post.views > 0 && <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.2rem' }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg> {post.views}</span>}
                          {post.likes?.length > 0 && <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: '0.2rem' }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg> {post.likes.length}</span>}
                        </div>
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.95rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-color)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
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
                      <td style={{ padding: '1rem', fontSize: '0.95rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-color)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                        <span style={{
                          background: isLesson ? 'rgba(59,130,246,0.1)' : 'rgba(239,68,68,0.1)',
                          color: isLesson ? '#3b82f6' : '#ef4444',
                          padding: '0.15rem 0.4rem',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}>
                          {isLesson ? 'មេរៀន' : 'វិធីសាស្ត្រ'}
                        </span>
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.95rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                          {post.author}
                        </div>
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.95rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                        {post.date}
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.95rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-color)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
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
                                padding: '0.32rem 0.55rem',
                                background: 'rgba(26, 115, 232, 0.12)',
                                color: '#1a73e8',
                                border: '1px solid rgba(26, 115, 232, 0.3)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.26rem',
                                fontSize: '0.78rem',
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
                                padding: '0.32rem 0.55rem',
                                background: 'rgba(220, 38, 38, 0.1)',
                                color: '#dc2626',
                                border: '1px solid rgba(220, 38, 38, 0.28)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.26rem',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                              }}
                              title={`បើកមើលឯកសារ PDF (${post.pdfFiles.length})`}
                            >
                              <AppIcon name="file-text" size={14} />
                              <span>PDF ({post.pdfFiles.length})</span>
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
                                  padding: '0.32rem 0.55rem',
                                  background: 'rgba(13, 148, 136, 0.12)',
                                  color: '#0f766e',
                                  border: '1px solid rgba(13, 148, 136, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.26rem',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                }}
                                title={`បើកមើលឯកសារភ្ជាប់ (${attCount})`}
                              >
                                <AppIcon name="folder" size={14} />
                                <span>Files ({attCount})</span>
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
                                padding: '0.32rem 0.55rem',
                                background: 'rgba(79, 70, 229, 0.12)',
                                color: '#4f46e5',
                                border: '1px solid rgba(79, 70, 229, 0.28)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.28rem',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                              }}
                              title={`ព្រីនឯកសារ (${getPrintDocumentCount(post)} ឯកសារ · ${getPrintPageCount(post)} ទំព័រ)`}
                            >
                              <AppIcon name="printer" size={14} />
                              <span>
                                Print ({getPrintDocumentCount(post)}/{getPrintPageCount(post)})
                              </span>
                            </button>
                          )}
                          {canEditPostContent(post, { role, userId, authorName }) ? (
                            <>
                              <button onClick={(e) => openEditModal(post, e)} className="btn" style={{ padding: '0.35rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', border: 'none' }} title="កែប្រែ">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                              </button>
                              {canDeletePost({ role }) && (
                                <button onClick={(e) => handleDelete(post.id, post.collectionName, e)} className="btn" style={{ padding: '0.35rem', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', border: 'none' }} title="លុប">
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                                </button>
                              )}
                            </>
                          ) : canAddPrintPageToPost({ role }) ? (
                            <button
                              type="button"
                              onClick={(e) => openEditModal(post, e, 'print', 'addPrintPage')}
                              className="btn"
                              style={{
                                padding: '0.28rem 0.5rem',
                                background: 'rgba(16, 185, 129, 0.12)',
                                color: '#059669',
                                border: '1px solid rgba(16, 185, 129, 0.3)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.22rem',
                                fontSize: '0.73rem',
                                fontWeight: 700,
                              }}
                              title="បន្ថែម ឬ កែប្រែ Print Page របស់អ្នកសម្រាប់ផុសនេះ"
                            >
                              <AppIcon name="plus" size={13} />
                              <span>បន្ថែម Print Page</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.5rem' }}>
            {filteredAndSortedPosts.map(post => {
              const isLesson = post.collectionName === 'lessons';
              return (
                <div
                  key={`${post.collectionName}-${post.id}`}
                  className="glass-panel"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    cursor: 'pointer',
                    transition: 'transform 0.2s, box-shadow 0.2s',
                    overflow: 'hidden',
                    minHeight: '200px'
                  }}
                  onClick={() => openReadModal(post)}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-5px)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  {/* Cover Photo - Top Section */}
                  {post.coverPhoto && (
                    <div style={{
                      width: '100%',
                      height: '180px',
                      backgroundImage: `url(${post.coverPhoto})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      borderBottom: '1px solid var(--border-color)'
                    }}></div>
                  )}

                  <div style={{ padding: '1rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <div className="flex-between" style={{ alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                      <h3 style={{ margin: 0, color: 'var(--accent-primary)', fontSize: '1.25rem', lineHeight: '1.4' }}>{post.title}</h3>
                      {userId && (
                        <button
                          onClick={(e) => toggleLike(e, post)}
                          className="btn"
                          style={{ background: 'transparent', border: 'none', padding: '0.25rem', fontSize: '1.25rem', color: post.likes?.includes(userId) ? '#ef4444' : '#ccc', lineHeight: 1 }}
                          title={post.likes?.includes(userId) ? "ដកចេញពីការពេញចិត្ត" : "បន្ថែមទៅការពេញចិត្ត"}
                        >
                          {post.likes?.includes(userId) ? <svg width="22" height="22" viewBox="0 0 24 24" fill="#f43f5e" stroke="#f43f5e" strokeWidth="2" style={{ filter: "drop-shadow(0 2px 4px rgba(244,63,94,0.3))" }}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg> : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>}
                        </button>
                      )}
                    </div>

                    {/* Render Category, PostCode, and Tag Badges on Cards */}
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                      <span style={{
                        background: isLesson ? 'rgba(59,130,246,0.12)' : 'rgba(239,68,68,0.12)',
                        color: isLesson ? '#3b82f6' : '#ef4444',
                        padding: '0.2rem 0.5rem',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        fontWeight: 600
                      }}>
                        {isLesson ? 'មេរៀន' : 'វិធីសាស្ត្រ'}
                      </span>
                      {post.postCode && (
                        <span style={{ background: 'var(--accent-primary)', color: 'white', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                          #{post.postCode}
                        </span>
                      )}
                      {post.tags && post.tags.map((tagId: number) => {
                        const tag = availableTags.find(t => t.id === tagId);
                        if (!tag) return null;
                        return (
                          <span key={tagId} style={{ background: tag.color, color: 'white', padding: '0.2rem 0.5rem', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 500 }}>
                            {tag.name}
                          </span>
                        );
                      })}
                    </div>

                    {!post.coverPhoto && (
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6', flex: 1, marginBottom: '0.75rem' }}>
                        {getExcerpt(post.content)}
                      </p>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px dashed var(--border-color)', paddingTop: '1rem', marginTop: 'auto' }}>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '0.75rem' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                          {post.author}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                          {post.date}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                          {post.views || 0}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--accent-primary)' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                          {post.likes?.length || 0}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {hasSavedGoogleDocs(post) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openReadModal(post);
                            }}
                            className="btn"
                            style={{
                              padding: '0.36rem 0.65rem',
                              background: 'rgba(26, 115, 232, 0.12)',
                              color: '#1a73e8',
                              border: '1px solid rgba(26, 115, 232, 0.3)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                            }}
                            title={`បើកមើលឯកសារ Google Docs (${post.googleDocs.length})`}
                          >
                            <AppIcon name="file-text" size={15} />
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
                              padding: '0.36rem 0.65rem',
                              background: 'rgba(220, 38, 38, 0.1)',
                              color: '#dc2626',
                              border: '1px solid rgba(220, 38, 38, 0.28)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                            }}
                            title={`បើកមើលឯកសារ PDF (${post.pdfFiles.length})`}
                          >
                            <AppIcon name="file-text" size={15} />
                            <span>PDF ({post.pdfFiles.length})</span>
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
                                padding: '0.36rem 0.65rem',
                                background: 'rgba(13, 148, 136, 0.12)',
                                color: '#0f766e',
                                border: '1px solid rgba(13, 148, 136, 0.3)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                fontSize: '0.8rem',
                                fontWeight: 700,
                              }}
                              title={`បើកមើលឯកសារភ្ជាប់ (${attCount})`}
                            >
                              <AppIcon name="folder" size={15} />
                              <span>Files ({attCount})</span>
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
                              padding: '0.36rem 0.65rem',
                              background: 'rgba(79, 70, 229, 0.12)',
                              color: '#4f46e5',
                              border: '1px solid rgba(79, 70, 229, 0.3)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.32rem',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                            }}
                            title={`ព្រីនឯកសារ (${getPrintDocumentCount(post)} ឯកសារ · ${getPrintPageCount(post)} ទំព័រ)`}
                          >
                            <AppIcon name="printer" size={15} />
                            <span>
                              Print ({getPrintDocumentCount(post)}/{getPrintPageCount(post)})
                            </span>
                          </button>
                        )}
                        <button onClick={(e) => handleShare(e, post.postCode, post.id)} className="btn" style={{ padding: '0.4rem', background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', border: 'none' }} title="Share">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                        </button>
                        {canEditPostContent(post, { role, userId, authorName }) ? (
                          <>
                            <button onClick={(e) => openEditModal(post, e)} className="btn" style={{ padding: '0.4rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', border: 'none' }} title="កែប្រែ">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                            </button>
                            {canDeletePost({ role }) && (
                              <button onClick={(e) => handleDelete(post.id, post.collectionName, e)} className="btn" style={{ padding: '0.4rem', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', border: 'none' }} title="លុប">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                              </button>
                            )}
                          </>
                        ) : canAddPrintPageToPost({ role }) ? (
                          <button
                            type="button"
                            onClick={(e) => openEditModal(post, e, 'print', 'addPrintPage')}
                            className="btn"
                            style={{
                              padding: '0.32rem 0.56rem',
                              background: 'rgba(16, 185, 129, 0.12)',
                              color: '#059669',
                              border: '1px solid rgba(16, 185, 129, 0.3)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.26rem',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                            }}
                            title="បន្ថែម ឬ កែប្រែ Print Page របស់អ្នកសម្រាប់ផុសនេះ"
                          >
                            <AppIcon name="plus" size={14} />
                            <span>បន្ថែម Print Page</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </>
        )}
      </div>

      {/* SAVED PRINT PAGES PREVIEW & A4 TILING MODAL */}
      <LessonPrintPagesModal
        isOpen={Boolean(printModalPost)}
        onClose={() => setPrintModalPost(null)}
        postTitle={printModalPost?.title || ''}
        postCode={printModalPost?.postCode}
        postId={printModalPost?.id}
        postCollection={
          printModalPost?.collectionName === 'standalonePrints'
            ? 'standalonePrints'
            : printModalPost?.collectionName === 'methodologies'
            ? 'methodologies'
            : 'lessons'
        }
        pages={printModalPost?.printPages || []}
        presets={printModalPost?.printPresets}
        sourcePost={printModalPost}
        userRole={role}
        userId={userId}
        userName={authorName}
        editPrintPagesLabel={
          printModalPost && canEditPostContent(printModalPost, { role, userId, authorName })
            ? 'កែប្រែ'
            : '+ បន្ថែម Print Page'
        }
        onSavePresets={
          printModalPost
            ? async (nextPresets) => {
                const coll =
                  printModalPost.collectionName === 'standalonePrints'
                    ? 'standalonePrints'
                    : printModalPost.collectionName === 'methodologies'
                    ? 'methodologies'
                    : 'lessons';
                await savePostPrintPresetsOnly(coll, printModalPost.id, nextPresets, printModalPost.printPages);
                setPrintModalPost((prev: any) => (prev ? { ...prev, printPresets: nextPresets } : prev));
              }
            : undefined
        }
        onEditPrintPages={
          printModalPost &&
          (canEditPostContent(printModalPost, { role, userId, authorName }) ||
            canAddPrintPageToPost({ role }))
            ? () => {
                const target = printModalPost;
                const isOwn = canEditPostContent(target, { role, userId, authorName });
                setPrintModalPost(null);
                openEditModal(target, undefined, 'print', isOwn ? undefined : 'addPrintPage');
              }
            : undefined
        }
      />
    </>
  );
}
