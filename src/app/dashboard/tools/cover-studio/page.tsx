"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { blogCoverPresetService } from '@/services/db';
import { AppIcon } from '@/components/AppIcons';
import { useConfirm } from '@/components/ConfirmDialog';
import {
  COVER_BG_PRESETS,
  COVER_CONTENT_TEMPLATES,
  COVER_FONT_OPTIONS,
  COVER_LAYOUT_OPTIONS,
  COVER_PATTERN_OPTIONS,
  COVER_QUALITY_MULTIPLIERS,
  COVER_RATIOS,
  CoverAspectRatioKey,
  CoverContentTemplate,
  CoverDesignState,
  CoverLayoutId,
  DEFAULT_COVER_DESIGN,
  ENGLISH_LEVELS,
  SavedCoverPreset,
  extractStyleOnlyPatch,
  normalizeSavedCoverPreset,
  resolveCoverExportDimensions,
  sanitizeCoverDesignState,
} from '@/components/cover-studio/coverStudioTypes';
import {
  compressImageFileToDataUrl,
  exportCoverToBlob,
  generateCoverThumbnailDataUrl,
  loadHtmlImage,
  renderCoverToCanvas,
} from '@/components/cover-studio/coverCanvasRenderer';

type StudioTab = 'content' | 'background' | 'style' | 'presets';
type PresetFilter = 'all' | 'dark' | 'light';

const LOCAL_PRESETS_CACHE_KEY = 'bsis_blog_cover_presets_v1';
const GRADIENT_ANGLES = [135, 90, 45, 180, 0] as const;
const QUICK_EMOJIS = ['🇬🇧', '🏫', '💻', '📈', '🎙️', '✈️', '📚', '💡', '🎓', '🔥'];

