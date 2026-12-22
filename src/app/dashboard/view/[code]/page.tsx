"use client";
import { useEffect, useMemo, useRef, useState, use } from 'react';
import {
  settingsService,
  lessonService,
  methodologyService,
  savePostPrintPresetsOnly,
} from '@/services/db';
import { useRouter } from 'next/navigation';
import 'react-quill-new/dist/quill.snow.css';
import { AppIcon } from '@/components/AppIcons';
import {
  getPrintDocumentCount,
  getPrintPageCount,
  hasSavedAttachedFiles,
  hasSavedGoogleDocs,
  hasSavedPdfFiles,
  hasSavedPrintPages,
  normalizePostAttachedFiles,
  normalizePostGoogleDocs,
  normalizePostPdfFiles,
} from '@/components/print-doc/printDocTypes';
import LessonPrintPagesModal from '@/components/print-doc/LessonPrintPagesModal';
import {
  canAddPrintPageToPost,
  canEditPostContent,
} from '@/components/print-doc/printDocPermissions';
import PostAttachedFilesViewer from '@/components/print-doc/PostAttachedFilesViewer';
import PostGoogleDocViewer from '@/components/print-doc/PostGoogleDocViewer';
import PostPdfWebViewer from '@/components/print-doc/PostPdfWebViewer';
import PostViewAsTextPanel from '@/components/print-doc/PostViewAsTextPanel';
import {
  PostContentOutlineDrawer,
  PostOutlineHeaderButton,
  PostOutlineQuickButton,
  PostOutlineScrolledFab,
  usePostContentOutline,
} from '@/components/print-doc/PostContentOutline';
import { extractFormattedTextForPrint } from '@/utils/postRichTextExtractor';
import { useBackClose } from '@/utils/useBackClose';
import { adaptHtmlForDarkMode, buildPostIframeHtml } from '@/utils/darkModeHtmlAdapter';
import { useIsDarkTheme } from '@/utils/useIsDarkTheme';
import {
  LXGW_WENKAI_CSS_URL,
  TONEOZ_PINYIN_WENKAI_CSS_URL,
  ensureGoogleFontsInHtmlLoaded,
  extractCustomGoogleFontsFromHtml,
  getGoogleFontStylesheetUrl,
} from '@/utils/editorFonts';
import {
  MultiLangTypographyConfig,
  applyLangSpansToHtml,
  buildIframeLangTypographyInjection,
  buildLangTypographyCssVars,
  createDefaultLangTypography,
  hasActiveLangTypography,
  loadLangTypographyFonts,
  loadSavedViewerLangTypography,
  saveViewerLangTypography,
} from '@/utils/langTypography';
import MultiLangTypographyPanel from '@/components/MultiLangTypographyPopover';

function renderContentWithEmbeds(html: string, embeddedCodes?: string[]) {
  if (!html) return '';
  let result = html;
  if (embeddedCodes && embeddedCodes.length > 0) {
    embeddedCodes.forEach((code, i) => {
      result = result.replace(`[EMBED_${i}]`, `<div class="embed-wrapper" style="margin: 1.5rem 0; width: 100%; overflow: hidden;">${code}</div>`);
    });
  }
  return result;
}

