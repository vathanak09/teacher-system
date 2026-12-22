"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  settingsService,
  lessonService,
  methodologyService,
  savePostPrintPresetsOnly,
} from '@/services/db';
import MultiSortDropdown from '@/components/MultiSortDropdown';
import { usePersistedSortRules, sortListByRules } from '@/utils/multiSort';
import SearchClearButton from '@/components/SearchClearButton';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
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
import {
  canAddPrintPageToPost,
  canEditPostContent,
} from '@/components/print-doc/printDocPermissions';
import { useBackClose } from '@/utils/useBackClose';
import { adaptHtmlForDarkMode } from '@/utils/darkModeHtmlAdapter';
import { useIsDarkTheme } from '@/utils/useIsDarkTheme';

export default function FavoritesPage() {
  const router = useRouter();
  const isDarkMode = useIsDarkTheme();


  const [lessonsPosts, setLessonsPosts] = useState<any[]>([]);
  const [methodsPosts, setMethodsPosts] = useState<any[]>([]);
  
  // Modals state
  const [isReadModalOpen, setIsReadModalOpen] = useState(false);
  
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('');
  const [authorName, setAuthorName] = useState('');

  // Search, Filter, Sort states
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortRules, setSortRules] = usePersistedSortRules(
    'bsis_sort_rules_favorites_v1',
    ['popular', 'views', 'date', 'title', 'postCode'],
    [{ field: 'date', order: 'desc' }],
    () => {
      if (typeof window === 'undefined') return null;
      const by = sessionStorage.getItem('favorites_sortBy');
      const order = sessionStorage.getItem('favorites_sortOrder');
      if (by) return [{ field: by, order: order === 'asc' ? 'asc' : 'desc' }];
      return null;
    }
  );
  const [filterType, setFilterType] = useState('all');

  // Tag list
  const [availableTags, setAvailableTags] = useState<any[]>([]);

  // Read post state
  const [selectedPost, setSelectedPost] = useState<any>(null);
  const [printModalPost, setPrintModalPost] = useState<any | null>(null);

  useBackClose(isReadModalOpen, () => setIsReadModalOpen(false), 'favorites:read-modal');
  useBackClose(Boolean(printModalPost), () => setPrintModalPost(null), 'favorites:print-modal');

  // --- Caching Logic ---
  useEffect(() => {
    const cached_searchQuery = sessionStorage.getItem('favorites_searchQuery');
    if (cached_searchQuery !== null) setSearchQuery(cached_searchQuery as any);
    const cached_viewMode = sessionStorage.getItem('favorites_viewMode');
    if (cached_viewMode !== null) setViewMode(cached_viewMode as any);
    const cached_filterType = sessionStorage.getItem('favorites_filterType');
    if (cached_filterType !== null) setFilterType(cached_filterType as any);
  }, []);

  useEffect(() => { sessionStorage.setItem('favorites_searchQuery', searchQuery); }, [searchQuery]);
  useEffect(() => { sessionStorage.setItem('favorites_viewMode', viewMode); }, [viewMode]);
  useEffect(() => { sessionStorage.setItem('favorites_filterType', filterType); }, [filterType]);
  // ----------------------

  useEffect(() => {
    const currentUserId = localStorage.getItem('userId') || '';
    setUserId(currentUserId);
    setRole(localStorage.getItem('userRole') || '');
    setAuthorName(localStorage.getItem('authorName') || '');

    if (!currentUserId) return;

    const unsubSettings = settingsService.subscribeOne('global', (data) => {
      if (data && data.appTags) {
        setAvailableTags(data.appTags);
      }
    });

    const unsubLessons = lessonService.subscribeByQuery('likes', 'array-contains', currentUserId, (data) => {
      setLessonsPosts(data.map((d: any) => ({ ...d, collectionName: 'lessons' })));
    });

    const unsubMethods = methodologyService.subscribeByQuery('likes', 'array-contains', currentUserId, (data) => {
      setMethodsPosts(data.map((d: any) => ({ ...d, collectionName: 'methodologies' })));
    });

    return () => {
      unsubSettings();
      unsubLessons();
      unsubMethods();
    };
  }, []);

  const openReadModal = (post: any) => { router.push(`/dashboard/view/${post.postCode || post.id}`); };

  const toggleLike = (e: React.MouseEvent, post: any) => {
    e.stopPropagation();
    if (!userId) return;
    const currentLikes = post.likes || [];
    const hasLiked = currentLikes.includes(userId);
    const newLikes = hasLiked 
      ? currentLikes.filter((id: string) => id !== userId)
      : [...currentLikes, userId];
    
    if (post.collectionName === 'lessons') {
      lessonService.update(post.id, { likes: newLikes });
    } else if (post.collectionName === 'methodologies') {
      methodologyService.update(post.id, { likes: newLikes });
    }
    
    if (selectedPost && selectedPost.id === post.id) {
      setSelectedPost({ ...selectedPost, likes: newLikes });
    }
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

  const filteredPosts = allPosts
    .filter(post => {
      const searchLower = searchQuery.toLowerCase();
      const matchesSearch = post.title.toLowerCase().includes(searchLower) || (post.postCode && post.postCode.toString().includes(searchLower));
      const matchesType = filterType === 'all' || post.collectionName === filterType;
      return matchesSearch && matchesType;
    });

  const filteredAndSortedPosts = sortListByRules(
    filteredPosts,
    sortRules,
    (post, field) => {
      if (field === 'popular') return (post.views || 0) + (post.likes?.length || 0);
      if (field === 'views') return post.views || 0;
      if (field === 'date') return post.timestamp || 0;
      return post[field] ?? '';
    }
  );

  if (!role) return null;

  return (
    <>
    <div className="page-container animate-fade-in">
      <div className="flex-between" style={{ marginBottom: '2rem' }}>
        <div>
          <h1>សំណព្វចិត្ត</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.5rem' }}>ការប្រមូលផ្តុំមេរៀន និងវិធីសាស្ត្រដែលអ្នកចូលចិត្ត</p>
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '0.75rem 1rem', marginBottom: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: '260px', position: 'relative' }}>
          <input 
            type="text" 
            className="input-field" 
            placeholder="ស្វែងរកចំណងជើង..." 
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
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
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

      {filteredAndSortedPosts.length === 0 ? (
        <div className="glass-panel" style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          {searchQuery ? "រកមិនឃើញការស្វែងរកនេះទេ!" : "អ្នកមិនទាន់មានសំណព្វចិត្តនៅឡើយទេ!"}
        </div>
      ) : (
        <div style={{ display: viewMode === 'grid' ? 'grid' : 'flex', flexDirection: viewMode === 'grid' ? 'row' : 'column', gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(320px, 1fr))' : 'none', gap: '1.5rem' }}>
          {filteredAndSortedPosts.map(post => (
            <div key={post.id + post.collectionName} className="glass-panel" style={{ display: 'flex', flexDirection: 'column', cursor: 'pointer', transition: 'transform 0.2s, box-shadow 0.2s', overflow: 'hidden' }} onClick={() => openReadModal(post)} onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-5px)'} onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
              <div style={{ padding: '1rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                
                <div style={{ marginBottom: '0.75rem', fontSize: '0.75rem', fontWeight: 600, color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {post.collectionName === 'lessons' ? 'មេរៀន' : 'វិធីសាស្ត្រ'}
                </div>

                <div className="flex-between" style={{ alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.25rem', lineHeight: '1.4' }}>{post.title}</h3>
                  <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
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
                          padding: '0.32rem 0.55rem',
                          background: 'rgba(220, 38, 38, 0.1)',
                          color: '#dc2626',
                          border: '1px solid rgba(220, 38, 38, 0.28)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.26rem',
                          fontSize: '0.76rem',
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
                            fontSize: '0.76rem',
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
                          border: '1px solid rgba(79, 70, 229, 0.3)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.28rem',
                          fontSize: '0.76rem',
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
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const coll = post.collectionName === 'methodologies' ? 'methodologies' : 'lessons';
                          router.push(`/dashboard/lessons/editor?id=${encodeURIComponent(post.id)}&collection=${coll}&returnTo=/dashboard/favorites`);
                        }}
                        className="btn"
                        style={{ padding: '0.35rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', border: 'none' }}
                        title="កែប្រែ"
                      >
                        <AppIcon name="edit" size={15} />
                      </button>
                    ) : canAddPrintPageToPost({ role }) ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const coll = post.collectionName === 'methodologies' ? 'methodologies' : 'lessons';
                          router.push(`/dashboard/lessons/editor?id=${encodeURIComponent(post.id)}&collection=${coll}&tab=print&mode=addPrintPage&returnTo=/dashboard/favorites`);
                        }}
                        className="btn"
                        style={{
                          padding: '0.3rem 0.52rem',
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: '#059669',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.24rem',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                        }}
                        title="បន្ថែម ឬ កែប្រែ Print Page របស់អ្នកសម្រាប់ផុសនេះ"
                      >
                        <AppIcon name="plus" size={13} />
                        <span>បន្ថែម Print Page</span>
                      </button>
                    ) : null}
                    <button onClick={(e) => handleShare(e, post.postCode, post.id)} className="btn" style={{ padding: '0.4rem', background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', border: 'none' }} title="Share">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                    </button>
                    {userId && (
                      <button 
                        onClick={(e) => toggleLike(e, post)} 
                        className="btn" 
                        style={{ background: 'transparent', border: 'none', padding: '0.25rem', fontSize: '1.25rem', color: post.likes?.includes(userId) ? '#ef4444' : '#ccc', lineHeight: 1 }} 
                        title={post.likes?.includes(userId) ? "ដកចេញពីការពេញចិត្ត" : "បន្ថែមទៅការពេញចិត្ត"}
                      >
                    {post.likes?.includes(userId) ? (
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="#f43f5e" stroke="#f43f5e" strokeWidth="2" style={{ filter: 'drop-shadow(0 2px 4px rgba(244,63,94,0.3))', transition: 'all 0.2s' }}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                    ) : (
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.6, transition: 'all 0.2s' }}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                    )}
                      </button>
                    )}
                  </div>
                </div>
                
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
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

                <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6', flex: 1, marginBottom: '0.75rem' }}>
                  {getExcerpt(post.content)}
                </p>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px dashed var(--border-color)', paddingTop: '1rem', marginTop: 'auto' }}>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                      {post.author}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                      {new Date(post.timestamp).toLocaleDateString('km-KH')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>

    {/* READ MODAL */}
    {isReadModalOpen && selectedPost && (
      <div 
        onClick={() => setIsReadModalOpen(false)}
        style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}
      >
        <div 
          onClick={e => e.stopPropagation()}
          className="glass-panel animate-fade-in post-read-modal" 
          style={{ display: 'flex', flexDirection: 'column', background: 'var(--modal-bg)', overflow: 'hidden' }}
        >
          <div style={{ padding: '1.5rem 2rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--modal-bg)' }}>
             <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '0.75rem' }}>
               <h2 style={{ margin: 0, color: 'var(--accent-primary)', fontSize: '1.4rem' }}>{selectedPost.title}</h2>
               {selectedPost.tags && selectedPost.tags.length > 0 && (
                 <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                   {selectedPost.tags.map((tagId: number) => {
                     const tag = availableTags.find(t => t.id === tagId);
                     if (!tag) return null;
                     return (
                       <span key={tagId} style={{ background: tag.color, color: 'white', padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 500 }}>
                         {tag.name}
                       </span>
                     );
                   })}
                 </div>
               )}
             </div>
             <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
               {userId && (
                 <button 
                   onClick={(e) => toggleLike(e, selectedPost)} 
                   style={{ background: 'var(--bg-secondary)', border: 'none', cursor: 'pointer', padding: '0.5rem', borderRadius: '50%', fontSize: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}
                   title={selectedPost.likes?.includes(userId) ? "ដកចេញពីការពេញចិត្ត" : "បន្ថែមទៅការពេញចិត្ត"}
                 >
                   {selectedPost.likes?.includes(userId) ? (
                     <svg width="24" height="24" viewBox="0 0 24 24" fill="#f43f5e" stroke="#f43f5e" strokeWidth="2" style={{ filter: 'drop-shadow(0 2px 4px rgba(244,63,94,0.3))', transition: 'all 0.2s' }}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                   ) : (
                     <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.6, transition: 'all 0.2s' }}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                   )}
                 </button>
               )}
               <button onClick={() => setIsReadModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.5rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
               </button>
             </div>
          </div>
          <div style={{ flex: 1, background: isDarkMode ? '#0f172a' : 'white', position: 'relative' }}>
            <iframe 
              srcDoc={`
                <!DOCTYPE html>
                <html>
                  <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1">
                    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Kantumruy+Pro:wght@300;400;500;600;700&display=swap" rel="stylesheet">
                    <style>
                      ${isDarkMode ? ':root { color-scheme: dark; }' : ''}
                      body { font-family: 'Kantumruy Pro', 'Inter', sans-serif; margin: 0; padding: 2.5rem; background: ${isDarkMode ? '#0f172a' : '#ffffff'}; color: ${isDarkMode ? '#f1f5f9' : '#0f172a'}; line-height: 1.8; font-size: 1.05rem; }
                      img { max-width: 100%; height: auto; border-radius: 8px; margin: 1.5rem 0; }
                      pre { background: ${isDarkMode ? '#1e293b' : '#0f172a'}; color: #f8fafc; padding: 1.5rem; border-radius: 8px; overflow-x: auto; margin: 1.5rem 0; ${isDarkMode ? 'border: 1px solid rgba(148, 163, 184, 0.22);' : ''} }
                      code { font-family: monospace; }
                      a { color: ${isDarkMode ? '#60a5fa' : '#2563eb'}; }
                      h1, h2, h3, h4 { color: ${isDarkMode ? '#93c5fd' : '#1e3a8a'}; margin-top: 1.5rem; margin-bottom: 1rem; }
                      p { margin-bottom: 1.2rem; }
                      ul, ol { padding-left: 2rem; margin-bottom: 1.5rem; }
                      blockquote { border-left: 4px solid ${isDarkMode ? '#60a5fa' : '#3b82f6'}; padding-left: 1rem; color: ${isDarkMode ? '#cbd5e1' : '#475569'}; font-style: italic; margin: 1.5rem 0; }
                      .ql-align-center { text-align: center; } .ql-align-right { text-align: right; } .ql-align-justify { text-align: justify; }
                    </style>
                  </head>
                  <body>
                    ${isDarkMode ? adaptHtmlForDarkMode(selectedPost.content || '') : (selectedPost.content || '')}
                  </body>
                </html>
              `}
              style={{ width: '100%', height: '100%', border: 'none', background: isDarkMode ? '#0f172a' : 'white' }}
              title="Post Content"
            />
          </div>
        </div>
      </div>
    )}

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
      userRole={role}
      userId={userId}
      userName={authorName}
      editPrintPagesLabel={
        printModalPost && canEditPostContent(printModalPost, { role, userId, authorName })
          ? 'កែប្រែ'
          : '+ បន្ថែម Print Page'
      }
      onEditPrintPages={
        printModalPost &&
        (canEditPostContent(printModalPost, { role, userId, authorName }) ||
          canAddPrintPageToPost({ role }))
          ? () => {
              const target = printModalPost;
              const coll = target.collectionName === 'methodologies' ? 'methodologies' : 'lessons';
              const isOwn = canEditPostContent(target, { role, userId, authorName });
              setPrintModalPost(null);
              router.push(
                `/dashboard/lessons/editor?id=${encodeURIComponent(target.id)}&collection=${coll}&tab=print${
                  isOwn ? '' : '&mode=addPrintPage'
                }&returnTo=/dashboard/favorites`
              );
            }
          : undefined
      }
      onSavePresets={
        printModalPost
          ? async (nextPresets) => {
              const coll = printModalPost.collectionName === 'methodologies' ? 'methodologies' : 'lessons';
              await savePostPrintPresetsOnly(coll, printModalPost.id, nextPresets, printModalPost.printPages);
              setPrintModalPost((prev: any) => (prev ? { ...prev, printPresets: nextPresets } : prev));
            }
          : undefined
      }
    />
    </>
  );
}


