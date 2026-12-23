"use client";

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  deletePostPrintData,
  lessonService,
  loadPostPrintData,
  methodologyService,
  savePostPrintData,
  standalonePrintService,
} from '@/services/db';
import { AppIcon } from '@/components/AppIcons';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import SearchClearButton from '@/components/SearchClearButton';
import { useConfirm } from '@/components/ConfirmDialog';
import { useBackClose } from '@/utils/useBackClose';
import {
  canAddPrintPageToPost,
  canDeletePost,
  canEditPostContent,
} from './printDocPermissions';
import {
  buildUnifiedPrintPostsList,
  clonePrintPagesWithFreshIds,
  filterPrintPosts,
  generateStandalonePrintCode,
  type PrintPostRecord,
  type PrintPostScopeFilter,
  type PrintPostTagOption,
  type UnifiedPrintPostItem,
} from './printPostsModel';

export interface PrintPostsManagerPanelProps {
  lessonsPosts: PrintPostRecord[];
  methodsPosts: PrintPostRecord[];
  standalonePrints: PrintPostRecord[];
  availableTags: PrintPostTagOption[];
  role: string;
  userId: string;
  authorName: string;
  onCreateStandalone: () => void;
  onOpenPrintPreview: (post: PrintPostRecord) => void;
  onEditPrintPost: (
    post: PrintPostRecord,
    options?: { addPrintPageMode?: boolean }
  ) => void;
  onOpenLinkedPost?: (post: PrintPostRecord) => void;
}