function getHtmlContent(
  content: string,
  isDark = false,
  langTypography?: MultiLangTypographyConfig | null
) {
  const extraGoogleLinks = extractCustomGoogleFontsFromHtml(content)
    .map((fam) => `<link rel="stylesheet" href="${getGoogleFontStylesheetUrl(fam)}" />`)
    .join('');
  const langInject = buildIframeLangTypographyInjection(langTypography, 16);
  const fontInject = `<style>@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Kantumruy+Pro:wght@300;400;500;600;700&family=Battambang:wght@100;300;400;700;900&family=Suwannaphum:wght@100;300;400;700;900&family=Hanuman:wght@100;300;400;700;900&display=swap');</style><link rel="stylesheet" href="${LXGW_WENKAI_CSS_URL}" /><link rel="stylesheet" href="${TONEOZ_PINYIN_WENKAI_CSS_URL}" />${extraGoogleLinks}${langInject}`;
  const defaultBodyCss = `<style>body { font-family: 'Kantumruy Pro', 'Battambang', 'Inter', sans-serif; margin: 0; padding: 0.5rem; }</style>`;

  let fullHtml: string;
  if (content.includes('<html')) {
    if (content.toLowerCase().includes('<head>')) {
      fullHtml = content.replace(/<head[^>]*>/i, match => match + fontInject);
    } else {
      fullHtml = content.replace(/<html[^>]*>/i, match => match + '<head>' + fontInject + '</head>');
    }
  } else {
    fullHtml = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">${fontInject}${defaultBodyCss}</head><body>${content}</body></html>`;
  }

  return buildPostIframeHtml(fullHtml, isDark);
}