function renderLayoutMiniPreview(layoutId: CoverLayoutId) {
  switch (layoutId) {
    case 'left':
      return (
        <div className="cs-mini-box" style={{ justifyContent: 'space-between', alignItems: 'center', padding: '0 6px' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ width: '80%', height: 6, borderRadius: 3, background: 'var(--accent-primary)' }} />
            <div style={{ width: '52%', height: 4, borderRadius: 2, background: 'var(--text-muted)' }} />
          </div>
          <div style={{ width: 14, height: 18, borderRadius: 4, background: 'var(--accent-primary)', opacity: 0.8 }} />
        </div>
      );
    case 'center':
      return (
        <div className="cs-mini-box" style={{ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <div style={{ width: '72%', height: 6, borderRadius: 3, background: 'var(--text-secondary)' }} />
          <div style={{ width: '48%', height: 4, borderRadius: 2, background: 'var(--text-muted)' }} />
        </div>
      );
    case 'card':
      return (
        <div className="cs-mini-box" style={{ padding: 4, justifyContent: 'center', alignItems: 'center', background: 'rgba(148,163,184,0.2)' }}>
          <div style={{ width: '100%', height: '100%', borderRadius: 4, background: 'var(--panel-bg)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 3, padding: '0 5px' }}>
            <div style={{ width: '68%', height: 4, borderRadius: 2, background: 'var(--text-secondary)' }} />
            <div style={{ width: '45%', height: 3, borderRadius: 2, background: 'var(--text-muted)' }} />
          </div>
        </div>
      );
    case 'split':
      return (
        <div className="cs-mini-box" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ width: '66%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, padding: '0 6px' }}>
            <div style={{ width: '85%', height: 5, borderRadius: 2, background: 'var(--text-secondary)' }} />
            <div style={{ width: '50%', height: 3, borderRadius: 2, background: 'var(--text-muted)' }} />
          </div>
          <div style={{ width: '34%', height: '100%', background: 'var(--accent-primary)', opacity: 0.78, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#ffffff' }} />
          </div>
        </div>
      );
    case 'magazine':
      return (
        <div className="cs-mini-box" style={{ flexDirection: 'column', justifyContent: 'space-between', padding: 5 }}>
          <div style={{ width: '100%', height: 3, borderRadius: 2, background: 'var(--text-primary)' }} />
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', width: '100%' }}>
            <div style={{ width: '65%', height: 7, borderRadius: 2, background: 'var(--text-secondary)' }} />
            <div style={{ width: 12, height: 12, borderRadius: 2, background: 'var(--accent-primary)', opacity: 0.45 }} />
          </div>
        </div>
      );
    case 'minimal-border':
      return (
        <div className="cs-mini-box" style={{ padding: 4 }}>
          <div style={{ width: '100%', height: '100%', borderRadius: 3, border: '1.5px solid var(--text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <div style={{ width: '54%', height: 4, borderRadius: 2, background: 'var(--text-secondary)' }} />
            <div style={{ width: '32%', height: 2.5, borderRadius: 2, background: 'var(--accent-primary)' }} />
          </div>
        </div>
      );
    case 'browser':
      return (
        <div className="cs-mini-box" style={{ flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
          <div style={{ width: '100%', height: 9, background: 'rgba(148,163,184,0.28)', display: 'flex', alignItems: 'center', gap: 2, paddingLeft: 5 }}>
            <span style={{ width: 3.5, height: 3.5, borderRadius: '50%', background: '#f43f5e' }} />
            <span style={{ width: 3.5, height: 3.5, borderRadius: '50%', background: '#f59e0b' }} />
            <span style={{ width: 3.5, height: 3.5, borderRadius: '50%', background: '#10b981' }} />
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '0 6px', gap: 5 }}>
            <div style={{ width: '55%', height: 5, borderRadius: 2, background: 'var(--text-secondary)' }} />
            <div style={{ width: '22%', height: 4, borderRadius: 2, background: 'var(--text-muted)' }} />
          </div>
        </div>
      );
    case 'ribbon-school':
      return (
        <div className="cs-mini-box" style={{ flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
          <div style={{ width: '100%', height: 8, background: 'var(--accent-primary)' }} />
          <div style={{ flex: 1, margin: 4, borderRadius: 4, border: '1px solid var(--border-color)', background: 'var(--panel-bg)', display: 'flex', alignItems: 'center', padding: '0 5px' }}>
            <div style={{ width: '70%', height: 5, borderRadius: 2, background: 'var(--text-secondary)' }} />
          </div>
        </div>
      );
    case 'bold-diagonal':
      return (
        <div className="cs-mini-box" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
          <div style={{ width: '60%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 3, paddingLeft: 6 }}>
            <div style={{ width: '82%', height: 5, borderRadius: 2, background: 'var(--text-secondary)' }} />
            <div style={{ width: '50%', height: 3, borderRadius: 2, background: 'var(--text-muted)' }} />
          </div>
          <div style={{ position: 'absolute', right: -6, top: 0, bottom: 0, width: '42%', background: 'var(--accent-primary)', transform: 'skewX(-14deg)', opacity: 0.85 }} />
        </div>
      );
    case 'neon-frame':
      return (
        <div className="cs-mini-box" style={{ padding: 4 }}>
          <div style={{ width: '100%', height: '100%', borderRadius: 5, border: '2px solid var(--accent-primary)', boxShadow: '0 0 8px rgba(99,102,241,0.4)', display: 'flex', alignItems: 'center', padding: '0 6px' }}>
            <div style={{ width: '66%', height: 5, borderRadius: 2, background: 'var(--text-secondary)' }} />
          </div>
        </div>
      );
    case 'editorial-quote':
      return (
        <div className="cs-mini-box" style={{ alignItems: 'center', padding: '0 7px', gap: 5 }}>
          <div style={{ width: 3.5, height: 18, borderRadius: 2, background: 'var(--accent-primary)' }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ width: '82%', height: 5, borderRadius: 2, background: 'var(--text-secondary)' }} />
            <div style={{ width: '56%', height: 3, borderRadius: 2, background: 'var(--text-muted)' }} />
          </div>
        </div>
      );
    case 'photo-hero':
      return (
        <div className="cs-mini-box" style={{ flexDirection: 'column', justifyContent: 'flex-end', padding: 4, background: 'linear-gradient(135deg, rgba(99,102,241,0.35), rgba(14,165,233,0.35))' }}>
          <div style={{ width: '100%', height: '56%', borderRadius: 4, background: 'var(--panel-bg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', padding: '0 5px' }}>
            <div style={{ width: '74%', height: 4.5, borderRadius: 2, background: 'var(--text-primary)' }} />
          </div>
        </div>
      );
  }
}

export default function CoverStudioPage() {
  const confirmDialog = useConfirm();

  const [design, setDesign] = useState<CoverDesignState>({ ...DEFAULT_COVER_DESIGN });
  const [activeTab, setActiveTab] = useState<StudioTab>('content');
  const [presetFilter, setPresetFilter] = useState<PresetFilter>('all');

  // Uploaded image sources (stored as bounded Data URLs so DB presets can persist them cleanly)
  const [bgImageDataUrl, setBgImageDataUrl] = useState<string>('');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string>('');
  const [bgImageEl, setBgImageEl] = useState<HTMLImageElement | null>(null);
  const [avatarImageEl, setAvatarImageEl] = useState<HTMLImageElement | null>(null);

  // Font reload tick so canvas repaints automatically once Google/local font finishes loading
  const [fontTick, setFontTick] = useState(0);

  // Saved DB presets & user metadata
  const [savedPresets, setSavedPresets] = useState<SavedCoverPreset[]>([]);
  const [presetsLoaded, setPresetsLoaded] = useState(false);
  const [activeDbPresetId, setActiveDbPresetId] = useState<string>('');
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [presetSearch, setPresetSearch] = useState<string>('');
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const [currentUserId, setCurrentUserId] = useState('');
  const [currentUserName, setCurrentUserName] = useState('');
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const presetNameRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setToastMsg({ type, text });
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3500);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Read session identity & cached localStorage presets on mount
  useEffect(() => {
    try {
      const uid = localStorage.getItem('teacherProfileId') || localStorage.getItem('userId') || '';
      const uname = localStorage.getItem('userName') || localStorage.getItem('userRole') || 'គ្រូបង្រៀន';
      setCurrentUserId(uid);
      setCurrentUserName(uname);

      const rawCache = localStorage.getItem(LOCAL_PRESETS_CACHE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        if (Array.isArray(parsed)) {
          const valid = parsed
            .map(normalizeSavedCoverPreset)
            .filter((x): x is SavedCoverPreset => Boolean(x))
            .sort((a, b) => b.updatedAt - a.updatedAt);
          setSavedPresets(valid);
        }
      }
    } catch {
      // ignore localStorage read errors
    }
  }, []);

  // Subscribe live to Firebase RTDB saved presets
  useEffect(() => {
    const unsub = blogCoverPresetService.subscribeAll(
      (rows) => {
        const normalized = (Array.isArray(rows) ? rows : [])
          .map(normalizeSavedCoverPreset)
          .filter((x): x is SavedCoverPreset => Boolean(x))
          .sort((a, b) => b.updatedAt - a.updatedAt);
        setSavedPresets(normalized);
        setPresetsLoaded(true);
        try {
          localStorage.setItem(LOCAL_PRESETS_CACHE_KEY, JSON.stringify(normalized));
        } catch {
          // ignore storage quota errors
        }
      },
      'updatedAt',
      'desc'
    );
    return () => unsub();
  }, []);

  // Load HTMLImageElement whenever Data URLs change
  useEffect(() => {
    let active = true;
    if (!bgImageDataUrl) {
      setBgImageEl(null);
      return;
    }
    loadHtmlImage(bgImageDataUrl)
      .then((img) => {
        if (active) setBgImageEl(img);
      })
      .catch(() => {
        if (active) setBgImageEl(null);
      });
    return () => {
      active = false;
    };
  }, [bgImageDataUrl]);

  useEffect(() => {
    let active = true;
    if (!avatarDataUrl) {
      setAvatarImageEl(null);
      return;
    }
    loadHtmlImage(avatarDataUrl)
      .then((img) => {
        if (active) setAvatarImageEl(img);
      })
      .catch(() => {
        if (active) setAvatarImageEl(null);
      });
    return () => {
      active = false;
    };
  }, [avatarDataUrl]);

  // Trigger font readiness & dynamic font loading when user picks a Khmer font
  useEffect(() => {
    let active = true;
    const matched = COVER_FONT_OPTIONS.find((f) => f.value === design.fontFamily);
    if (typeof document !== 'undefined' && 'fonts' in document) {
      const promises: Promise<unknown>[] = [document.fonts.ready];
      if (matched?.loadFamily) {
        promises.push(document.fonts.load(`700 48px "${matched.loadFamily}"`));
        promises.push(document.fonts.load(`400 24px "${matched.loadFamily}"`));
      }
      Promise.allSettled(promises).then(() => {
        if (active) setFontTick((t) => t + 1);
      });
    }
    return () => {
      active = false;
    };
  }, [design.fontFamily]);

  // Repaint Preview Canvas smoothly whenever design, images, or fonts update
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const base = COVER_RATIOS[design.ratio] || COVER_RATIOS.og;
    const dprScale = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const targetW = Math.round(base.width * dprScale);
    const targetH = Math.round(base.height * dprScale);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dprScale, 0, 0, dprScale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    renderCoverToCanvas(ctx, base.width, base.height, design, {
      bgImage: bgImageEl,
      avatarImg: avatarImageEl,
    });
  }, [design, bgImageEl, avatarImageEl, fontTick]);

  const activePresetMeta = useMemo(() => {
    if (design.bgMode === 'image') return 'រូបភាពផ្ទាល់ខ្លួន';
    if (design.bgMode === 'custom-gradient') return 'ពណ៌លាយផ្ទាល់ខ្លួន';
    const found = COVER_BG_PRESETS.find((p) => p.id === design.presetId) || COVER_BG_PRESETS[0];
    return `${found.kmName} (${found.name})`;
  }, [design.bgMode, design.presetId]);

  const filteredBgPresets = useMemo(() => {
    return COVER_BG_PRESETS.filter((p) => {
      if (presetFilter === 'dark') return p.isDark;
      if (presetFilter === 'light') return !p.isDark;
      return true;
    });
  }, [presetFilter]);

  const filteredSavedPresets = useMemo(() => {
    const q = presetSearch.trim().toLowerCase();
    if (!q) return savedPresets;
    return savedPresets.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.design.category.toLowerCase().includes(q) ||
        p.design.layout.toLowerCase().includes(q) ||
        (p.createdByName || '').toLowerCase().includes(q)
    );
  }, [savedPresets, presetSearch]);

  const exportDims = useMemo(
    () => resolveCoverExportDimensions(design.ratio, design.qualityMultiplier),
    [design.ratio, design.qualityMultiplier]
  );

  const activeDbPreset = useMemo(
    () => savedPresets.find((p) => p.id === activeDbPresetId) || null,
    [savedPresets, activeDbPresetId]
  );

  const updateDesign = useCallback((patch: Partial<CoverDesignState>) => {
    setDesign((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleApplyStarterTemplate = useCallback(
    (tpl: CoverContentTemplate) => {
      updateDesign({
        title: tpl.title,
        subtitle: tpl.subtitle,
        category: tpl.category,
        levelHeader: tpl.levelHeader,
        levelCode: tpl.levelCode,
        levelLabel: tpl.levelLabel,
        levelColor: tpl.levelColor,
        showLevel: tpl.showLevel,
        meta: tpl.meta,
        author: tpl.author,
        icon: tpl.icon,
        bgMode: 'preset',
        presetId: tpl.presetId,
        layout: tpl.layout,
        pattern: tpl.pattern,
      });
      showToast('success', `បានប្រើគម្រូ "${tpl.name}" រួចរាល់!`);
    },
    [updateDesign, showToast]
  );

  const handleRandomize = useCallback(() => {
    const randomPreset = COVER_BG_PRESETS[Math.floor(Math.random() * COVER_BG_PRESETS.length)];
    const randomLayout = COVER_LAYOUT_OPTIONS[Math.floor(Math.random() * COVER_LAYOUT_OPTIONS.length)];
    const randomPattern = COVER_PATTERN_OPTIONS[Math.floor(Math.random() * COVER_PATTERN_OPTIONS.length)];
    updateDesign({
      bgMode: 'preset',
      presetId: randomPreset.id,
      layout: randomLayout.id,
      pattern: randomPattern.id,
    });
    showToast('info', `បានប្ដូរទៅស្ទីល "${randomPreset.kmName} · ${randomLayout.kmName}"`);
  }, [updateDesign, showToast]);

  const handleReset = useCallback(() => {
    setDesign({ ...DEFAULT_COVER_DESIGN });
    setBgImageDataUrl('');
    setAvatarDataUrl('');
    setActiveDbPresetId('');
    if (bgFileInputRef.current) bgFileInputRef.current.value = '';
    if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    showToast('info', 'បានកំណត់ការរចនាឡើងវិញទៅទម្រង់ដើម!');
  }, [showToast]);

  const handleUploadBgImage = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const compressed = await compressImageFileToDataUrl(file, 1440, 'image/jpeg', 0.85);
        setBgImageDataUrl(compressed);
        updateDesign({ bgMode: 'image' });
        showToast('success', 'បានបញ្ចូលរូបភាព Background រួចរាល់!');
      } catch {
        showToast('error', 'មិនអាចអានរូបភាព Background បានទេ');
      }
    },
    [updateDesign, showToast]
  );

  const handleUploadAvatar = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const compressed = await compressImageFileToDataUrl(file, 360, 'image/png', 0.92);
        setAvatarDataUrl(compressed);
        showToast('success', 'បានបញ្ចូល Logo អ្នកនិពន្ធដោយជោគជ័យ!');
      } catch {
        showToast('error', 'មិនអាចអានរូបភាព Logo បានទេ');
      }
    },
    [showToast]
  );

  const handleExportDownload = useCallback(
    async (format: 'png' | 'jpeg') => {
      if (isExporting) return;
      setIsExporting(true);
      try {
        const result = await exportCoverToBlob(
          design,
          { bgImage: bgImageEl, avatarImg: avatarImageEl },
          format,
          design.qualityMultiplier
        );
        const url = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        const safeCode = (design.levelCode || 'cover').toLowerCase().replace(/[^a-z0-9]/g, '') || 'cover';
        const ext = format === 'jpeg' ? 'jpg' : 'png';
        a.href = url;
        a.download = `cover-${safeCode}-x${design.qualityMultiplier}-${result.width}x${result.height}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast(
          'success',
          `បានទាញយក ${ext.toUpperCase()} (${result.width}×${result.height}px · x${design.qualityMultiplier}) ដោយជោគជ័យ!`
        );
      } catch (err) {
        console.error('Cover export failed:', err);
        showToast('error', 'មិនអាចទាញយករូបភាពបានទេ សូមសាកល្បងកម្រិតតូចជាងនេះបន្តិច');
      } finally {
        setIsExporting(false);
      }
    },
    [design, bgImageEl, avatarImageEl, isExporting, showToast]
  );

  const handleCopyImage = useCallback(async () => {
    if (isExporting) return;
    if (typeof navigator === 'undefined' || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
      showToast('error', 'Browser នេះមិនគាំទ្រការ Copy រូបភាពផ្ទាល់ទេ សូមចុចទាញយក PNG ជំនួស');
      return;
    }
    setIsExporting(true);
    try {
      const result = await exportCoverToBlob(
        design,
        { bgImage: bgImageEl, avatarImg: avatarImageEl },
        'png',
        Math.min(2, design.qualityMultiplier)
      );
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': result.blob })]);
      showToast('success', 'បាន Copy រូបភាពក្រប PNG ចូល Clipboard ហើយ!');
    } catch {
      showToast('error', 'មិនអាច Copy រូបភាពចូល Clipboard បានទេ');
    } finally {
      setIsExporting(false);
    }
  }, [design, bgImageEl, avatarImageEl, isExporting, showToast]);

  const handleSaveNewDbPreset = useCallback(async () => {
    const cleanName = presetNameInput.trim();
    if (!cleanName) {
      showToast('error', 'សូមបញ្ចូលឈ្មោះគម្រូមុនពេលរក្សាទុក');
      presetNameRef.current?.focus();
      return;
    }
    if (isSavingPreset) return;
    setIsSavingPreset(true);
    try {
      const now = Date.now();
      const thumb = generateCoverThumbnailDataUrl(design, {
        bgImage: bgImageEl,
        avatarImg: avatarImageEl,
      });
      const payload: Record<string, unknown> = {
        name: cleanName,
        design: sanitizeCoverDesignState(design),
        thumbnailDataUrl: thumb || null,
        avatarDataUrl: avatarDataUrl || null,
        bgImageDataUrl: design.bgMode === 'image' && bgImageDataUrl ? bgImageDataUrl : null,
        createdById: currentUserId || 'anonymous',
        createdByName: currentUserName || 'គ្រូបង្រៀន',
        createdAt: now,
        updatedAt: now,
      };
      const newId = await blogCoverPresetService.add(payload, undefined, {
        entityLabel: cleanName,
      });
      setActiveDbPresetId(newId);
      setPresetNameInput('');
      showToast('success', `បានរក្សាទុកគម្រូ "${cleanName}" ចូល DB រួចរាល់!`);
    } catch (err) {
      console.error('Failed saving cover preset:', err);
      showToast('error', 'មិនអាចរក្សាទុកគម្រូទៅ DB បានទេ សូមពិនិត្យការតភ្ជាប់');
    } finally {
      setIsSavingPreset(false);
    }
  }, [
    presetNameInput,
    isSavingPreset,
    design,
    bgImageEl,
    avatarImageEl,
    avatarDataUrl,
    bgImageDataUrl,
    currentUserId,
    currentUserName,
    showToast,
  ]);

  const handleUpdateActiveDbPreset = useCallback(async () => {
    if (!activeDbPreset || isSavingPreset) return;
    setIsSavingPreset(true);
    try {
      const thumb = generateCoverThumbnailDataUrl(design, {
        bgImage: bgImageEl,
        avatarImg: avatarImageEl,
      });
      await blogCoverPresetService.update(
        activeDbPreset.id,
        {
          design: sanitizeCoverDesignState(design),
          thumbnailDataUrl: thumb || null,
          avatarDataUrl: avatarDataUrl || null,
          bgImageDataUrl: design.bgMode === 'image' && bgImageDataUrl ? bgImageDataUrl : null,
          updatedAt: Date.now(),
        },
        { entityLabel: activeDbPreset.name }
      );
      showToast('success', `បានអាប់ដេតគម្រូ "${activeDbPreset.name}" ក្នុង DB រួចរាល់!`);
    } catch (err) {
      console.error('Failed updating cover preset:', err);
      showToast('error', 'មិនអាចអាប់ដេតគម្រូក្នុង DB បានទេ');
    } finally {
      setIsSavingPreset(false);
    }
  }, [
    activeDbPreset,
    isSavingPreset,
    design,
    bgImageEl,
    avatarImageEl,
    avatarDataUrl,
    bgImageDataUrl,
    showToast,
  ]);

  const handleApplySavedPreset = useCallback(
    (preset: SavedCoverPreset, styleOnly: boolean) => {
      if (styleOnly) {
        const patch = extractStyleOnlyPatch(preset.design);
        setDesign((prev) => sanitizeCoverDesignState({ ...prev, ...patch }));
        if (preset.design.bgMode === 'image' && preset.bgImageDataUrl) {
          setBgImageDataUrl(preset.bgImageDataUrl);
        }
        showToast('success', `បានយក Style ពីគម្រូ "${preset.name}"!`);
      } else {
        setDesign(sanitizeCoverDesignState(preset.design));
        setBgImageDataUrl(preset.bgImageDataUrl || '');
        setAvatarDataUrl(preset.avatarDataUrl || '');
        setActiveDbPresetId(preset.id);
        showToast('success', `បានផ្ទុកគម្រូ "${preset.name}"!`);
      }
    },
    [showToast]
  );

  const handleDeleteSavedPreset = useCallback(
    async (preset: SavedCoverPreset) => {
      const ok = await confirmDialog({
        title: 'លុបគម្រូ Cover?',
        message: `តើអ្នកពិតជាចង់លុបគម្រូ "${preset.name}" ចេញពី Database មែនទេ?`,
        confirmText: 'លុបគម្រូ',
        cancelText: 'បោះបង់',
        variant: 'danger',
      });
      if (!ok) return;
      try {
        await blogCoverPresetService.delete(preset.id, { entityLabel: preset.name });
        if (activeDbPresetId === preset.id) {
          setActiveDbPresetId('');
        }
        showToast('info', `បានលុបគម្រូ "${preset.name}" ហើយ`);
      } catch (err) {
        console.error('Failed deleting cover preset:', err);
        showToast('error', 'មិនអាចលុបគម្រូចេញពី DB បានទេ');
      }
    },
    [confirmDialog, activeDbPresetId, showToast]
  );

  const baseDims = COVER_RATIOS[design.ratio] || COVER_RATIOS.og;

  return (
    <div className="cover-studio-root page-container animate-fade-in">
      {/* Header */}
      <div className="cs-header glass-panel">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem', minWidth: 0 }}>
          <Link href="/dashboard/tools" className="cs-back-link">
            <AppIcon name="chevron-left" size={15} />
            <span>ត្រឡប់ទៅឧបករណ៍ (Tools)</span>
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <div className="cs-brand-icon">
              <AppIcon name="image" size={20} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.35rem', color: 'var(--text-primary)', lineHeight: 1.25 }}>
                កម្មវិធីបង្កើតក្រប Cover (Blog Cover Studio)
              </h1>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                រចនាក្របអត្ថបទ និងមេរៀនទំនើប • ៣៦ Background • ១២ ប្លង់ • រក្សាទុក DB • គុណភាព x1–x6
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={handleRandomize} className="btn btn-outline">
            <AppIcon name="refresh-cw" size={15} />
            <span style={{ marginLeft: '0.35rem' }}>ស្ទីលចៃដន្យ</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('presets');
              setTimeout(() => presetNameRef.current?.focus(), 80);
            }}
            className="btn btn-outline"
            style={{ borderColor: 'rgba(99, 102, 241, 0.45)', color: '#6366f1' }}
          >
            <AppIcon name="star" size={15} />
            <span style={{ marginLeft: '0.35rem' }}>រក្សាទុកគម្រូ DB</span>
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => handleExportDownload('png')}
            className="btn btn-primary"
          >
            <AppIcon name="download" size={15} />
            <span style={{ marginLeft: '0.38rem' }}>
              {isExporting ? 'កំពុងបង្កើតរូប...' : `ទាញយក PNG (x${design.qualityMultiplier})`}
            </span>
          </button>
        </div>
      </div>

      {/* Main Responsive Workspace Grid */}
      <div className="cover-studio-grid">
        {/* LEFT COLUMN (Controls Panel) */}
        <aside className="cs-sidebar glass-panel">
          <div className="cs-tabs">
            {(
              [
                { id: 'content', label: '✍️ ខ្លឹមសារ' },
                { id: 'background', label: '🌈 ផ្ទៃក្រោយ' },
                { id: 'style', label: '✨ ប្លង់ & អក្សរ' },
                { id: 'presets', label: `💾 គម្រូ DB (${savedPresets.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`cs-tab-btn ${activeTab === t.id ? 'is-active' : ''}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="cs-tab-body">
            {/* TAB 1: CONTENT */}
            {activeTab === 'content' && (
              <div className="cs-stack">
                {/* 9 Purpose-based Starter Templates */}
                <div className="cs-section-box cs-section-box--accent">
                  <div className="cs-row-between" style={{ marginBottom: '0.45rem' }}>
                    <span className="cs-label-caps">🎯 គម្រូខ្លឹមសារតាមគោលបំណង</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                      ចុចប្ដូរភ្លាមៗ
                    </span>
                  </div>
                  <div className="cs-grid-2">
                    {COVER_CONTENT_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyStarterTemplate(tpl)}
                        className="cs-chip-btn"
                        style={{ justifyContent: 'flex-start', padding: '0.45rem 0.6rem' }}
                      >
                        <span style={{ fontSize: '1rem', lineHeight: 1 }}>{tpl.emoji}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {tpl.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Title & Subtitle */}
                <div>
                  <div className="cs-row-between" style={{ marginBottom: '0.35rem' }}>
                    <label htmlFor="cs-title" className="cs-label-caps">
                      ចំណងជើងធំ (Main Title)
                    </label>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>គាំទ្រខ្មែរ & អង់គ្លេស</span>
                  </div>
                  <textarea
                    id="cs-title"
                    rows={3}
                    className="input-field"
                    value={design.title}
                    onChange={(e) => updateDesign({ title: e.target.value })}
                    placeholder="បញ្ចូលចំណងជើងក្រប..."
                    style={{ resize: 'vertical' }}
                  />
                </div>

                <div>
                  <label htmlFor="cs-subtitle" className="cs-label-caps" style={{ display: 'block', marginBottom: '0.35rem' }}>
                    ចំណងជើងរង / សេចក្ដីសង្ខេបខ្លី (Subtitle)
                  </label>
                  <input
                    id="cs-subtitle"
                    type="text"
                    className="input-field"
                    value={design.subtitle}
                    onChange={(e) => updateDesign({ subtitle: e.target.value })}
                    placeholder="បន្ថែមសេចក្ដីពន្យល់ខ្លីៗ (អាចទុកទំនេរបាន)"
                  />
                </div>

                {/* Level / Badge Box */}
                <div className="cs-section-box">
                  <div className="cs-row-between">
                    <span className="cs-label-caps">ស្លាកកម្រិត / ផ្លាកសម្គាល់ (Level / Badge)</span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={design.showLevel}
                        onChange={(e) => updateDesign({ showLevel: e.target.checked })}
                      />
                      <span>បង្ហាញ</span>
                    </label>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.6rem' }}>
                    {ENGLISH_LEVELS.map((lvl) => {
                      const active = design.levelCode === lvl.code;
                      return (
                        <button
                          key={lvl.code}
                          type="button"
                          onClick={() =>
                            updateDesign({
                              levelCode: lvl.code,
                              levelLabel: lvl.label,
                              levelColor: lvl.color,
                              showLevel: true,
                            })
                          }
                          className="cs-pill-select"
                          style={{
                            background: active ? lvl.color : 'var(--button-secondary-bg)',
                            color: active ? '#ffffff' : 'var(--text-primary)',
                            borderColor: active ? lvl.color : 'var(--border-color)',
                          }}
                        >
                          {lvl.code} · {lvl.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="cs-grid-2" style={{ marginTop: '0.7rem' }}>
                    <div>
                      <span className="cs-field-sub">ចំណងស្លាក (Header)</span>
                      <input
                        type="text"
                        className="input-field"
                        maxLength={24}
                        value={design.levelHeader}
                        onChange={(e) => updateDesign({ levelHeader: e.target.value })}
                      />
                    </div>
                    <div>
                      <span className="cs-field-sub">កូដ / លេខ (Code)</span>
                      <input
                        type="text"
                        className="input-field"
                        maxLength={12}
                        value={design.levelCode}
                        onChange={(e) => updateDesign({ levelCode: e.target.value })}
                      />
                    </div>
                    <div>
                      <span className="cs-field-sub">ឈ្មោះ (Label)</span>
                      <input
                        type="text"
                        className="input-field"
                        maxLength={28}
                        value={design.levelLabel}
                        onChange={(e) => updateDesign({ levelLabel: e.target.value })}
                      />
                    </div>
                    <div>
                      <span className="cs-field-sub">ពណ៌ស្លាក Accent</span>
                      <label className="cs-color-box">
                        <input
                          type="color"
                          value={design.levelColor}
                          onChange={(e) => updateDesign({ levelColor: e.target.value })}
                        />
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {design.levelColor}
                        </span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Other Info */}
                <div className="cs-grid-2">
                  <div>
                    <span className="cs-field-sub">ប្រភេទអត្ថបទ (Category)</span>
                    <input
                      type="text"
                      className="input-field"
                      value={design.category}
                      onChange={(e) => updateDesign({ category: e.target.value })}
                      placeholder="ឧ. SPEAKING TIPS"
                    />
                  </div>
                  <div>
                    <span className="cs-field-sub">ព័ត៌មានបន្ថែម (Extra Meta)</span>
                    <input
                      type="text"
                      className="input-field"
                      value={design.meta}
                      onChange={(e) => updateDesign({ meta: e.target.value })}
                      placeholder="ឧ. 5 min read"
                    />
                  </div>
                </div>

                <div>
                  <span className="cs-field-sub">អ្នកនិពន្ធ / សាលា / គេហទំព័រ (Author / Site)</span>
                  <input
                    type="text"
                    className="input-field"
                    value={design.author}
                    onChange={(e) => updateDesign({ author: e.target.value })}
                    placeholder="ឈ្មោះសាលា ឬអ្នកនិពន្ធ"
                  />
                </div>

                {/* Icon / Emoji + Toggle Front Icon */}
                <div className="cs-section-box">
                  <div className="cs-row-between" style={{ marginBottom: '0.45rem' }}>
                    <span className="cs-label-caps">រូបតំណាង (Emoji / Icon)</span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={design.showFrontIcon}
                        onChange={(e) => updateDesign({ showFrontIcon: e.target.checked })}
                      />
                      <span>បង្ហាញ Icon ខាងមុខ BG</span>
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      className="input-field"
                      maxLength={6}
                      value={design.icon}
                      onChange={(e) => updateDesign({ icon: e.target.value })}
                      style={{ width: '74px', textAlign: 'center' }}
                    />
                    <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', flex: 1 }}>
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => updateDesign({ icon: em })}
                          className={`cs-emoji-btn ${design.icon === em ? 'is-active' : ''}`}
                        >
                          {em}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => updateDesign({ icon: '' })}
                        className="cs-emoji-btn"
                        style={{ color: 'var(--danger-color, #ef4444)', fontSize: '0.72rem', padding: '0 0.5rem' }}
                      >
                        លុប
                      </button>
                    </div>
                  </div>
                </div>

                {/* Logo / Avatar Upload */}
                <div className="cs-section-box">
                  <span className="cs-label-caps" style={{ display: 'block', marginBottom: '0.45rem' }}>
                    បញ្ចូល Logo សាលា ឬរូបអ្នកនិពន្ធ (ស្រេចចិត្ត)
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {avatarDataUrl && (
                      <img
                        src={avatarDataUrl}
                        alt="Avatar Preview"
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: '2px solid var(--accent-primary)',
                        }}
                      />
                    )}
                    <label className="btn btn-outline" style={{ flex: 1, cursor: 'pointer' }}>
                      <AppIcon name="upload" size={15} />
                      <span style={{ marginLeft: '0.4rem' }}>
                        {avatarDataUrl ? 'ប្តូររូបភាព Logo' : 'ជ្រើសរើសរូបភាព Logo'}
                      </span>
                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadAvatar}
                        style={{ display: 'none' }}
                      />
                    </label>
                    {avatarDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarDataUrl('');
                          if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
                        }}
                        className="btn"
                        style={{ color: 'var(--danger-color, #ef4444)' }}
                      >
                        លុប
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: BACKGROUND */}
            {activeTab === 'background' && (
              <div className="cs-stack">
                {/* Custom Gradient Builder (Up to 3 Colors + Angles) */}
                <div className="cs-section-box">
                  <div className="cs-row-between" style={{ marginBottom: '0.55rem' }}>
                    <span className="cs-label-caps">លាយពណ៌ផ្ទាល់ខ្លួន (Custom Gradient)</span>
                    <button
                      type="button"
                      onClick={() => updateDesign({ bgMode: 'custom-gradient' })}
                      className="btn"
                      style={{
                        padding: '0.28rem 0.65rem',
                        fontSize: '0.76rem',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      ប្រើពណ៌លាយនេះ
                    </button>
                  </div>

                  <div className="cs-grid-2">
                    <label className="cs-color-box">
                      <input
                        type="color"
                        value={design.customColorStart}
                        onChange={(e) =>
                          updateDesign({ customColorStart: e.target.value, bgMode: 'custom-gradient' })
                        }
                      />
                      <div>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                          ពណ៌ទី ១ (ចាប់ផ្តើម)
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{design.customColorStart}</div>
                      </div>
                    </label>

                    <label className="cs-color-box">
                      <input
                        type="color"
                        value={design.customColorEnd}
                        onChange={(e) =>
                          updateDesign({ customColorEnd: e.target.value, bgMode: 'custom-gradient' })
                        }
                      />
                      <div>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                          ពណ៌ទី ២ (ចុងក្រោយ)
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{design.customColorEnd}</div>
                      </div>
                    </label>
                  </div>

                  <div className="cs-row-between" style={{ marginTop: '0.65rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={design.customUseMid}
                        onChange={(e) =>
                          updateDesign({ customUseMid: e.target.checked, bgMode: 'custom-gradient' })
                        }
                      />
                      <span>បន្ថែមពណ៌កណ្តាល (3-Color)</span>
                    </label>
                    {design.customUseMid && (
                      <label className="cs-color-box" style={{ padding: '0.25rem 0.55rem' }}>
                        <input
                          type="color"
                          value={design.customColorMid}
                          onChange={(e) =>
                            updateDesign({ customColorMid: e.target.value, bgMode: 'custom-gradient' })
                          }
                        />
                        <span style={{ fontSize: '0.75rem', fontWeight: 700 }}>{design.customColorMid}</span>
                      </label>
                    )}
                  </div>

                  {/* Gradient Angle Selector */}
                  <div style={{ marginTop: '0.75rem' }}>
                    <span className="cs-field-sub">ទិសដៅពណ៌ (Gradient Angle)</span>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {GRADIENT_ANGLES.map((ang) => (
                        <button
                          key={ang}
                          type="button"
                          onClick={() =>
                            updateDesign({ customGradientAngle: ang, bgMode: 'custom-gradient' })
                          }
                          className={`cs-pill-select ${
                            design.customGradientAngle === ang && design.bgMode === 'custom-gradient'
                              ? 'is-active'
                              : ''
                          }`}
                        >
                          {ang}°
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Text Theme */}
                  <div className="cs-row-between" style={{ marginTop: '0.75rem' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      ពណ៌អក្សរសម្រាប់ពណ៌លាយ
                    </span>
                    <div style={{ display: 'inline-flex', gap: '0.3rem' }}>
                      <button
                        type="button"
                        onClick={() => updateDesign({ customIsDark: true, bgMode: 'custom-gradient' })}
                        className={`cs-pill-select ${design.customIsDark ? 'is-active' : ''}`}
                      >
                        អក្សរស
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDesign({ customIsDark: false, bgMode: 'custom-gradient' })}
                        className={`cs-pill-select ${!design.customIsDark ? 'is-active' : ''}`}
                      >
                        អក្សរខ្មៅ
                      </button>
                    </div>
                  </div>
                </div>

                {/* Upload Custom BG Image + Overlay + Blur */}
                <div className="cs-section-box">
                  <span className="cs-label-caps" style={{ display: 'block', marginBottom: '0.5rem' }}>
                    បញ្ចូលរូបភាព Background ផ្ទាល់ខ្លួន
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {bgImageDataUrl && (
                      <img
                        src={bgImageDataUrl}
                        alt="BG Preview"
                        style={{
                          width: 56,
                          height: 36,
                          borderRadius: 8,
                          objectFit: 'cover',
                          border: '1px solid var(--border-color)',
                        }}
                      />
                    )}
                    <label className="btn btn-outline" style={{ flex: 1, cursor: 'pointer' }}>
                      <AppIcon name="image" size={15} />
                      <span style={{ marginLeft: '0.4rem' }}>
                        {bgImageDataUrl ? 'ប្តូររូបភាព Background' : 'ជ្រើសរើសរូបភាពពីម៉ាស៊ីន'}
                      </span>
                      <input
                        ref={bgFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadBgImage}
                        style={{ display: 'none' }}
                      />
                    </label>
                    {bgImageDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setBgImageDataUrl('');
                          if (bgFileInputRef.current) bgFileInputRef.current.value = '';
                          updateDesign({ bgMode: 'preset' });
                        }}
                        className="btn"
                        style={{ color: 'var(--danger-color, #ef4444)' }}
                      >
                        លុប
                      </button>
                    )}
                  </div>

                  <div style={{ marginTop: '0.75rem' }}>
                    <div className="cs-row-between" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                        កម្រិតស្រមោលលើរូបភាព (Overlay)
                      </span>
                      <strong style={{ color: 'var(--accent-primary)' }}>{design.bgOverlay}%</strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      value={design.bgOverlay}
                      onChange={(e) => updateDesign({ bgOverlay: Number(e.target.value) })}
                      style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                    />
                  </div>

                  <div style={{ marginTop: '0.6rem' }}>
                    <div className="cs-row-between" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                        ភាពព្រិលនៃរូបភាព BG (Blur)
                      </span>
                      <strong style={{ color: 'var(--accent-primary)' }}>{design.bgBlur}px</strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={16}
                      value={design.bgBlur}
                      onChange={(e) => updateDesign({ bgBlur: Number(e.target.value) })}
                      style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                    />
                  </div>
                </div>

                {/* Pattern Overlay (12 patterns) */}
                <div>
                  <span className="cs-label-caps" style={{ display: 'block', marginBottom: '0.5rem' }}>
                    លំនាំតុបតែងផ្ទៃខាងក្រោយ (១២ ប្រភេទ)
                  </span>
                  <div className="cs-grid-3">
                    {COVER_PATTERN_OPTIONS.map((pat) => (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() => updateDesign({ pattern: pat.id })}
                        className={`cs-chip-btn ${design.pattern === pat.id ? 'is-active' : ''}`}
                      >
                        {pat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LAYOUT & TYPOGRAPHY */}
            {activeTab === 'style' && (
              <div className="cs-stack">
                {/* 12 Cover Layouts */}
                <div>
                  <span className="cs-label-caps" style={{ display: 'block', marginBottom: '0.5rem' }}>
                    ទម្រង់ប្លង់ក្រប (១២ ម៉ូដ)
                  </span>
                  <div className="cs-grid-2">
                    {COVER_LAYOUT_OPTIONS.map((lay) => {
                      const active = design.layout === lay.id;
                      return (
                        <button
                          key={lay.id}
                          type="button"
                          onClick={() => updateDesign({ layout: lay.id })}
                          className={`cs-layout-btn ${active ? 'is-active' : ''}`}
                          title={lay.description}
                        >
                          {renderLayoutMiniPreview(lay.id)}
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                            {lay.kmName}
                          </div>
                          <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                            {lay.enName}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Font Selector */}
                <div>
                  <label htmlFor="cs-font" className="cs-label-caps" style={{ display: 'block', marginBottom: '0.35rem' }}>
                    ពុម្ពអក្សរ (Font Style — ៨ ម៉ូដ)
                  </label>
                  <select
                    id="cs-font"
                    className="input-field"
                    value={design.fontFamily}
                    onChange={(e) => updateDesign({ fontFamily: e.target.value })}
                  >
                    {COVER_FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Title & Subtitle Size Sliders */}
                <div className="cs-section-box">
                  <div>
                    <div className="cs-row-between" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>
                      <span className="cs-label-caps">ទំហំអក្សរចំណងជើង</span>
                      <strong style={{ color: 'var(--accent-primary)' }}>{design.titleSize}px</strong>
                    </div>
                    <input
                      type="range"
                      min={36}
                      max={96}
                      value={design.titleSize}
                      onChange={(e) => updateDesign({ titleSize: Number(e.target.value) })}
                      style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                    />
                  </div>

                  <div style={{ marginTop: '0.75rem' }}>
                    <div className="cs-row-between" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>
                      <span className="cs-label-caps">ទំហំអក្សរចំណងជើងរង</span>
                      <strong style={{ color: 'var(--accent-primary)' }}>{design.subtitleSize}px</strong>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={36}
                      value={design.subtitleSize}
                      onChange={(e) => updateDesign({ subtitleSize: Number(e.target.value) })}
                      style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                    />
                  </div>
                </div>

                {/* Inner Frame & Right Level Card Toggles */}
                <label className="cs-toggle-card">
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      ស៊ុមតុបតែងខាងក្នុង (Inner Frame)
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                      បន្ថែមខ្សែស៊ុមស្ដើងជុំវិញក្រប (ឆ្វេង កណ្តាល កាត ទស្សនាវដ្ដី)
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={design.showFrame}
                    onChange={(e) => updateDesign({ showFrame: e.target.checked })}
                  />
                </label>

                <label className="cs-toggle-card">
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      កាតកម្រិតធំខាងស្តាំ (Level Hero Card)
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                      បង្ហាញកាត Level លេចធ្លោសម្រាប់ប្លង់ឆ្វេងទំនើប
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={design.showHeroCard}
                    onChange={(e) => updateDesign({ showHeroCard: e.target.checked })}
                  />
                </label>
              </div>
            )}

            {/* TAB 4: DB PRESETS MANAGER */}
            {activeTab === 'presets' && (
              <div className="cs-stack">
                <div className="cs-section-box cs-section-box--accent">
                  <span className="cs-label-caps" style={{ display: 'block', marginBottom: '0.45rem' }}>
                    💾 រក្សាទុកគម្រូបច្ចុប្បន្នចូល Database
                  </span>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <input
                      ref={presetNameRef}
                      type="text"
                      className="input-field"
                      value={presetNameInput}
                      onChange={(e) => setPresetNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveNewDbPreset();
                      }}
                      placeholder="ដាក់ឈ្មោះគម្រូ (ឧ. មេរៀនសាលា ខៀវ-មាស)..."
                      style={{ flex: 1, minWidth: '180px' }}
                    />
                    <button
                      type="button"
                      disabled={isSavingPreset}
                      onClick={handleSaveNewDbPreset}
                      className="btn btn-primary"
                    >
                      {isSavingPreset ? 'កំពុងរក្សាទុក...' : '+ រក្សាទុកថ្មី'}
                    </button>
                  </div>
                  {activeDbPreset && (
                    <div
                      style={{
                        marginTop: '0.6rem',
                        paddingTop: '0.55rem',
                        borderTop: '1px dashed var(--border-color)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        កំពុងប្រើគម្រូ៖ <strong style={{ color: 'var(--text-primary)' }}>{activeDbPreset.name}</strong>
                      </span>
                      <button
                        type="button"
                        disabled={isSavingPreset}
                        onClick={handleUpdateActiveDbPreset}
                        className="btn btn-outline"
                        style={{ padding: '0.32rem 0.65rem', fontSize: '0.78rem' }}
                      >
                        អាប់ដេតគម្រូនេះ
                      </button>
                    </div>
                  )}
                </div>

                {/* Filter Saved DB Presets */}
                <div style={{ position: 'relative' }}>
                  <input
                    type="search"
                    className="input-field"
                    value={presetSearch}
                    onChange={(e) => setPresetSearch(e.target.value)}
                    placeholder="ស្វែងរកគម្រូក្នុង Database..."
                  />
                </div>

                {/* Preset List */}
                {!presetsLoaded && savedPresets.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                    កំពុងទាញយកគម្រូពី Database...
                  </div>
                ) : filteredSavedPresets.length === 0 ? (
                  <div
                    className="cs-section-box"
                    style={{ textAlign: 'center', padding: '1.6rem 1rem', color: 'var(--text-secondary)' }}
                  >
                    <div style={{ fontSize: '1.4rem', marginBottom: '0.35rem' }}>🗂️</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      មិនទាន់មានគម្រូក្នុង Database នៅឡើយទេ
                    </div>
                    <div style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
                      សូមរចនា Background ឬប្លង់ដែលអ្នកពេញចិត្ត រួចដាក់ឈ្មោះចុច "+ រក្សាទុកថ្មី" ខាងលើ!
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '480px', overflowY: 'auto', paddingRight: '2px' }}>
                    {filteredSavedPresets.map((preset) => {
                      const isCurrent = preset.id === activeDbPresetId;
                      return (
                        <div
                          key={preset.id}
                          className={`cs-preset-card ${isCurrent ? 'is-active' : ''}`}
                        >
                          <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center' }}>
                            {preset.thumbnailDataUrl ? (
                              <img
                                src={preset.thumbnailDataUrl}
                                alt={preset.name}
                                style={{
                                  width: 84,
                                  height: 46,
                                  borderRadius: 8,
                                  objectFit: 'cover',
                                  border: '1px solid var(--border-color)',
                                  flexShrink: 0,
                                }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: 84,
                                  height: 46,
                                  borderRadius: 8,
                                  background: 'var(--accent-gradient)',
                                  flexShrink: 0,
                                }}
                              />
                            )}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div
                                style={{
                                  fontSize: '0.88rem',
                                  fontWeight: 800,
                                  color: 'var(--text-primary)',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {preset.name}
                              </div>
                              <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginTop: '0.2rem' }}>
                                <span className="cs-meta-tag">{preset.design.layout}</span>
                                <span className="cs-meta-tag">{preset.design.ratio}</span>
                                <span className="cs-meta-tag">x{preset.design.qualityMultiplier}</span>
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '0.38rem', flexWrap: 'wrap', marginTop: '0.55rem' }}>
                            <button
                              type="button"
                              onClick={() => handleApplySavedPreset(preset, false)}
                              className="btn btn-primary"
                              style={{ flex: 1, padding: '0.35rem 0.55rem', fontSize: '0.76rem' }}
                            >
                              ផ្ទុកទាំងអស់
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplySavedPreset(preset, true)}
                              className="btn btn-outline"
                              style={{ flex: 1, padding: '0.35rem 0.55rem', fontSize: '0.76rem' }}
                              title="យកតែផ្ទៃខាងក្រោយ ប្លង់ ពណ៌ និងអក្សរ ដោយរក្សាអត្ថបទបច្ចុប្បន្ន"
                            >
                              យកតែ Style
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedPreset(preset)}
                              className="btn"
                              style={{
                                padding: '0.35rem 0.55rem',
                                fontSize: '0.76rem',
                                color: 'var(--danger-color, #ef4444)',
                              }}
                              title="លុបគម្រូ"
                            >
                              <AppIcon name="trash" size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN (Sticky Live Preview + Quality Selector + 36 Quick BG Presets) */}
        <section className="cs-preview-col">
          <div className="glass-panel" style={{ padding: '1.15rem' }}>
            {/* Preview Top Bar & 6 Aspect Ratios */}
            <div className="cs-row-between" style={{ gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: '#10b981',
                    boxShadow: '0 0 8px rgba(16, 185, 129, 0.7)',
                  }}
                />
                <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  មើលគម្រូផ្ទាល់ (Live Preview)
                </span>
              </div>

              <div className="cs-ratio-bar">
                {(Object.keys(COVER_RATIOS) as CoverAspectRatioKey[]).map((rKey) => {
                  const active = design.ratio === rKey;
                  return (
                    <button
                      key={rKey}
                      type="button"
                      onClick={() => updateDesign({ ratio: rKey })}
                      className={`cs-pill-select ${active ? 'is-active' : ''}`}
                    >
                      {COVER_RATIOS[rKey].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Canvas Stage */}
            <div className="cs-canvas-stage">
              <canvas
                ref={canvasRef}
                aria-label="Blog Cover Live Preview"
                style={{
                  maxWidth: '100%',
                  maxHeight: '58vh',
                  width: 'auto',
                  height: 'auto',
                  aspectRatio: `${baseDims.width} / ${baseDims.height}`,
                  borderRadius: '14px',
                  boxShadow: '0 18px 36px rgba(0, 0, 0, 0.22)',
                  display: 'block',
                }}
              />
            </div>

            {/* Picture Quality Selector (x1 .. x6) */}
            <div className="cs-quality-bar">
              <div className="cs-row-between" style={{ marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  កម្រិតគុណភាពរូបភាព (Picture Quality)
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  {design.qualityMultiplier >= 4 && (
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        padding: '0.14rem 0.45rem',
                        borderRadius: '999px',
                        background: 'rgba(16, 185, 129, 0.16)',
                        color: '#10b981',
                      }}
                    >
                      Ultra HD
                    </span>
                  )}
                  <span
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      padding: '0.18rem 0.58rem',
                      borderRadius: '999px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    {exportDims.width} × {exportDims.height} px
                  </span>
                </div>
              </div>

              <div className="cs-quality-grid">
                {COVER_QUALITY_MULTIPLIERS.map((mult) => {
                  const active = design.qualityMultiplier === mult;
                  return (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => updateDesign({ qualityMultiplier: mult })}
                      className={`cs-quality-btn ${active ? 'is-active' : ''}`}
                    >
                      x{mult}
                    </button>
                  );
                })}
              </div>

              {exportDims.wasCapped && (
                <div style={{ marginTop: '0.35rem', fontSize: '0.74rem', color: 'var(--warning)' }}>
                  ទំហំត្រូវបានកំណត់ត្រឹមអតិបរមាសុវត្ថិភាព ({exportDims.width} × {exportDims.height}px) ដើម្បីការពារ Browser កុំឱ្យគាំង។
                </div>
              )}
            </div>

            {/* Export & Reset Bar */}
            <div className="cs-export-bar">
              <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                ទំហំដើម៖ {baseDims.label}
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportDownload('png')}
                  className="btn btn-primary"
                >
                  ទាញយក PNG (x{design.qualityMultiplier})
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportDownload('jpeg')}
                  className="btn btn-outline"
                >
                  ទាញយក JPG (x{design.qualityMultiplier})
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleCopyImage}
                  className="btn btn-outline"
                >
                  <AppIcon name="copy" size={14} />
                  <span style={{ marginLeft: '0.35rem' }}>Copy រូបភាព</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn"
                  style={{ color: 'var(--danger-color, #ef4444)' }}
                >
                  កំណត់ឡើងវិញ
                </button>
              </div>
            </div>
          </div>

          {/* 36 Curated Backgrounds Strip */}
          <div className="glass-panel" style={{ padding: '1.05rem' }}>
            <div className="cs-row-between" style={{ flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                🎨 គម្រូ Background ស្អាតៗ ({COVER_BG_PRESETS.length} ម៉ូដ)
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <div className="cs-filter-group">
                  {(
                    [
                      { id: 'all', label: `ទាំងអស់ (${COVER_BG_PRESETS.length})` },
                      { id: 'dark', label: 'ងងឹត' },
                      { id: 'light', label: 'ភ្លឺ' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPresetFilter(f.id)}
                      className={`cs-pill-select ${presetFilter === f.id ? 'is-active' : ''}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '0.22rem 0.65rem',
                    borderRadius: '999px',
                    background: 'var(--bg-secondary)',
                    color: 'var(--accent-primary)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  {activePresetMeta}
                </span>
              </div>
            </div>

            <div className="cs-swatch-grid">
              {filteredBgPresets.map((preset) => {
                const isActive = design.bgMode === 'preset' && design.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => updateDesign({ bgMode: 'preset', presetId: preset.id })}
                    className={`cs-swatch-btn ${isActive ? 'is-active' : ''}`}
                    style={{
                      background: `linear-gradient(135deg, ${preset.colors.join(', ')})`,
                    }}
                    title={`${preset.kmName} (${preset.name})`}
                  >
                    <span
                      style={{
                        fontSize: '0.67rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.38rem',
                        borderRadius: '6px',
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        background: preset.isDark ? 'rgba(0,0,0,0.48)' : 'rgba(255,255,255,0.85)',
                        color: preset.isDark ? '#ffffff' : '#0f172a',
                      }}
                    >
                      {preset.kmName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Floating Non-Intrusive Toast */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '1.25rem',
            right: '1.25rem',
            zIndex: 1200,
            padding: '0.7rem 1.05rem',
            borderRadius: '12px',
            background:
              toastMsg.type === 'error'
                ? '#dc2626'
                : toastMsg.type === 'info'
                  ? '#1e293b'
                  : '#059669',
            color: '#ffffff',
            fontSize: '0.86rem',
            fontWeight: 700,
            boxShadow: '0 10px 28px rgba(0,0,0,0.28)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          <span>{toastMsg.type === 'error' ? '⚠️' : '✅'}</span>
          <span>{toastMsg.text}</span>
        </div>
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: `
            .cover-studio-root {
              display: flex;
              flex-direction: column;
              gap: 1.15rem;
              padding-bottom: 2.5rem;
            }
            .cs-header {
              padding: 1rem 1.25rem;
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 1rem;
              flex-wrap: wrap;
            }
            .cs-back-link {
              display: inline-flex;
              align-items: center;
              gap: 0.25rem;
              font-size: 0.8rem;
              font-weight: 700;
              color: var(--accent-primary);
              text-decoration: none;
              width: fit-content;
            }
            .cs-brand-icon {
              width: 40px;
              height: 40px;
              border-radius: 12px;
              background: var(--accent-gradient);
              color: #ffffff;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              flex-shrink: 0;
              box-shadow: 0 4px 12px var(--primary-shadow, rgba(79,70,229,0.28));
            }
            .cover-studio-grid {
              display: grid;
              grid-template-columns: minmax(340px, 440px) minmax(0, 1fr);
              gap: 1.15rem;
              align-items: start;
            }
            .cs-preview-col {
              display: flex;
              flex-direction: column;
              gap: 1.1rem;
              position: sticky;
              top: 1rem;
            }
            @media (max-width: 1080px) {
              .cover-studio-grid {
                grid-template-columns: minmax(0, 1fr);
              }
              .cs-preview-col {
                order: -1;
                position: static;
              }
            }
            .cs-sidebar {
              overflow: hidden;
            }
            .cs-tabs {
              display: grid;
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 0.3rem;
              padding: 0.45rem;
              background: var(--bg-secondary);
              border-bottom: 1px solid var(--border-color);
            }
            .cs-tab-btn {
              padding: 0.52rem 0.35rem;
              border-radius: 10px;
              border: 1px solid transparent;
              background: transparent;
              color: var(--text-secondary);
              font-size: 0.78rem;
              font-weight: 700;
              cursor: pointer;
              transition: all 0.16s ease;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .cs-tab-btn.is-active {
              background: var(--panel-bg);
              color: var(--accent-primary);
              border-color: var(--border-color);
              box-shadow: var(--shadow-sm);
            }
            .cs-tab-body {
              padding: 1rem;
            }
            .cs-stack {
              display: flex;
              flex-direction: column;
              gap: 0.95rem;
            }
            .cs-section-box {
              padding: 0.8rem;
              border-radius: 12px;
              background: var(--bg-secondary);
              border: 1px solid var(--border-color);
            }
            .cs-section-box--accent {
              background: color-mix(in srgb, var(--accent-primary) 7%, var(--bg-secondary));
              border-color: color-mix(in srgb, var(--accent-primary) 26%, var(--border-color));
            }
            .cs-label-caps {
              font-size: 0.74rem;
              font-weight: 800;
              color: var(--text-secondary);
              letter-spacing: 0.02em;
            }
            .cs-field-sub {
              display: block;
              font-size: 0.74rem;
              font-weight: 600;
              color: var(--text-secondary);
              margin-bottom: 0.25rem;
            }
            .cs-row-between {
              display: flex;
              align-items: center;
              justify-content: space-between;
            }
            .cs-grid-2 {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 0.5rem;
            }
            .cs-grid-3 {
              display: grid;
              grid-template-columns: repeat(3, minmax(0, 1fr));
              gap: 0.42rem;
            }
            @media (max-width: 480px) {
              .cs-grid-3 {
                grid-template-columns: repeat(2, minmax(0, 1fr));
              }
            }
            .cs-chip-btn {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 0.4rem;
              padding: 0.45rem 0.5rem;
              border-radius: 10px;
              border: 1px solid var(--border-color);
              background: var(--button-secondary-bg);
              color: var(--button-secondary-text);
              font-size: 0.75rem;
              font-weight: 700;
              cursor: pointer;
              transition: all 0.15s ease;
            }
            .cs-chip-btn:hover {
              border-color: var(--accent-primary);
            }
            .cs-chip-btn.is-active {
              border-color: var(--accent-primary);
              background: color-mix(in srgb, var(--accent-primary) 16%, var(--button-secondary-bg));
              color: var(--accent-primary);
            }
            .cs-pill-select {
              padding: 0.28rem 0.6rem;
              border-radius: 8px;
              border: 1px solid var(--border-color);
              background: var(--button-secondary-bg);
              color: var(--button-secondary-text);
              font-size: 0.74rem;
              font-weight: 700;
              cursor: pointer;
              transition: all 0.15s ease;
            }
            .cs-pill-select.is-active {
              background: var(--accent-primary);
              border-color: var(--accent-primary);
              color: #ffffff;
            }
            .cs-ratio-bar,
            .cs-filter-group {
              display: flex;
              flex-wrap: wrap;
              gap: 0.3rem;
            }
            .cs-color-box {
              display: flex;
              align-items: center;
              gap: 0.5rem;
              padding: 0.42rem 0.55rem;
              border-radius: 10px;
              border: 1px solid var(--border-color);
              background: var(--panel-bg);
              cursor: pointer;
            }
            .cs-color-box input[type="color"] {
              width: 30px;
              height: 30px;
              border: none;
              border-radius: 6px;
              background: transparent;
              cursor: pointer;
              padding: 0;
            }
            .cs-emoji-btn {
              height: 36px;
              min-width: 36px;
              padding: 0 0.35rem;
              border-radius: 9px;
              border: 1px solid var(--border-color);
              background: var(--button-secondary-bg);
              font-size: 1rem;
              cursor: pointer;
            }
            .cs-emoji-btn.is-active {
              border-color: var(--accent-primary);
              background: color-mix(in srgb, var(--accent-primary) 18%, var(--button-secondary-bg));
            }
            .cs-layout-btn {
              padding: 0.5rem;
              border-radius: 12px;
              border: 1.5px solid var(--border-color);
              background: var(--panel-bg);
              cursor: pointer;
              text-align: center;
              display: flex;
              flex-direction: column;
              gap: 0.22rem;
              transition: all 0.15s ease;
            }
            .cs-layout-btn.is-active {
              border-color: var(--accent-primary);
              background: color-mix(in srgb, var(--accent-primary) 12%, var(--panel-bg));
            }
            .cs-mini-box {
              width: 100%;
              height: 34px;
              border-radius: 7px;
              background: var(--bg-secondary);
              border: 1px solid var(--border-color);
              display: flex;
              margin-bottom: 0.22rem;
            }
            .cs-toggle-card {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 0.75rem;
              padding: 0.72rem 0.85rem;
              border-radius: 12px;
              background: var(--bg-secondary);
              border: 1px solid var(--border-color);
              cursor: pointer;
            }
            .cs-canvas-stage {
              width: 100%;
              padding: 0.85rem;
              border-radius: 14px;
              border: 1px dashed var(--border-color);
              background: var(--bg-secondary);
              display: flex;
              align-items: center;
              justify-content: center;
              overflow: hidden;
            }
            .cs-quality-bar {
              margin-top: 0.9rem;
              padding: 0.78rem 0.9rem;
              border-radius: 12px;
              background: var(--bg-secondary);
              border: 1px solid var(--border-color);
            }
            .cs-quality-grid {
              display: grid;
              grid-template-columns: repeat(6, minmax(0, 1fr));
              gap: 0.4rem;
            }
            .cs-quality-btn {
              padding: 0.46rem 0.25rem;
              border-radius: 10px;
              border: 1.5px solid var(--border-color);
              background: var(--panel-bg);
              color: var(--text-primary);
              font-size: 0.84rem;
              font-weight: 800;
              cursor: pointer;
              transition: all 0.15s ease;
            }
            .cs-quality-btn.is-active {
              border-color: var(--accent-primary);
              background: var(--accent-primary);
              color: #ffffff;
            }
            .cs-export-bar {
              margin-top: 0.85rem;
              padding-top: 0.85rem;
              border-top: 1px solid var(--border-color);
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 0.75rem;
              flex-wrap: wrap;
            }
            .cs-swatch-grid {
              display: grid;
              grid-template-columns: repeat(auto-fill, minmax(106px, 1fr));
              gap: 0.5rem;
              max-height: 245px;
              overflow-y: auto;
              padding-right: 4px;
            }
            .cs-swatch-btn {
              height: 54px;
              border-radius: 11px;
              border: 2px solid var(--border-color);
              padding: 0.35rem;
              display: flex;
              align-items: flex-end;
              cursor: pointer;
              transition: transform 0.15s ease, border-color 0.15s ease;
            }
            .cs-swatch-btn:hover {
              transform: translateY(-1px);
              border-color: var(--accent-primary);
            }
            .cs-swatch-btn.is-active {
              border-color: var(--accent-primary);
              box-shadow: 0 0 0 2px var(--input-focus-ring);
            }
            .cs-preset-card {
              padding: 0.72rem;
              border-radius: 12px;
              border: 1.5px solid var(--border-color);
              background: var(--panel-bg);
            }
            .cs-preset-card.is-active {
              border-color: var(--accent-primary);
              background: color-mix(in srgb, var(--accent-primary) 7%, var(--panel-bg));
            }
            .cs-meta-tag {
              font-size: 0.68rem;
              font-weight: 700;
              padding: 0.1rem 0.42rem;
              border-radius: 6px;
              background: var(--bg-secondary);
              border: 1px solid var(--border-color);
              color: var(--text-secondary);
            }
          `,
        }}
      />
    </div>
  );
}