export default function PrintPostsManagerPanel({
  lessonsPosts,
  methodsPosts,
  standalonePrints,
  availableTags,
  role,
  userId,
  authorName,
  onCreateStandalone,
  onOpenPrintPreview,
  onEditPrintPost,
  onOpenLinkedPost,
}: PrintPostsManagerPanelProps) {
  const confirmDialog = useConfirm();
  const isAdmin = canDeletePost({ role });

  const [scope, setScope] = useState<PrintPostScopeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<'all' | 'mine' | 'others'>('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Attach-to-Post modal state (standalone -> existing Lesson/Methodology)
  const [attachSource, setAttachSource] = useState<UnifiedPrintPostItem | null>(null);
  const [attachSearch, setAttachSearch] = useState('');
  const [removeStandaloneAfterAttach, setRemoveStandaloneAfterAttach] = useState(true);
  const [isAttaching, setIsAttaching] = useState(false);

  useBackClose(Boolean(attachSource), () => setAttachSource(null), 'print-posts:attach-modal');

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const allItems = useMemo(
    () =>
      buildUnifiedPrintPostsList({
        lessonsPosts,
        methodsPosts,
        standalonePrints,
      }),
    [lessonsPosts, methodsPosts, standalonePrints]
  );

  const counts = useMemo(() => {
    let linked = 0;
    let standalone = 0;
    for (const it of allItems) {
      if (it.isStandalone) standalone += 1;
      else linked += 1;
    }
    return { all: allItems.length, linked, standalone };
  }, [allItems]);

  const filteredItems = useMemo(
    () =>
      filterPrintPosts(allItems, {
        scope,
        searchQuery,
        ownerFilter,
        tagId: tagFilter,
        currentUserId: userId,
        currentUserName: authorName,
      }),
    [allItems, scope, searchQuery, ownerFilter, tagFilter, userId, authorName]
  );

  const allTargetPosts = useMemo(() => {
    const q = attachSearch.trim().toLowerCase();
    const combined = [
      ...(lessonsPosts || []).map((p) => ({ ...p, collectionName: 'lessons' as const })),
      ...(methodsPosts || []).map((p) => ({ ...p, collectionName: 'methodologies' as const })),
    ];
    return combined
      .filter((p) => {
        if (!q) return true;
        return (
          String(p.title || '').toLowerCase().includes(q) ||
          String(p.postCode || '').toLowerCase().includes(q) ||
          String(p.author || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
  }, [lessonsPosts, methodsPosts, attachSearch]);

  const handleDuplicate = async (item: UnifiedPrintPostItem) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const loaded = await loadPostPrintData(item.collectionName, item.id, item.raw, {
        forceRefresh: true,
      });
      const clonedPages = clonePrintPagesWithFreshIds(loaded.pages, {
        userId,
        authorName,
      });
      const now = Date.now();
      const newCode = generateStandalonePrintCode();
      const newId = await standalonePrintService.add({
        title: `${item.title} (ចម្លង)`,
        postCode: newCode,
        tags: item.tags,
        author: authorName || 'Admin',
        authorId: userId || '',
        authorRole: role,
        date: new Date().toLocaleDateString('km-KH'),
        timestamp: now,
        createdAt: now,
        updatedAt: now,
        hasPrintPages: clonedPages.length > 0,
        printPageCount: clonedPages.length,
        printDocumentCount: loaded.groups.length,
      });
      if (clonedPages.length > 0 || loaded.presets.length > 0) {
        await savePostPrintData('standalonePrints', newId, clonedPages, loaded.presets);
      }
      showToast(`បានចម្លងទៅ Print Post ឯករាជ្យថ្មី (#${newCode}) រួចរាល់!`);
    } catch (err: unknown) {
      console.error('Duplicate print post failed:', err);
      alert(err instanceof Error ? err.message : 'មិនអាចចម្លង Print Post បានទេ!');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: UnifiedPrintPostItem) => {
    if (!isAdmin || busyId) return;
    const msg = item.isStandalone
      ? `តើអ្នកពិតជាចង់លុប Print Post ឯករាជ្យ «${item.title}» មែនទេ?`
      : `លុបទំព័រ Print ទាំងអស់ចេញពី «${item.title}»?\n(មេរៀន/វិធីសាស្ត្រដើមនឹងមិនត្រូវលុបទេ)`;
    if (!(await confirmDialog(msg))) return;

    setBusyId(item.id);
    try {
      if (item.isStandalone) {
        await deletePostPrintData('standalonePrints', item.id);
        await standalonePrintService.delete(item.id);
        showToast('បានលុប Print Post ឯករាជ្យរួចរាល់!');
      } else {
        // Clear legacy parent fields + summary flags, then remove printData subcollection docs
        await savePostPrintData(item.collectionName, item.id, [], [], {
          skipImageUpload: true,
        });
        await deletePostPrintData(item.collectionName, item.id);
        const targetSvc =
          item.collectionName === 'methodologies' ? methodologyService : lessonService;
        await targetSvc.update(item.id, {
          hasPrintPages: false,
          printPageCount: 0,
          printDocumentCount: 0,
        });
        showToast('បានលុបទំព័រ Print ចេញពី Post រួចរាល់ (មេរៀនដើមនៅដដែល)!');
      }
    } catch (err: unknown) {
      console.error('Delete print post failed:', err);
      alert(err instanceof Error ? err.message : 'មិនអាចលុបទិន្នន័យ Print បានទេ!');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmAttachToPost = async (targetPost: PrintPostRecord) => {
    if (!attachSource || isAttaching || !targetPost.id) return;
    const targetColl: 'lessons' | 'methodologies' =
      targetPost.collectionName === 'methodologies' ? 'methodologies' : 'lessons';

    const shouldDeleteSource = isAdmin && removeStandaloneAfterAttach;
    const confirmMsg = shouldDeleteSource
      ? `ភ្ជាប់ Print Post «${attachSource.title}» ចូល «${targetPost.title}» រួចលុបកំណែឯករាជ្យចេញ?`
      : `ចម្លងទំព័រ Print ពី «${attachSource.title}» ភ្ជាប់ចូល «${targetPost.title}»?`;
    if (!(await confirmDialog(confirmMsg))) return;

    setIsAttaching(true);
    try {
      const [srcData, dstData] = await Promise.all([
        loadPostPrintData('standalonePrints', attachSource.id, attachSource.raw, {
          forceRefresh: true,
        }),
        loadPostPrintData(targetColl, targetPost.id, targetPost, {
          forceRefresh: true,
        }),
      ]);
      const clonedSrcPages = clonePrintPagesWithFreshIds(srcData.pages);
      const mergedPages = [...dstData.pages, ...clonedSrcPages];
      const mergedPresets = dstData.presets.length > 0 ? dstData.presets : srcData.presets;
      await savePostPrintData(targetColl, targetPost.id, mergedPages, mergedPresets);

      if (shouldDeleteSource) {
        await deletePostPrintData('standalonePrints', attachSource.id);
        await standalonePrintService.delete(attachSource.id);
      }

      setAttachSource(null);
      setAttachSearch('');
      showToast(
        shouldDeleteSource
          ? `បានភ្ជាប់ចូល «${targetPost.title}» រួចរាល់!`
          : `បានចម្លងភ្ជាប់ចូល «${targetPost.title}» រួចរាល់!`
      );
    } catch (err: unknown) {
      console.error('Attach standalone print to post failed:', err);
      alert(err instanceof Error ? err.message : 'មិនអាចភ្ជាប់ Print Post បានទេ!');
    } finally {
      setIsAttaching(false);
    }
  };

  const renderBadge = (item: UnifiedPrintPostItem) => {
    if (item.isStandalone) {
      return (
        <span
          style={{
            padding: '0.16rem 0.5rem',
            borderRadius: '6px',
            fontSize: '0.72rem',
            fontWeight: 700,
            background: 'rgba(13, 148, 136, 0.14)',
            color: '#0f766e',
            border: '1px solid rgba(13, 148, 136, 0.3)',
            whiteSpace: 'nowrap',
          }}
        >
          គ្មាន Post (ឯករាជ្យ)
        </span>
      );
    }
    const isLesson = item.collectionName === 'lessons';
    return (
      <span
        style={{
          padding: '0.16rem 0.5rem',
          borderRadius: '6px',
          fontSize: '0.72rem',
          fontWeight: 700,
          background: isLesson ? 'rgba(59, 130, 246, 0.12)' : 'rgba(239, 68, 68, 0.12)',
          color: isLesson ? '#2563eb' : '#dc2626',
          border: `1px solid ${isLesson ? 'rgba(59, 130, 246, 0.28)' : 'rgba(239, 68, 68, 0.28)'}`,
          whiteSpace: 'nowrap',
        }}
      >
        {isLesson ? 'មេរៀន' : 'វិធីសាស្ត្រ'}
      </span>
    );
  };

  const renderActionButtons = (item: UnifiedPrintPostItem) => {
    const canEdit = canEditPostContent(item.raw, { role, userId, authorName });
    const canAddPage = canAddPrintPageToPost({ role });
    const isBusy = busyId === item.id;

    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onOpenPrintPreview({ ...item.raw, collectionName: item.collectionName })}
          className="btn"
          style={{
            padding: '0.34rem 0.62rem',
            background: '#4f46e5',
            color: '#ffffff',
            border: 'none',
            fontSize: '0.76rem',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.28rem',
          }}
          title="ព្រីន / Preview"
        >
          <AppIcon name="printer" size={13} />
          <span>ព្រីន</span>
        </button>

        {canEdit ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onEditPrintPost({ ...item.raw, collectionName: item.collectionName })}
            className="btn"
            style={{
              padding: '0.34rem 0.56rem',
              background: 'rgba(59, 130, 246, 0.12)',
              color: '#2563eb',
              border: '1px solid rgba(59, 130, 246, 0.28)',
              fontSize: '0.76rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.24rem',
            }}
            title="កែប្រែ Print Post"
          >
            <AppIcon name="edit" size={13} />
            <span>កែ</span>
          </button>
        ) : canAddPage ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onEditPrintPost(
                { ...item.raw, collectionName: item.collectionName },
                { addPrintPageMode: true }
              )
            }
            className="btn"
            style={{
              padding: '0.34rem 0.56rem',
              background: 'rgba(16, 185, 129, 0.12)',
              color: '#059669',
              border: '1px solid rgba(16, 185, 129, 0.28)',
              fontSize: '0.74rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.22rem',
            }}
            title="បន្ថែម Print Page របស់អ្នក"
          >
            <AppIcon name="plus" size={13} />
            <span>Print Page</span>
          </button>
        ) : null}

        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleDuplicate(item)}
          className="btn"
          style={{
            padding: '0.34rem 0.52rem',
            background: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            fontSize: '0.74rem',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.22rem',
          }}
          title="ចម្លងទៅជា Print Post ឯករាជ្យថ្មី"
        >
          <AppIcon name="copy" size={13} />
          <span>ចម្លង</span>
        </button>

        {item.isStandalone && canEdit && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setAttachSource(item);
              setAttachSearch('');
              setRemoveStandaloneAfterAttach(isAdmin);
            }}
            className="btn"
            style={{
              padding: '0.34rem 0.54rem',
              background: 'rgba(13, 148, 136, 0.12)',
              color: '#0f766e',
              border: '1px solid rgba(13, 148, 136, 0.3)',
              fontSize: '0.74rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.22rem',
            }}
            title="ភ្ជាប់ Print Post ឯករាជ្យនេះចូល Post មេរៀន/វិធីសាស្ត្រ"
          >
            <AppIcon name="external-link" size={13} />
            <span>ភ្ជាប់ Post</span>
          </button>
        )}

        {!item.isStandalone && onOpenLinkedPost && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onOpenLinkedPost({ ...item.raw, collectionName: item.collectionName })}
            className="btn"
            style={{
              padding: '0.34rem 0.48rem',
              background: 'var(--main-bg)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              fontSize: '0.74rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.2rem',
            }}
            title="បើកមើល Post ដើម"
          >
            <AppIcon name="eye" size={13} />
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleDelete(item)}
            className="btn"
            style={{
              padding: '0.34rem 0.48rem',
              background: 'rgba(239, 68, 68, 0.1)',
              color: 'var(--danger)',
              border: 'none',
            }}
            title={
              item.isStandalone
                ? 'លុប Print Post ឯករាជ្យនេះ (Admin)'
                : 'លុបតែទំព័រ Print ចេញពី Post (មិនលុបមេរៀនដើម)'
            }
          >
            <AppIcon name="trash" size={14} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {/* Scope Filter Bar + Create Standalone Print Post */}
      <div
        className="glass-panel"
        style={{
          padding: '0.7rem 0.85rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
          {(
            [
              { key: 'all', label: `ទាំងអស់ (${counts.all})` },
              { key: 'linked', label: `មាន Post (${counts.linked})` },
              { key: 'standalone', label: `គ្មាន Post (${counts.standalone})` },
            ] as { key: PrintPostScopeFilter; label: string }[]
          ).map((opt) => {
            const active = scope === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setScope(opt.key)}
                style={{
                  padding: '0.42rem 0.8rem',
                  borderRadius: '999px',
                  border: active
                    ? '1.5px solid #4f46e5'
                    : '1px solid var(--border-color)',
                  background: active ? 'rgba(79, 70, 229, 0.12)' : 'var(--main-bg)',
                  color: active ? '#4f46e5' : 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCreateStandalone}
          className="btn btn-primary"
          style={{
            padding: '0.48rem 0.95rem',
            fontSize: '0.84rem',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            whiteSpace: 'nowrap',
          }}
        >
          <AppIcon name="plus" size={15} />
          <span>បង្កើត Print Post ថ្មី (គ្មាន Post)</span>
        </button>
      </div>

      {/* Search & Filters */}
      <div
        className="glass-panel"
        style={{
          padding: '0.55rem 0.75rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.5rem',
          alignItems: 'center',
        }}
      >
        <div style={{ flex: '1 1 220px', position: 'relative' }}>
          <input
            type="text"
            className="input-field"
            placeholder="ស្វែងរកតាមចំណងជើង, កូដ (#P-...) ឬអ្នកបង្កើត..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '0.9rem', paddingRight: '2rem', background: 'var(--main-bg)' }}
          />
          <SearchClearButton
            visible={Boolean(searchQuery)}
            onClear={() => setSearchQuery('')}
            title="សម្អាតការស្វែងរក"
          />
        </div>

        <CustomSelectDropdown
          value={ownerFilter}
          onChange={(v) => setOwnerFilter(v as 'all' | 'mine' | 'others')}
          searchable={false}
          menuMinWidth={160}
          style={{ width: 'auto', minWidth: '130px', background: 'var(--main-bg)', padding: '0.45rem 0.75rem' }}
          options={[
            { value: 'all', label: 'អ្នកបង្កើតទាំងអស់' },
            { value: 'mine', label: 'របស់ខ្ញុំ' },
            { value: 'others', label: 'របស់អ្នកដទៃ' },
          ]}
        />

        {availableTags.length > 0 && (
          <CustomSelectDropdown
            value={tagFilter}
            onChange={setTagFilter}
            searchable={availableTags.length > 6}
            menuMinWidth={180}
            style={{ width: 'auto', minWidth: '135px', background: 'var(--main-bg)', padding: '0.45rem 0.75rem' }}
            options={[
              { value: 'all', label: 'ស្លាកទាំងអស់' },
              ...availableTags.map((t) => ({ value: String(t.id), label: t.name })),
            ]}
          />
        )}

        <div
          style={{
            display: 'flex',
            gap: '0.2rem',
            background: 'var(--bg-secondary)',
            padding: '0.22rem',
            borderRadius: '8px',
            border: '1px solid var(--border-color)',
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            style={{
              padding: '0.35rem',
              borderRadius: '6px',
              border: 'none',
              background: viewMode === 'grid' ? 'var(--primary-color)' : 'transparent',
              color: viewMode === 'grid' ? '#ffffff' : 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            title="Grid View"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            style={{
              padding: '0.35rem',
              borderRadius: '6px',
              border: 'none',
              background: viewMode === 'list' ? 'var(--primary-color)' : 'transparent',
              color: viewMode === 'list' ? '#ffffff' : 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            title="List View"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <line x1="3" y1="6" x2="3.01" y2="6" />
              <line x1="3" y1="12" x2="3.01" y2="12" />
              <line x1="3" y1="18" x2="3.01" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      {notice && (
        <div
          style={{
            padding: '0.55rem 0.9rem',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: '#059669',
            fontSize: '0.84rem',
            fontWeight: 700,
          }}
        >
          {notice}
        </div>
      )}

      {/* Results */}
      {filteredItems.length === 0 ? (
        <div
          className="glass-panel"
          style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}
        >
          មិនទាន់មាន Print Post ត្រូវនឹងលក្ខខណ្ឌស្វែងរកទេ។ ចុច «+ បង្កើត Print Post ថ្មី (គ្មាន Post)» ដើម្បីចាប់ផ្ដើម!
        </div>
      ) : viewMode === 'list' ? (
        <div className="glass-panel" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border-color)', background: 'rgba(0,0,0,0.02)' }}>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>សកម្មភាព</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>លេខកូដ</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>ចំណងជើង</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>ប្រភេទ</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>ចំនួន</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>អ្នកបង្កើត</th>
                <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>កាលបរិច្ឆេទ</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr
                  key={`${item.collectionName}:${item.id}`}
                  style={{ borderBottom: '1px solid var(--border-color)' }}
                >
                  <td style={{ padding: '0.6rem 0.9rem', whiteSpace: 'nowrap' }}>
                    {renderActionButtons(item)}
                  </td>
                  <td style={{ padding: '0.6rem 0.9rem', fontWeight: 700, color: item.isStandalone ? '#0f766e' : 'var(--accent-primary)', whiteSpace: 'nowrap' }}>
                    #{item.postCode || '---'}
                  </td>
                  <td style={{ padding: '0.6rem 0.9rem', fontWeight: 600, color: 'var(--text-primary)', maxWidth: '300px' }}>
                    <div style={{ wordBreak: 'break-word' }}>{item.title}</div>
                    {item.tags.length > 0 && (
                      <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', marginTop: '0.22rem' }}>
                        {item.tags.map((tid) => {
                          const t = availableTags.find((x) => Number(x.id) === tid);
                          if (!t) return null;
                          return (
                            <span
                              key={tid}
                              style={{
                                background: `${t.color}18`,
                                color: t.color,
                                border: `1px solid ${t.color}35`,
                                padding: '0.06rem 0.38rem',
                                borderRadius: '4px',
                                fontSize: '0.68rem',
                                fontWeight: 600,
                              }}
                            >
                              {t.name}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '0.6rem 0.9rem', whiteSpace: 'nowrap' }}>
                    {renderBadge(item)}
                  </td>
                  <td style={{ padding: '0.6rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {item.documentCount} ឯកសារ · {item.pageCount} ទំព័រ
                  </td>
                  <td style={{ padding: '0.6rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {item.author || '---'}
                  </td>
                  <td style={{ padding: '0.6rem 0.9rem', fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {item.date || (item.updatedAt ? new Date(item.updatedAt).toLocaleDateString('km-KH') : '---')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: '0.9rem',
          }}
        >
          {filteredItems.map((item) => (
            <div
              key={`${item.collectionName}:${item.id}`}
              className="glass-panel"
              style={{
                padding: '0.95rem 1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
                border: '1px solid var(--border-color)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                {renderBadge(item)}
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: item.isStandalone ? '#0f766e' : 'var(--accent-primary)' }}>
                  #{item.postCode || '---'}
                </span>
              </div>

              <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--text-primary)', lineHeight: 1.4 }}>
                {item.title}
              </div>

              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span>{item.documentCount} ឯកសារ · {item.pageCount} ទំព័រ</span>
                {item.author && <span>· {item.author}</span>}
                {item.date && <span>· {item.date}</span>}
              </div>

              {item.tags.length > 0 && (
                <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                  {item.tags.map((tid) => {
                    const t = availableTags.find((x) => Number(x.id) === tid);
                    if (!t) return null;
                    return (
                      <span
                        key={tid}
                        style={{
                          background: `${t.color}18`,
                          color: t.color,
                          border: `1px solid ${t.color}35`,
                          padding: '0.08rem 0.42rem',
                          borderRadius: '999px',
                          fontSize: '0.7rem',
                          fontWeight: 600,
                        }}
                      >
                        {t.name}
                      </span>
                    );
                  })}
                </div>
              )}

              <div style={{ marginTop: 'auto', paddingTop: '0.35rem', borderTop: '1px solid var(--border-color)' }}>
                {renderActionButtons(item)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Attach Standalone Print Post -> Existing Lesson/Methodology Modal */}
      {attachSource && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ភ្ជាប់ Print Post ចូល Post មេរៀន"
          onClick={() => {
            if (!isAttaching) setAttachSource(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10650,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '560px',
              maxHeight: '85dvh',
              background: 'var(--modal-bg, var(--card-bg, #ffffff))',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '0.85rem 1rem',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                  ភ្ជាប់ទៅ Post មេរៀន / វិធីសាស្ត្រ
                </h3>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                  ប្រភព៖ <strong>{attachSource.title}</strong> ({attachSource.pageCount} ទំព័រ)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttachSource(null)}
                disabled={isAttaching}
                style={{
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name="x" size={16} />
              </button>
            </div>

            <div style={{ padding: '0.8rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem', borderBottom: '1px solid var(--border-color)' }}>
              <input
                type="text"
                className="input-field"
                value={attachSearch}
                onChange={(e) => setAttachSearch(e.target.value)}
                placeholder="ស្វែងរក Post គោលដៅតាមចំណងជើង ឬកូដ..."
                style={{ background: 'var(--main-bg)' }}
              />
              {isAdmin && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.8rem',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={removeStandaloneAfterAttach}
                    onChange={(e) => setRemoveStandaloneAfterAttach(e.target.checked)}
                  />
                  <span>លុប Print Post ឯករាជ្យនេះចេញក្រោយភ្ជាប់រួច (Admin)</span>
                </label>
              )}
            </div>

            <div style={{ padding: '0.7rem 1rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {allTargetPosts.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  រកមិនឃើញ Post ទេ។
                </div>
              ) : (
                allTargetPosts.slice(0, 60).map((target) => (
                  <button
                    key={`${target.collectionName}:${target.id}`}
                    type="button"
                    disabled={isAttaching}
                    onClick={() => handleConfirmAttachToPost(target)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                      color: 'var(--text-primary)',
                      cursor: isAttaching ? 'wait' : 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem', wordBreak: 'break-word' }}>
                        {target.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        #{target.postCode || '---'} · {target.collectionName === 'lessons' ? 'មេរៀន' : 'វិធីសាស្ត្រ'}
                        {target.author ? ` · ${target.author}` : ''}
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '0.24rem 0.56rem',
                        borderRadius: '6px',
                        background: 'rgba(13, 148, 136, 0.14)',
                        color: '#0f766e',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ភ្ជាប់
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