export default function DashboardPostViewPage(props: { params: Promise<{ code: string }> }) {
  const params = use(props.params);
  const router = useRouter();
  const isDarkMode = useIsDarkTheme();
  const [post, setPost] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const [availableTags, setAvailableTags] = useState<any[]>([]);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  useBackClose(isPrintModalOpen, () => setIsPrintModalOpen(false), 'view:print-modal');
  const [viewAsTextMode, setViewAsTextMode] = useState(false);
  const [viewAsTextHtml, setViewAsTextHtml] = useState('');
  const [langTypography, setLangTypography] = useState<MultiLangTypographyConfig>(() =>
    createDefaultLangTypography('px')
  );
  const [showLangTypoMenu, setShowLangTypoMenu] = useState(false);
  const langTypoMenuRef = useRef<HTMLDivElement | null>(null);
  const htmlIframeRef = useRef<HTMLIFrameElement | null>(null);
  const wordContentRef = useRef<HTMLDivElement | null>(null);
  const contentAreaRef = useRef<HTMLDivElement | null>(null);
  const iframeResizeCleanupRef = useRef<(() => void) | null>(null);

  // Mobile Desktop View state
  const [isMobile, setIsMobile] = useState(false);
  const [desktopMode, setDesktopMode] = useState(false);
  const [baseScale, setBaseScale] = useState(1);
  const [zoomLevel, setZoomLevel] = useState(1);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const handleResize = () => {
        const w = window.innerWidth;
        setIsMobile(w < 768);
        if (w >= 768) setDesktopMode(false);
        setBaseScale(w / 820);
      };
      handleResize();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, []);



  useEffect(() => {
    if (typeof window !== 'undefined') {
      setUserId(localStorage.getItem('userId'));
      setUserRole(localStorage.getItem('userRole') || '');
      setUserName(localStorage.getItem('userName') || '');
      const savedLang = loadSavedViewerLangTypography();
      setLangTypography(savedLang);
      loadLangTypographyFonts(savedLang);
    }
  }, []);

  useEffect(() => {
    if (!showLangTypoMenu) return;
    const onDown = (e: MouseEvent) => {
      if (langTypoMenuRef.current && !langTypoMenuRef.current.contains(e.target as Node)) {
        setShowLangTypoMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showLangTypoMenu]);

  useEffect(() => {
    // 1. Fetch tags from settings
    const fetchSettings = async () => {
      try {
        const data = await settingsService.getById('global');
        if (data && data.appTags) setAvailableTags(data.appTags);
      } catch (err) {
        console.error("Error fetching tags:", err);
      }
    };

    fetchSettings();

    // 2. Fetch the post across collections
    const fetchPost = async () => {
      setLoading(true);
      setError(null);
      
      const collectionsToSearch = ['lessons', 'methodologies'];
      let foundPost = null;

      try {
        const checkColl = async (service: any, collName: string) => {
          let docs = await service.getByQuery('postCode', '==', params.code as string);
          if (docs.length > 0) return { ...docs[0], id: docs[0].id, collectionName: collName };
          let d = await service.getById(params.code as string);
          if (d) return { ...d, id: d.id, collectionName: collName };
          return null;
        };

        foundPost = await checkColl(lessonService, 'lessons');
        if (!foundPost) {
          foundPost = await checkColl(methodologyService, 'methodologies');
        }

        if (foundPost) {
          setPost(foundPost);
          ensureGoogleFontsInHtmlLoaded(foundPost.content || '');
          if (Array.isArray(foundPost.printPages) && foundPost.printPages.length > 0) {
            ensureGoogleFontsInHtmlLoaded(
              foundPost.printPages
                .map((p: any) => `${p?.fontFamily ? `font-family: ${p.fontFamily};` : ''} ${p?.html || ''}`)
                .join(' ')
            );
          }
          // Increment views
          if (foundPost.collectionName === 'lessons') {
            lessonService.update(foundPost.id, { views: ((foundPost as any).views || 0) + 1 }).catch(console.error);
          } else {
            methodologyService.update(foundPost.id, { views: ((foundPost as any).views || 0) + 1 }).catch(console.error);
          }
        } else {
          setError("មិនអាចស្វែងរកទិន្នន័យឃើញទេ។ ផុសប្រហែលជាត្រូវបានលុប ឬលេខកូដមិនត្រឹមត្រូវ។");
        }
      } catch (err) {
        console.error("Error fetching post:", err);
        setError("មានបញ្ហាក្នុងការទាញយកទិន្នន័យ។");
      } finally {
        setLoading(false);
      }
    };

    fetchPost();
  }, [params.code]);

  const handleLike = async () => {
    if (!userId || !post) {
      alert("សូមចូលគណនីជាមុនសិន ដើម្បីអាចបញ្ចេញមតិ ឬ Like បាន!");
      return;
    }
    const currentLikes = post.likes || [];
    const hasLiked = currentLikes.includes(userId);
    const newLikes = hasLiked 
      ? currentLikes.filter((id: string) => id !== userId)
      : [...currentLikes, userId];
    
    // Update local state optimistically
    setPost({ ...post, likes: newLikes });
    
    // Update backend
    try {
      if (post.collectionName === 'lessons') {
        await lessonService.update(post.id, { likes: newLikes });
      } else {
        await methodologyService.update(post.id, { likes: newLikes });
      }
    } catch (err) {
      console.error("Error updating likes", err);
      setPost({ ...post, likes: currentLikes });
    }
  };

  useEffect(() => {
    return () => {
      iframeResizeCleanupRef.current?.();
      iframeResizeCleanupRef.current = null;
    };
  }, []);

  const hasPostBodyContent = useMemo(
    () =>
      Boolean(
        post?.content &&
          (String(post.content).replace(/<[^>]+>/g, '').trim() ||
            /<(img|iframe|video|svg|table)\b/i.test(String(post.content)))
      ),
    [post?.content]
  );

  const postEditorMode: 'word' | 'html' = post?.editorMode === 'html' ? 'html' : 'word';

  const iframeSrcDoc = useMemo(() => {
    if (!post?.content || postEditorMode !== 'html') return '';
    return getHtmlContent(post.content, isDarkMode, langTypography);
  }, [post?.content, postEditorMode, isDarkMode, langTypography]);

  const wordRenderedHtml = useMemo(() => {
    if (!post?.content || postEditorMode === 'html') return '';
    const withEmbeds = renderContentWithEmbeds(post.content, post.embeddedCodes);
    const adapted = isDarkMode ? adaptHtmlForDarkMode(withEmbeds) : withEmbeds;
    return hasActiveLangTypography(langTypography)
      ? applyLangSpansToHtml(adapted, langTypography)
      : adapted;
  }, [post?.content, post?.embeddedCodes, postEditorMode, isDarkMode, langTypography]);

  const wordInnerHtmlObj = useMemo(() => ({ __html: wordRenderedHtml }), [wordRenderedHtml]);

  const outlineContentKey = `${post?.id || ''}:${postEditorMode}:${isDarkMode ? 'dark' : 'light'}:${String(post?.content || '').length}`;

  const outline = usePostContentOutline({
    enabled: Boolean(post && hasPostBodyContent),
    mode: postEditorMode,
    contentKey: outlineContentKey,
    wordContainerRef: wordContentRef,
    iframeRef: htmlIframeRef,
    contentAreaRef,
    desktopMode,
    zoomLevel,
    topOffset: isMobile ? 20 : 82,
    viewAsTextMode,
    onExitViewAsText: () => setViewAsTextMode(false),
  });

  if (loading) {
    return (
      <div className="page-container animate-fade-in" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <p style={{ color: 'var(--text-secondary)' }}>កំពុងទាញយកទិន្នន័យ...</p>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="page-container animate-fade-in" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div style={{ textAlign: 'center' }}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" strokeWidth="2" style={{ margin: '0 auto 1rem' }}>
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <h2 style={{ marginBottom: '1rem', color: 'var(--text-primary)' }}>រកមិនឃើញទេ!</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>{error}</p>
          <button onClick={() => router.back()} className="btn">ត្រលប់ក្រោយ</button>
        </div>
      </div>
    );
  }

  const dateStr = post.timestamp ? new Date(post.timestamp).toLocaleDateString('km-KH') : '';

  return (
    <div className="page-container animate-fade-in" style={{ maxWidth: '1000px', margin: '0 auto' }}>
      
      {/* Header */}
      <div className="glass-panel dashboard-header-panel" style={{ position: 'relative' }}>
        
        <h1 style={{ fontSize: 'clamp(1.25rem, 5vw, 1.75rem)', margin: '0 0 1rem 0', color: 'var(--text-primary)', lineHeight: 1.3, paddingRight: '2.5rem' }}>
          {post.title}
        </h1>

        <button 
          onClick={handleLike} 
          style={{ position: 'absolute', top: '1rem', right: '1rem', background: post.likes?.includes(userId) ? 'rgba(244, 63, 94, 0.1)' : 'var(--main-bg)', border: '1px solid var(--border-color)', cursor: 'pointer', color: post.likes?.includes(userId) ? '#f43f5e' : 'var(--text-secondary)', padding: '0.4rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease' }}
          title={post.likes?.includes(userId) ? "Unlike" : "Like"}
        >
          {post.likes?.includes(userId) ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#f43f5e" stroke="#f43f5e" strokeWidth="2" style={{ filter: "drop-shadow(0 2px 4px rgba(244,63,94,0.3))" }}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
          )}
        </button>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1rem' }}>
          {post.postCode && (
            <div style={{ background: 'var(--accent-primary)', color: 'white', padding: '0.2rem 0.5rem', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.8rem' }}>
              ID: {post.postCode}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            {post.author || 'Admin'}
          </div>
          
          {dateStr && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              {dateStr}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <span style={{ 
              background: post.collectionName === 'lessons' ? 'rgba(59,130,246,0.1)' : 'rgba(239,68,68,0.1)', 
              color: post.collectionName === 'lessons' ? '#3b82f6' : '#ef4444', 
              padding: '0.15rem 0.5rem', 
              borderRadius: '4px', 
              fontSize: '0.75rem', 
              fontWeight: 600 
            }}>
              {post.collectionName === 'lessons' ? 'មេរៀន' : 'វិធីសាស្ត្រ'}
            </span>
          </div>

          {post.tags && post.tags.length > 0 && post.tags.map((tagId: number) => {
            const tagObj = availableTags.find((t: any) => t.id === tagId);
            return (
              <span key={tagId} style={{ background: tagObj ? `${tagObj.color}15` : 'rgba(0,0,0,0.05)', color: tagObj?.color || 'var(--text-secondary)', border: `1px solid ${tagObj ? tagObj.color + '30' : 'var(--border-color)'}`, padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 500 }}>
                {tagObj ? tagObj.name : `Tag ${tagId}`}
              </span>
            );
          })}

          <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {hasPostBodyContent && (
              <PostOutlineHeaderButton
                isOpen={outline.showOutline}
                count={outline.outlineItems.length}
                isDarkMode={isDarkMode}
                onClick={outline.toggleOutline}
              />
            )}
            {hasPostBodyContent && (
              <button
                type="button"
                onClick={() => {
                  if (!viewAsTextMode) {
                    const extracted = extractFormattedTextForPrint(
                      post.content || '',
                      post.editorMode,
                      htmlIframeRef.current?.contentDocument || null
                    );
                    setViewAsTextHtml(extracted);
                    setViewAsTextMode(true);
                  } else {
                    setViewAsTextMode(false);
                  }
                }}
                className="btn"
                style={{
                  padding: '0.35rem 0.72rem',
                  background: viewAsTextMode ? '#059669' : 'rgba(16, 185, 129, 0.14)',
                  color: viewAsTextMode ? '#ffffff' : (isDarkMode ? '#34d399' : '#047857'),
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: viewAsTextMode ? '#059669' : 'rgba(16, 185, 129, 0.35)',
                  borderRadius: '8px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title="មើលជាអក្សរ រក្សា Format (Bold, Heading, ពណ៌, Font) ដើម្បីកែ ឬ Copy ដាក់ចូល Print Page"
              >
                <AppIcon name="file-text" size={14} />
                <span>{viewAsTextMode ? 'ត្រឡប់ទម្រង់ដើម' : 'View as Text'}</span>
              </button>
            )}
            {hasPostBodyContent && (
              <div ref={langTypoMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setShowLangTypoMenu((v) => !v)}
                  className="btn"
                  style={{
                    padding: '0.35rem 0.7rem',
                    background:
                      showLangTypoMenu || hasActiveLangTypography(langTypography)
                        ? '#4f46e5'
                        : 'rgba(79, 70, 229, 0.12)',
                    color:
                      showLangTypoMenu || hasActiveLangTypography(langTypography)
                        ? '#ffffff'
                        : isDarkMode
                          ? '#a5b4fc'
                          : '#4338ca',
                    border: '1px solid rgba(79, 70, 229, 0.35)',
                    borderRadius: '8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                  title="កំណត់ពុម្ពអក្សរ និងទំហំអក្សរដោយឡែកសម្រាប់ភាសាខ្មែរ អង់គ្លេស និងចិន"
                >
                  <span>🌐 ពុម្ពតាមភាសា</span>
                </button>
                {showLangTypoMenu && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      right: 0,
                      zIndex: 10050,
                      width: 'min(380px, calc(100vw - 1.5rem))',
                      background: 'var(--main-bg)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '12px',
                      boxShadow: '0 14px 36px rgba(15, 23, 42, 0.28)',
                      padding: '0.75rem',
                    }}
                  >
                    <MultiLangTypographyPanel
                      unit="px"
                      value={langTypography}
                      onChange={(next) => {
                        setLangTypography(next);
                        saveViewerLangTypography(next);
                        loadLangTypographyFonts(next);
                      }}
                    />
                  </div>
                )}
              </div>
            )}
            {hasSavedPrintPages(post) && (
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(true)}
                className="btn"
                style={{
                  padding: '0.35rem 0.75rem',
                  background: '#4f46e5',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="printer" size={15} />
                <span>
                  ព្រីនឯកសារ ({getPrintDocumentCount(post)} ឯកសារ · {getPrintPageCount(post)} ទំព័រ)
                </span>
              </button>
            )}
            {canEditPostContent(post, {
              role: userRole || undefined,
              userId: userId || undefined,
              authorName: userName || undefined,
            }) ? (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/dashboard/lessons/editor?id=${encodeURIComponent(post.id)}&collection=${encodeURIComponent(post.collectionName || 'lessons')}&returnTo=${encodeURIComponent(`/dashboard/view/${post.postCode || post.id}`)}`
                  )
                }
                className="btn"
                style={{
                  padding: '0.35rem 0.7rem',
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: isDarkMode ? '#60a5fa' : '#2563eb',
                  border: '1px solid rgba(59, 130, 246, 0.3)',
                  borderRadius: '8px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="edit" size={14} />
                <span>កែប្រែ</span>
              </button>
            ) : canAddPrintPageToPost({ role: userRole || undefined }) ? (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/dashboard/lessons/editor?id=${encodeURIComponent(post.id)}&collection=${encodeURIComponent(post.collectionName || 'lessons')}&tab=print&mode=addPrintPage&returnTo=${encodeURIComponent(`/dashboard/view/${post.postCode || post.id}`)}`
                  )
                }
                className="btn"
                style={{
                  padding: '0.35rem 0.7rem',
                  background: 'rgba(16, 185, 129, 0.14)',
                  color: isDarkMode ? '#34d399' : '#059669',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  borderRadius: '8px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="plus" size={14} />
                <span>បន្ថែម Print Page</span>
              </button>
            ) : null}
          </div>
        </div>      </div>

      {/* Inline Google Docs Viewer (when Google Doc link(s) are attached to this post) */}
      {hasSavedGoogleDocs(post) && (
        <PostGoogleDocViewer googleDocs={normalizePostGoogleDocs(post.googleDocs)} />
      )}

      {/* Inline Web PDF Viewer (when PDF file(s) are uploaded to this post) */}
      {hasSavedPdfFiles(post) && (
        <PostPdfWebViewer pdfFiles={normalizePostPdfFiles(post.pdfFiles)} />
      )}

      {/* Attached Files Viewer (Cloudflare R2 files & external/Drive links) */}
      {hasSavedAttachedFiles(post) && (
        <PostAttachedFilesViewer files={normalizePostAttachedFiles(post.attachedFiles)} />
      )}

      {/* Content */}
      {((!hasSavedPdfFiles(post) && !hasSavedGoogleDocs(post) && !hasSavedAttachedFiles(post)) || hasPostBodyContent) && (
      <div 
        ref={contentAreaRef}
        id="post-content-area" 
        className="glass-panel post-content-container" 
        style={desktopMode ? {
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          width: '100vw',
          height: '100vh',
          zIndex: 9999,
          overflowY: 'auto',
          overflowX: 'auto',
          background: 'var(--main-bg)',
          borderRadius: 0,
          margin: 0
        } : { 
          position: 'relative', 
          overflowY: 'auto', 
          overflowX: 'auto', 
          background: 'var(--main-bg)' 
        }}
      >
        {!viewAsTextMode && (
        <div style={{ position: 'fixed', top: '1rem', right: '1rem', zIndex: 10000, display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: '90%' }}>
          {hasPostBodyContent && (
            <PostOutlineQuickButton
              isOpen={outline.showOutline}
              count={outline.outlineItems.length}
              isDarkMode={isDarkMode}
              onClick={outline.toggleOutline}
            />
          )}
          
          {desktopMode && (
            <div style={{ display: 'flex', background: 'var(--card-bg)', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
              <button onClick={() => setZoomLevel(prev => Math.max(0.2, prev - 0.1))} className="btn" style={{ padding: '0.5rem', background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRight: '1px solid var(--border-color)', borderRadius: 0 }} title="Zoom Out">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              </button>
              <div style={{ padding: '0 0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem', fontWeight: 'bold', minWidth: '3.5rem', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                {Math.round(zoomLevel * 100)}%
              </div>
              <button onClick={() => setZoomLevel(prev => Math.min(3, prev + 0.1))} className="btn" style={{ padding: '0.5rem', background: 'transparent', color: 'var(--text-primary)', border: 'none', borderRadius: 0 }} title="Zoom In">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              </button>
            </div>
          )}

          {isMobile && (
            <button 
              onClick={() => {
                const nextMode = !desktopMode;
                setDesktopMode(nextMode);
                if (nextMode) {
                  setZoomLevel(baseScale);
                }
              }}
              className="btn"
              style={{ 
                padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: desktopMode ? 'var(--primary-color)' : 'var(--card-bg)', 
                color: desktopMode ? 'white' : 'currentColor',
                border: '1px solid var(--border-color)', borderRadius: '8px',
                boxShadow: '0 2px 5px rgba(0,0,0,0.1)'
              }}
              title="Desktop View (សម្រាប់ទូរស័ព្ទ)"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line>
              </svg>
            </button>
          )}

          <button 
            onClick={() => {
              const area = document.getElementById('post-content-area');
              if (!document.fullscreenElement && area) {
                area.requestFullscreen().catch(err => console.error(err));
              } else if (document.fullscreenElement) {
                document.exitFullscreen();
              }
            }}
            className="btn"
            style={{ 
              padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '8px',
              boxShadow: '0 2px 5px rgba(0,0,0,0.1)'
            }}
            title="ពង្រីកពេញអេក្រង់ (Full Screen)"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>
            </svg>
          </button>
        </div>
        )}

        <div style={{
          width: desktopMode ? '820px' : '100%',
          zoom: desktopMode ? zoomLevel : 1,
          minHeight: desktopMode ? `${100 / zoomLevel}vh` : 'auto',
          margin: '0 auto'
        } as React.CSSProperties}>
          {viewAsTextMode ? (
            <PostViewAsTextPanel
              initialHtml={viewAsTextHtml}
              langTypography={langTypography}
              canSendToPrintPage={Boolean(
                canAddPrintPageToPost({ role: userRole || undefined }) ||
                  canEditPostContent(post, {
                    role: userRole || undefined,
                    userId: userId || undefined,
                    authorName: userName || undefined,
                  })
              )}
              onSendToPrintPage={(currentHtml) => {
                if (typeof window !== 'undefined') {
                  sessionStorage.setItem('bsis_pending_print_import_html', currentHtml);
                }
                const isOwn = canEditPostContent(post, {
                  role: userRole || undefined,
                  userId: userId || undefined,
                  authorName: userName || undefined,
                });
                router.push(
                  `/dashboard/lessons/editor?id=${encodeURIComponent(post.id)}&collection=${encodeURIComponent(
                    post.collectionName || 'lessons'
                  )}&tab=print&importText=1${isOwn ? '' : '&mode=addPrintPage'}&returnTo=${encodeURIComponent(
                    `/dashboard/view/${post.postCode || post.id}`
                  )}`
                );
              }}
              onClose={() => setViewAsTextMode(false)}
            />
          ) : post.editorMode === 'html' ? (
            <iframe 
              ref={htmlIframeRef}
              srcDoc={iframeSrcDoc}
              style={{ width: '100%', minHeight: desktopMode ? `${100 / zoomLevel}vh` : '100vh', border: 'none', background: 'transparent' }} 
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
              title="HTML Content"
              onLoad={(e) => {
                const iframe = e.target as HTMLIFrameElement;
                iframeResizeCleanupRef.current?.();
                iframeResizeCleanupRef.current = null;
                try {
                  const doc = iframe.contentWindow?.document;
                  if (doc) {
                    const setHeight = () => {
                      const nextH = Math.max(
                        doc.documentElement?.scrollHeight || 0,
                        doc.body?.scrollHeight || 0
                      );
                      if (nextH > 0) {
                        iframe.style.height = nextH + 'px';
                      }
                    };
                    setHeight();
                    if ((iframe.contentWindow as any)?.ResizeObserver && doc.body) {
                      const ro = new (iframe.contentWindow as any).ResizeObserver(setHeight);
                      ro.observe(doc.body);
                      iframeResizeCleanupRef.current = () => ro.disconnect();
                    } else {
                      const tid = window.setInterval(setHeight, 1500);
                      iframeResizeCleanupRef.current = () => window.clearInterval(tid);
                    }
                  }
                } catch {}
                outline.onIframeLoaded();
              }}
            />
          ) : (
            <div 
              ref={wordContentRef}
              className="ql-editor rich-text-content" 
              data-bsis-lang-active={hasActiveLangTypography(langTypography) ? 'true' : undefined}
              dangerouslySetInnerHTML={wordInnerHtmlObj} 
              style={{
                padding: desktopMode ? '2rem' : 0,
                lineHeight: 1.8,
                fontSize: '1.05rem',
                color: 'var(--text-primary)',
                ...(buildLangTypographyCssVars(langTypography, 16.8) as React.CSSProperties),
              }} 
            />
          )}
        </div>
      </div>
      )}

      {hasPostBodyContent && (
        <>
          <PostOutlineScrolledFab
            visible={outline.showScrolledFab}
            isOpen={outline.showOutline}
            count={outline.outlineItems.length}
            isMobile={isMobile}
            onClick={outline.toggleOutline}
          />
          <PostContentOutlineDrawer
            isOpen={outline.showOutline}
            onClose={() => outline.setShowOutline(false)}
            items={outline.outlineItems}
            activeId={outline.activeOutlineId}
            onSelectItem={(id) => outline.jumpToItem(id, isMobile)}
            onRescan={outline.rescanOutline}
            isDarkMode={isDarkMode}
            isMobile={isMobile}
            mode={postEditorMode}
          />
        </>
      )}

      {hasSavedPrintPages(post) && (
        <LessonPrintPagesModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          postTitle={post.title || ''}
          postCode={post.postCode}
          postId={post.id}
          postCollection={post.collectionName === 'methodologies' ? 'methodologies' : 'lessons'}
          pages={post.printPages || []}
          presets={post.printPresets}
          sourcePost={post}
          userRole={userRole || undefined}
          userId={userId || undefined}
          userName={userName || undefined}
          editPrintPagesLabel={
            canEditPostContent(post, {
              role: userRole || undefined,
              userId: userId || undefined,
              authorName: userName || undefined,
            })
              ? 'កែប្រែ'
              : '+ បន្ថែម Print Page'
          }
          onEditPrintPages={
            canEditPostContent(post, {
              role: userRole || undefined,
              userId: userId || undefined,
              authorName: userName || undefined,
            }) ||
            canAddPrintPageToPost({ role: userRole || undefined })
              ? () => {
                  const isOwn = canEditPostContent(post, {
                    role: userRole || undefined,
                    userId: userId || undefined,
                    authorName: userName || undefined,
                  });
                  setIsPrintModalOpen(false);
                  router.push(
                    `/dashboard/lessons/editor?id=${encodeURIComponent(post.id)}&collection=${encodeURIComponent(
                      post.collectionName || 'lessons'
                    )}&tab=print${isOwn ? '' : '&mode=addPrintPage'}&returnTo=${encodeURIComponent(
                      `/dashboard/view/${post.postCode || post.id}`
                    )}`
                  );
                }
              : undefined
          }
          onSavePresets={async (nextPresets) => {
            const coll = post.collectionName === 'methodologies' ? 'methodologies' : 'lessons';
            await savePostPrintPresetsOnly(coll, post.id, nextPresets, post.printPages);
            setPost((prev: any) => (prev ? { ...prev, printPresets: nextPresets } : prev));
          }}
        />
      )}
      
    </div>
  );
}