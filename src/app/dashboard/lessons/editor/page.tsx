"use client";

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  settingsService,
  lessonService,
  methodologyService,
  standalonePrintService,
  loadPostPrintData,
  savePostPrintData,
  savePostPrintPresetsOnly,
  deletePostPrintData,
} from '@/services/db';
import ImageUploadBox from '@/components/ImageUploadBox';
import AdvancedEditor, { AdvancedEditorTab } from '@/components/AdvancedEditor';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { AppIcon } from '@/components/AppIcons';
import {
  GoogleDocDisplayMode,
  LessonPrintPage,
  LessonPrintPreset,
  PostAttachedFile,
  PostGoogleDocAttachment,
  PostPdfAttachment,
  buildPdfViewProxyUrl,
  createDefaultPrintPage,
  generatePostGoogleDocId,
  generatePostPdfId,
  groupPrintPagesIntoDocuments,
  isGoogleDocUrl,
  normalizePostAttachedFiles,
  normalizePostGoogleDocs,
  normalizePostPdfFiles,
  normalizePrintPagesList,
  normalizePrintPresetsList,
  parseGoogleDocUrl,
  resolveGoogleDocAttachmentUrls,
  serializePostAttachedFilesForDb,
  serializePostGoogleDocsForDb,
  serializePostPdfFilesForDb,
  serializePrintPagesForDb,
  serializePrintPresetsForDb,
  stripUndefinedDeep,
} from '@/components/print-doc/printDocTypes';
import { isPostAttachmentR2Key } from '@/utils/postAttachments';
import {
  buildTeacherSafeMergedPrintPages,
  canAddPrintPageToPost,
  canEditPostContent,
  stampPrintPageOwner,
} from '@/components/print-doc/printDocPermissions';
import PostGoogleDocViewer from '@/components/print-doc/PostGoogleDocViewer';
import { generateStandalonePrintCode } from '@/components/print-doc/printPostsModel';
import { useBackClose } from '@/utils/useBackClose';

type PostCategory = 'lessons' | 'methodologies' | 'standalonePrints';

function generatePostCode(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

function getSafeReturnPath(raw: string | null): string {
  if (raw && raw.startsWith('/dashboard/')) return raw;
  return '/dashboard/lessons';
}

function LessonEditorPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const editingIdParam = searchParams.get('id');
  const collectionParam = searchParams.get('collection');
  const categoryParam = searchParams.get('category');
  const tabParam = searchParams.get('tab');
  const modeParam = searchParams.get('mode');
  const importTextParam = searchParams.get('importText');
  const returnTo = getSafeReturnPath(searchParams.get('returnTo'));
  const isStandaloneParam =
    collectionParam === 'standalonePrints' || categoryParam === 'standalonePrints';

  const isEditMode = Boolean(editingIdParam);

  // User identity
  const [role, setRole] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [userId, setUserId] = useState('');

  // Loading / saving states
  const [loadingPost, setLoadingPost] = useState<boolean>(isEditMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Tags & settings
  const [availableTags, setAvailableTags] = useState<any[]>([]);
  const [tagGroups, setTagGroups] = useState<any[]>([]);

  // Post fields
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [embeddedCodes, setEmbeddedCodes] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [postCodeField, setPostCodeField] = useState(() =>
    isEditMode ? '' : isStandaloneParam ? generateStandalonePrintCode() : generatePostCode()
  );
  const [postCategory, setPostCategory] = useState<PostCategory>(
    isStandaloneParam
      ? 'standalonePrints'
      : categoryParam === 'methodologies' || collectionParam === 'methodologies'
      ? 'methodologies'
      : 'lessons'
  );
  const [editingOriginalCollection, setEditingOriginalCollection] = useState<PostCategory>(
    isStandaloneParam
      ? 'standalonePrints'
      : collectionParam === 'methodologies'
      ? 'methodologies'
      : 'lessons'
  );
  const isStandalonePrint =
    isStandaloneParam || editingOriginalCollection === 'standalonePrints';
  const [editingPostLikes, setEditingPostLikes] = useState<string[]>([]);
  const [editingPostViews, setEditingPostViews] = useState<number>(0);
  const [editingPostAuthor, setEditingPostAuthor] = useState<string>('');
  const [editingPostAuthorId, setEditingPostAuthorId] = useState<string>('');
  const [editorMode, setEditorMode] = useState<'word' | 'html'>('word');
  const [editorTab, setEditorTab] = useState<AdvancedEditorTab>(
    isStandaloneParam || modeParam === 'addPrintPage'
      ? 'print'
      : tabParam === 'print' ||
        tabParam === 'html' ||
        tabParam === 'word' ||
        tabParam === 'files'
      ? (tabParam as AdvancedEditorTab)
      : 'word'
  );
  const [printPages, setPrintPages] = useState<LessonPrintPage[]>([]);
  const originalPrintPagesRef = useRef<LessonPrintPage[]>([]);
  const [printPresets, setPrintPresets] = useState<LessonPrintPreset[]>([]);
  const [attachedFiles, setAttachedFiles] = useState<PostAttachedFile[]>([]);
  const pendingDeleteR2KeysRef = useRef<Set<string>>(new Set());
  const [pdfFiles, setPdfFiles] = useState<PostPdfAttachment[]>([]);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [pdfUrlInput, setPdfUrlInput] = useState('');
  const [pdfNameInput, setPdfNameInput] = useState('');
  const [googleDocs, setGoogleDocs] = useState<PostGoogleDocAttachment[]>([]);
  const [googleDocUrlInput, setGoogleDocUrlInput] = useState('');
  const [googleDocNameInput, setGoogleDocNameInput] = useState('');
  const [googleDocModeInput, setGoogleDocModeInput] = useState<GoogleDocDisplayMode>('preview');
  const [previewGoogleDocId, setPreviewGoogleDocId] = useState<string | null>(null);

  useBackClose(Boolean(previewGoogleDocId), () => setPreviewGoogleDocId(null), 'lesson-editor:google-doc-preview');
  const [coverPhotoField, setCoverPhotoField] = useState('');
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isUploadSuccess, setIsUploadSuccess] = useState(false);

  // Collapsible option toggles for spacious mobile & desktop editing
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [showMetaSection, setShowMetaSection] = useState<boolean>(!isEditMode);
  const [showCoverSection, setShowCoverSection] = useState<boolean>(false);
  const [showGoogleDocsSection, setShowGoogleDocsSection] = useState<boolean>(false);
  const [showPdfSection, setShowPdfSection] = useState<boolean>(false);
  const [showTagsSection, setShowTagsSection] = useState<boolean>(false);

  const getService = (collName: PostCategory) =>
    collName === 'standalonePrints'
      ? standalonePrintService
      : collName === 'lessons'
      ? lessonService
      : methodologyService;

  // Responsive initial collapse: keep secondary options collapsed on mobile screens
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setShowMetaSection(false);
      setShowCoverSection(false);
      setShowTagsSection(false);
    }
  }, []);

  // Load user & global tags
  useEffect(() => {
    setRole(localStorage.getItem('userRole') || '');
    setAuthorName(localStorage.getItem('userName') || 'Admin');
    setUserId(localStorage.getItem('userId') || '');

    const unsubSettings = settingsService.subscribeOne('global', (data) => {
      if (data) {
        if (data.appTags) setAvailableTags(data.appTags);
        if (data.appTagGroups) setTagGroups(data.appTagGroups);
      }
    });

    return () => {
      unsubSettings();
    };
  }, []);

  // Load existing post when editing
  useEffect(() => {
    if (!editingIdParam) {
      setLoadingPost(false);
      return;
    }

    let cancelled = false;
    const fetchPost = async () => {
      setLoadingPost(true);
      setLoadError(null);
      try {
        let found: any = null;
        let foundColl: PostCategory =
          collectionParam === 'standalonePrints'
            ? 'standalonePrints'
            : collectionParam === 'methodologies'
            ? 'methodologies'
            : 'lessons';

        if (foundColl === 'standalonePrints') {
          found = await standalonePrintService.getById(editingIdParam);
        } else {
          const fallbackColl: PostCategory =
            foundColl === 'lessons' ? 'methodologies' : 'lessons';
          found = await getService(foundColl).getById(editingIdParam);
          if (!found) {
            found = await getService(fallbackColl).getById(editingIdParam);
            foundColl = fallbackColl;
          }
        }

        if (cancelled) return;

        if (!found) {
          setLoadError('រកមិនឃើញអត្ថបទដែលត្រូវកែប្រែទេ។');
          return;
        }

        const loadedPrintData = await loadPostPrintData(foundColl, editingIdParam, found, {
          forceRefresh: true,
        });
        if (cancelled) return;

        const normalizedPrint = loadedPrintData.pages;
        const strippedContent = (found.content || '').replace(/<[^>]+>/g, '').trim();
        const savedMode: 'word' | 'html' = found.editorMode === 'html' ? 'html' : 'word';

        setTitle(found.title || '');
        setContent(found.content || '');
        setEmbeddedCodes(found.embeddedCodes || []);
        setSelectedTags(found.tags || []);
        setPostCodeField(found.postCode || '');
        setPostCategory(foundColl);
        setEditingOriginalCollection(foundColl);
        setEditingPostLikes(found.likes || []);
        setEditingPostViews(found.views || 0);
        setEditingPostAuthor(found.author || '');
        setEditingPostAuthorId(found.authorId || '');
        setEditorMode(savedMode);
        originalPrintPagesRef.current = normalizedPrint;
        setPrintPages(normalizedPrint);
        setPrintPresets(loadedPrintData.presets);
        const normalizedPdfs = normalizePostPdfFiles(found.pdfFiles);
        setPdfFiles(normalizedPdfs);
        if (normalizedPdfs.length > 0) setShowPdfSection(true);
        const normalizedGoogleDocs = normalizePostGoogleDocs(found.googleDocs);
        setGoogleDocs(normalizedGoogleDocs);
        if (normalizedGoogleDocs.length > 0) setShowGoogleDocsSection(true);
        const normalizedAttached = normalizePostAttachedFiles(found.attachedFiles);
        setAttachedFiles(normalizedAttached);
        pendingDeleteR2KeysRef.current.clear();
        setCoverPhotoField(found.coverPhoto || '');

        // Handle 1-click formatted text import from "View as Text" -> Print Page
        if (importTextParam === '1' && typeof window !== 'undefined') {
          const pendingHtml = sessionStorage.getItem('bsis_pending_print_import_html');
          if (pendingHtml && pendingHtml.trim()) {
            sessionStorage.removeItem('bsis_pending_print_import_html');
            const uid = localStorage.getItem('userId') || '';
            const uname = localStorage.getItem('authorName') || '';
            const rawNewPage = createDefaultPrintPage('a4', normalizedPrint.length + 1, pendingHtml);
            rawNewPage.title = `ខ្លឹមសារពីអត្ថបទ ${normalizedPrint.length + 1}`;
            const stampedNewPage = stampPrintPageOwner(rawNewPage, {
              userId: uid,
              authorName: uname,
            });
            setPrintPages([...normalizedPrint, stampedNewPage]);
            setEditorTab('print');
            setStatusNotice('បាននាំចូលខ្លឹមសារទាំង Format ចូលក្នុងទំព័រ Print ថ្មីរួចរាល់!');
            window.setTimeout(() => setStatusNotice(null), 3500);
          }
        }

        if (foundColl === 'standalonePrints' || modeParam === 'addPrintPage') {
          setEditorTab('print');
        } else if (
          tabParam === 'print' ||
          tabParam === 'html' ||
          tabParam === 'word' ||
          tabParam === 'files'
        ) {
          setEditorTab(tabParam);
        } else if (!strippedContent && normalizedPrint.length > 0) {
          setEditorTab('print');
        } else if (
          !strippedContent &&
          normalizedPrint.length === 0 &&
          normalizedPdfs.length === 0 &&
          normalizedGoogleDocs.length === 0 &&
          normalizedAttached.length > 0
        ) {
          setEditorTab('files');
        } else {
          setEditorTab(savedMode);
        }
      } catch (err) {
        console.error('Error loading post for editing:', err);
        if (!cancelled) setLoadError('មានបញ្ហាក្នុងការទាញយកទិន្នន័យអត្ថបទ។');
      } finally {
        if (!cancelled) setLoadingPost(false);
      }
    };

    fetchPost();
    return () => {
      cancelled = true;
    };
  }, [editingIdParam, collectionParam, tabParam, importTextParam]);

  const handleUploadPdfFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIsUploadingPdf(true);
    try {
      const { uploadPostPdfFile } = await import('@/services/db/StorageService');
      const uploaded: PostPdfAttachment[] = [];
      for (const file of Array.from(fileList)) {
        if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
          alert(`ឯកសារ "${file.name}" មិនមែនជា PDF ទេ!`);
          continue;
        }
        const res = await uploadPostPdfFile(file, file.name);
        uploaded.push({
          id: generatePostPdfId(),
          name: res.fileName,
          url: res.url,
          ...(res.publicId ? { publicId: res.publicId } : {}),
          sizeBytes: res.sizeBytes,
          uploadedAt: Date.now(),
        });
      }
      if (uploaded.length > 0) {
        setPdfFiles((prev) => [...prev, ...uploaded]);
        setShowPdfSection(true);
        setStatusNotice(`បាន Upload ឯកសារ PDF ចំនួន ${uploaded.length} រួចរាល់!`);
        window.setTimeout(() => setStatusNotice(null), 2800);
      }
    } catch (err: any) {
      console.error('Upload PDF failed:', err);
      alert(err?.message || 'បរាជ័យក្នុងការ Upload ឯកសារ PDF។ សូមសាកល្បងម្តងទៀត!');
    } finally {
      setIsUploadingPdf(false);
    }
  };

  const handleAddPdfByUrl = () => {
    const trimmedUrl = pdfUrlInput.trim();
    if (!trimmedUrl) return;
    // Smart redirect: if user pasted a Google Docs link into the PDF Link field, attach it to Google Docs automatically
    if (isGoogleDocUrl(trimmedUrl)) {
      const parsedDoc = parseGoogleDocUrl(trimmedUrl);
      if (parsedDoc.isValid && parsedDoc.normalizedUrl) {
        const cleanDocName =
          pdfNameInput.trim() ||
          (googleDocs.length === 0 && title.trim()
            ? title.trim()
            : `ឯកសារ Google Doc ${googleDocs.length + 1}`);
        setGoogleDocs((prev) => [
          ...prev,
          {
            id: generatePostGoogleDocId(),
            name: cleanDocName,
            url: parsedDoc.normalizedUrl!,
            ...(parsedDoc.docId ? { docId: parsedDoc.docId } : {}),
            ...(parsedDoc.sourceType ? { sourceType: parsedDoc.sourceType } : {}),
            displayMode: 'preview',
            addedAt: Date.now(),
          },
        ]);
        setShowGoogleDocsSection(true);
        setPdfUrlInput('');
        setPdfNameInput('');
        setStatusNotice('បានស្គាល់ Link Google Docs — បានបន្ថែមចូលផ្នែក Google Docs ដោយស្វ័យប្រវត្តិ!');
        window.setTimeout(() => setStatusNotice(null), 3200);
        return;
      }
    }
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      alert('សូមបញ្ចូល Link URL ដែលត្រឹមត្រូវ (ចាប់ផ្តើមដោយ https://)');
      return;
    }
    const cleanName = pdfNameInput.trim() || `ឯកសារ PDF ${pdfFiles.length + 1}.pdf`;
    setPdfFiles((prev) => [
      ...prev,
      {
        id: generatePostPdfId(),
        name: cleanName.toLowerCase().endsWith('.pdf') ? cleanName : `${cleanName}.pdf`,
        url: trimmedUrl,
        uploadedAt: Date.now(),
      },
    ]);
    setPdfUrlInput('');
    setPdfNameInput('');
  };

  const handleAddGoogleDoc = () => {
    const trimmedUrl = googleDocUrlInput.trim();
    if (!trimmedUrl) {
      alert('សូមបិទភ្ជាប់ Link របស់ Google Docs ជាមុនសិន!');
      return;
    }
    const parsed = parseGoogleDocUrl(trimmedUrl);
    if (!parsed.isValid || !parsed.normalizedUrl) {
      alert(
        parsed.error ||
          'Link មិនត្រឹមត្រូវទេ។ សូមបញ្ចូល Link របស់ Google Docs (ឧ. https://docs.google.com/document/d/...)'
      );
      return;
    }

    const alreadyExists = googleDocs.some(
      (item) =>
        (parsed.docId && item.docId === parsed.docId) || item.url === parsed.normalizedUrl
    );
    if (alreadyExists) {
      alert('Link Google Doc នេះមានក្នុងបញ្ជីរួចហើយ!');
      return;
    }

    const cleanName =
      googleDocNameInput.trim() ||
      (googleDocs.length === 0 && title.trim()
        ? title.trim()
        : `ឯកសារ Google Doc ${googleDocs.length + 1}`);

    const newItem: PostGoogleDocAttachment = {
      id: generatePostGoogleDocId(),
      name: cleanName,
      url: parsed.normalizedUrl,
      ...(parsed.docId ? { docId: parsed.docId } : {}),
      ...(parsed.sourceType ? { sourceType: parsed.sourceType } : {}),
      displayMode: parsed.editEmbedUrl ? googleDocModeInput : 'preview',
      addedAt: Date.now(),
    };

    setGoogleDocs((prev) => [...prev, newItem]);
    setGoogleDocUrlInput('');
    setGoogleDocNameInput('');
    setShowGoogleDocsSection(true);
    setStatusNotice('បានភ្ជាប់ឯកសារ Google Doc រួចរាល់!');
    window.setTimeout(() => setStatusNotice(null), 2600);
  };

  const handleCoverUpload = async (file: File) => {
    if (!file) return;
    try {
      setIsUploadingCover(true);
      setIsUploadSuccess(false);
      const { compressImage } = await import('@/utils/imageCompressor');
      const { uploadPostCoverPhoto } = await import('@/services/db/StorageService');
      const compressedBlob = await compressImage(file, 800, 1024);
      const formattedName = postCodeField
        ? postCodeField.replace(/\s+/g, '')
        : `post_${Date.now()}`;
      const url = await uploadPostCoverPhoto(compressedBlob, formattedName);
      setCoverPhotoField(url);
      setIsUploadSuccess(true);
      window.setTimeout(() => setIsUploadSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to upload cover:', err);
      alert('បរាជ័យក្នុងការបញ្ចូលរូបថត Cover។');
    } finally {
      setIsUploadingCover(false);
    }
  };

  const postUserCtx = { role, userId, authorName };
  const editingPostStub = isEditMode
    ? { author: editingPostAuthor, authorId: editingPostAuthorId }
    : null;
  const canEditPostBodyAndMeta =
    !role ||
    role === 'admin' ||
    (!isEditMode && role === 'teacher') ||
    (isEditMode && canEditPostContent(editingPostStub, postUserCtx));
  const isPrintOnlyTeacherMode = Boolean(
    isEditMode &&
      role === 'teacher' &&
      !canEditPostBodyAndMeta &&
      canAddPrintPageToPost({ role })
  );
  const hasEditPermission = canEditPostBodyAndMeta || isPrintOnlyTeacherMode;

  useEffect(() => {
    if (isPrintOnlyTeacherMode && editorTab !== 'print') {
      setEditorTab('print');
    }
  }, [isPrintOnlyTeacherMode, editorTab]);

  const handleQuickSavePrintPages = async (nextPages: LessonPrintPage[], dirtyDocIds?: string[]) => {
    if (!editingIdParam) return;
    const safePages =
      role === 'teacher'
        ? buildTeacherSafeMergedPrintPages(
            originalPrintPagesRef.current,
            nextPages,
            canEditPostBodyAndMeta,
            postUserCtx
          )
        : nextPages;
    const saved = await savePostPrintData(
      editingOriginalCollection,
      editingIdParam,
      safePages,
      printPresets,
      { dirtyDocIds }
    );
    originalPrintPagesRef.current = saved.pages;
    setPrintPages(saved.pages);
    setPrintPresets(saved.presets);
    setStatusNotice('បានរក្សាទុក Folder ឯកសារ Print ចូល Database រួចរាល់!');
    window.setTimeout(() => setStatusNotice(null), 2600);
  };

  const handleQuickSavePrintPresets = async (nextPresets: LessonPrintPreset[]) => {
    setPrintPresets(nextPresets);
    if (!editingIdParam) return;
    await savePostPrintPresetsOnly(
      editingOriginalCollection,
      editingIdParam,
      nextPresets,
      printPages
    );
  };

  const handleSave = async () => {
    if (isPrintOnlyTeacherMode) {
      if (!editingIdParam) return;
      setIsSaving(true);
      try {
        const safePrintPages = buildTeacherSafeMergedPrintPages(
          originalPrintPagesRef.current,
          printPages,
          false,
          postUserCtx
        );
        const saved = await savePostPrintData(
          editingOriginalCollection,
          editingIdParam,
          safePrintPages,
          printPresets
        );
        originalPrintPagesRef.current = saved.pages;
        setPrintPages(saved.pages);
        router.push(returnTo);
      } catch (error) {
        console.error('Error saving teacher print pages:', error);
        alert('មានបញ្ហាក្នុងការរក្សាទុក Print Page! សូមសាកល្បងម្តងទៀត។');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (!title.trim()) {
      setFocusMode(false);
      return alert('សូមបំពេញចំណងជើង!');
    }
    if (!postCodeField.trim()) {
      setFocusMode(false);
      setShowMetaSection(true);
      return alert('សូមបញ្ចូលលេខកូដ (ID)!');
    }

    // If the user pasted a Google Doc URL in the input box and clicked Save/Publish directly,
    // validate and include it automatically so it is never lost.
    let finalGoogleDocs = [...googleDocs];
    const pendingGdocUrl = googleDocUrlInput.trim();
    if (pendingGdocUrl) {
      const parsedPending = parseGoogleDocUrl(pendingGdocUrl);
      if (!parsedPending.isValid || !parsedPending.normalizedUrl) {
        setFocusMode(false);
        setShowGoogleDocsSection(true);
        return alert(
          parsedPending.error ||
            'Link Google Docs ដែលបានបញ្ចូលមិនត្រឹមត្រូវទេ។ សូមពិនិត្យឡើងវិញ ឬលុបចោលជាមុនសិន!'
        );
      }
      const alreadyExists = finalGoogleDocs.some(
        (item) =>
          (parsedPending.docId && item.docId === parsedPending.docId) ||
          item.url === parsedPending.normalizedUrl
      );
      if (!alreadyExists) {
        finalGoogleDocs = [
          ...finalGoogleDocs,
          {
            id: generatePostGoogleDocId(),
            name:
              googleDocNameInput.trim() ||
              (finalGoogleDocs.length === 0 && title.trim()
                ? title.trim()
                : `ឯកសារ Google Doc ${finalGoogleDocs.length + 1}`),
            url: parsedPending.normalizedUrl,
            ...(parsedPending.docId ? { docId: parsedPending.docId } : {}),
            ...(parsedPending.sourceType ? { sourceType: parsedPending.sourceType } : {}),
            displayMode: parsedPending.editEmbedUrl ? googleDocModeInput : 'preview',
            addedAt: Date.now(),
          },
        ];
        setGoogleDocs(finalGoogleDocs);
        setGoogleDocUrlInput('');
        setGoogleDocNameInput('');
      }
    }

    setIsSaving(true);
    try {
      if (isStandalonePrint) {
        const resStandalone = await standalonePrintService.getByQuery(
          'postCode',
          '==',
          postCodeField.trim()
        );
        const isDuplicateStandalone = resStandalone.some(
          (d: any) => d.id !== editingIdParam
        );
        if (isDuplicateStandalone) {
          setFocusMode(false);
          setShowMetaSection(true);
          alert('លេខកូដ Print Post នេះមានរួចហើយ សូមប្រើលេខកូដផ្សេង!');
          return;
        }

        const safePrintPagesForSave =
          role === 'teacher'
            ? buildTeacherSafeMergedPrintPages(
                originalPrintPagesRef.current,
                printPages,
                canEditPostBodyAndMeta,
                postUserCtx
              )
            : printPages;
        const printGroups = groupPrintPagesIntoDocuments(safePrintPagesForSave);
        const now = Date.now();
        const standalonePayload: any = stripUndefinedDeep({
          title: title.trim(),
          postCode: postCodeField.trim(),
          tags: selectedTags,
          author: isEditMode && editingPostAuthor ? editingPostAuthor : authorName,
          authorId: isEditMode && editingPostAuthorId ? editingPostAuthorId : userId,
          authorRole: role,
          date: new Date().toLocaleDateString('km-KH'),
          timestamp: now,
          updatedAt: now,
          hasPrintPages: printGroups.length > 0,
          printPageCount: safePrintPagesForSave.length,
          printDocumentCount: printGroups.length,
        });

        if (editingIdParam) {
          await standalonePrintService.update(editingIdParam, standalonePayload);
          await savePostPrintData(
            'standalonePrints',
            editingIdParam,
            safePrintPagesForSave,
            printPresets
          );
        } else {
          standalonePayload.createdAt = now;
          const newId = await standalonePrintService.add(standalonePayload);
          if (safePrintPagesForSave.length > 0 || printPresets.length > 0) {
            await savePostPrintData(
              'standalonePrints',
              newId,
              safePrintPagesForSave,
              printPresets
            );
          }
        }
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('lessons_filterType', 'printPosts');
        }
        router.push(returnTo);
        return;
      }

      const [res1, res2] = await Promise.all([
        lessonService.getByQuery('postCode', '==', postCodeField),
        methodologyService.getByQuery('postCode', '==', postCodeField),
      ]);
      const isDuplicate = [
        ...res1.map((d: any) => ({ ...d, _coll: 'lessons' })),
        ...res2.map((d: any) => ({ ...d, _coll: 'methodologies' })),
      ].some((d: any) => !(d.id === editingIdParam && d._coll === editingOriginalCollection));

      if (isDuplicate) {
        setFocusMode(false);
        setShowMetaSection(true);
        alert('លេខកូដនេះមានរួចហើយ សូមប្រើលេខកូដផ្សេង!');
        return;
      }

      const safePrintPagesForSave =
        role === 'teacher'
          ? buildTeacherSafeMergedPrintPages(
              originalPrintPagesRef.current,
              printPages,
              canEditPostBodyAndMeta,
              postUserCtx
            )
          : printPages;
      const printGroups = groupPrintPagesIntoDocuments(safePrintPagesForSave);
      const postData: any = stripUndefinedDeep({
        title: title.trim(),
        content,
        author: isEditMode && editingPostAuthor ? editingPostAuthor : authorName,
        date: new Date().toLocaleDateString('km-KH'),
        timestamp: Date.now(),
        embeddedCodes,
        authorId: isEditMode && editingPostAuthorId ? editingPostAuthorId : userId,
        authorRole: role,
        tags: selectedTags,
        postCode: postCodeField.trim(),
        editorMode,
        coverPhoto: coverPhotoField,
        hasPrintPages: printGroups.length > 0,
        printPageCount: safePrintPagesForSave.length,
        printDocumentCount: printGroups.length,
        pdfFiles: serializePostPdfFilesForDb(pdfFiles),
        googleDocs: serializePostGoogleDocsForDb(finalGoogleDocs),
        attachedFiles: serializePostAttachedFilesForDb(attachedFiles),
      });

      if (editingIdParam) {
        if (postCategory === editingOriginalCollection) {
          await getService(postCategory).update(editingIdParam, postData);
          await savePostPrintData(postCategory, editingIdParam, safePrintPagesForSave, printPresets);
        } else {
          const newId = await getService(postCategory).add({
            ...postData,
            likes: editingPostLikes,
            views: editingPostViews,
          });
          if (safePrintPagesForSave.length > 0 || printPresets.length > 0) {
            await savePostPrintData(postCategory, newId, safePrintPagesForSave, printPresets);
          }
          await deletePostPrintData(editingOriginalCollection, editingIdParam);
          await getService(editingOriginalCollection).delete(editingIdParam);
        }
      } else {
        postData.likes = [];
        const newId = await getService(postCategory).add(postData);
        if (safePrintPagesForSave.length > 0 || printPresets.length > 0) {
          await savePostPrintData(postCategory, newId, safePrintPagesForSave, printPresets);
        }
      }

      // Clean up R2 files removed during this edit only after DB save succeeds
      const keysToDelete = Array.from(pendingDeleteR2KeysRef.current).filter((k) =>
        isPostAttachmentR2Key(k)
      );
      if (keysToDelete.length > 0) {
        const stillUsed = new Set(
          attachedFiles.map((f) => f.storageKey).filter((k): k is string => Boolean(k))
        );
        const { deleteR2File } = await import('@/services/db/StorageService');
        await Promise.allSettled(
          keysToDelete.filter((k) => !stillUsed.has(k)).map((k) => deleteR2File(k))
        );
        pendingDeleteR2KeysRef.current.clear();
      }

      router.push(returnTo);
    } catch (error) {
      console.error('Error saving post:', error);
      alert('មានបញ្ហាក្នុងការរក្សាទុកអត្ថបទ! សូមសាកល្បងម្តងទៀត។');
    } finally {
      setIsSaving(false);
    }
  };

  const anyOptionExpanded =
    showMetaSection || showCoverSection || showGoogleDocsSection || showPdfSection || showTagsSection;
  const toggleAllOptions = () => {
    const next = !anyOptionExpanded;
    setShowMetaSection(next);
    setShowCoverSection(next);
    setShowGoogleDocsSection(next);
    setShowPdfSection(next);
    setShowTagsSection(next);
  };

  if (loadingPost) {
    return (
      <div
        className="page-container animate-fade-in"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
          color: 'var(--text-secondary)',
        }}
      >
        កំពុងផ្ទុកទិន្នន័យអត្ថបទ...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page-container animate-fade-in" style={{ maxWidth: '640px', margin: '2rem auto', textAlign: 'center' }}>
        <div className="glass-panel" style={{ padding: '2rem' }}>
          <h2 style={{ marginTop: 0 }}>{loadError}</h2>
          <button type="button" className="btn btn-primary" onClick={() => router.push(returnTo)}>
            ត្រឡប់ក្រោយ
          </button>
        </div>
      </div>
    );
  }

  if (!hasEditPermission) {
    return (
      <div className="page-container animate-fade-in" style={{ maxWidth: '640px', margin: '2rem auto', textAlign: 'center' }}>
        <div className="glass-panel" style={{ padding: '2rem' }}>
          <h2 style={{ marginTop: 0 }}>អ្នកគ្មានសិទ្ធិកែប្រែអត្ថបទនេះទេ</h2>
          <button type="button" className="btn btn-primary" onClick={() => router.push(returnTo)}>
            ត្រឡប់ក្រោយ
          </button>
        </div>
      </div>
    );
  }

  const pillBtnStyle = (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.4rem 0.72rem',
    borderRadius: '999px',
    border: active ? '1.5px solid var(--primary-color)' : '1px solid var(--border-color)',
    background: active ? 'rgba(79, 70, 229, 0.1)' : 'var(--main-bg)',
    color: active ? 'var(--primary-color)' : 'var(--text-primary)',
    fontSize: '0.8rem',
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  return (
    <div
      className="page-container animate-fade-in"
      style={{
        maxWidth: '1460px',
        margin: '0 auto',
        paddingBottom: '4.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
      }}
    >
      {/* STICKY TOP ACTION BAR */}
      <div
        className="glass-panel"
        style={{
          position: 'sticky',
          top: '0.4rem',
          zIndex: 55,
          padding: '0.65rem 0.9rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
          backdropFilter: 'blur(12px)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
          <button
            type="button"
            onClick={() => router.push(returnTo)}
            className="btn"
            style={{
              padding: '0.42rem 0.7rem',
              background: 'var(--main-bg)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.84rem',
              fontWeight: 600,
            }}
            title="ត្រឡប់ទៅបញ្ជីវិញ"
          >
            <AppIcon name="chevron-left" size={16} />
            <span>ត្រឡប់</span>
          </button>

          <div style={{ minWidth: 0 }}>
            <h1
              style={{
                margin: 0,
                fontSize: 'clamp(1rem, 2.5vw, 1.25rem)',
                lineHeight: 1.25,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {isPrintOnlyTeacherMode
                ? 'បន្ថែម ឬ កែប្រែ Print Page (របស់ខ្ញុំ)'
                : isStandalonePrint
                ? isEditMode
                  ? 'កែប្រែ Print Post (គ្មាន Post)'
                  : 'បង្កើត Print Post ថ្មី (គ្មាន Post)'
                : isEditMode
                ? 'កែប្រែអត្ថបទ'
                : 'សរសេរអត្ថបទថ្មី'}
            </h1>
            {focusMode && title.trim() && (
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '240px',
                }}
              >
                {title} · #{postCodeField}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          {!isPrintOnlyTeacherMode && (
          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            className="btn"
            style={{
              padding: '0.42rem 0.72rem',
              background: focusMode ? 'rgba(79, 70, 229, 0.14)' : 'var(--main-bg)',
              border: focusMode ? '1px solid #4f46e5' : '1px solid var(--border-color)',
              color: focusMode ? '#4338ca' : 'var(--text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem',
              fontSize: '0.8rem',
              fontWeight: 700,
            }}
            title="លាក់ ឬបង្ហាញផ្នែកចំណងជើង និង Option ខាងលើ ដើម្បីឱ្យអេក្រង់សរសេរទូលាយ"
          >
            <AppIcon name="maximize" size={14} />
            <span>{focusMode ? 'បង្ហាញព័ត៌មាន' : 'លាក់ព័ត៌មាន'}</span>
          </button>
          )}

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="btn btn-primary"
            style={{
              padding: '0.45rem 1rem',
              fontSize: '0.86rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <AppIcon name="check" size={15} />
            <span>
              {isSaving
                ? 'កំពុងរក្សាទុក...'
                : isPrintOnlyTeacherMode
                ? 'រក្សាទុក Print Page'
                : isEditMode
                ? 'រក្សាទុក (Update)'
                : 'ផ្សព្វផ្សាយ (Publish)'}
            </span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div
          style={{
            padding: '0.55rem 0.9rem',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: '#10b981',
            fontSize: '0.85rem',
            fontWeight: 700,
          }}
        >
          {statusNotice}
        </div>
      )}

      {isPrintOnlyTeacherMode && (
        <div
          className="glass-panel"
          style={{
            padding: '0.75rem 1rem',
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)' }}>
              {title} {postCodeField ? `(#${postCodeField})` : ''}
            </div>
            <div style={{ fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
              ម្ចាស់ផុស៖ <strong>{editingPostAuthor || 'មិនស្គាល់'}</strong> — អ្នកអាចបន្ថែម ឬកែប្រែ <strong>Print Page</strong> របស់អ្នកដោយប្រើឧបករណ៍ទាំងអស់ខាងក្រោម (មិនអាចកែអត្ថបទដើម លុបផុស ឬលុប Preset ឡើយ)។
            </div>
          </div>
        </div>
      )}

      {/* COLLAPSIBLE METADATA & OPTIONS PANEL (Hidden completely in Focus Mode or Print-Only Mode) */}
      {!focusMode && !isPrintOnlyTeacherMode && (
        <div
          className="glass-panel"
          style={{
            padding: '0.9rem 1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.8rem',
          }}
        >
          {/* Always-handy Title Input */}
          <div>
            <label style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 700, fontSize: '0.88rem' }}>
              ចំណងជើង
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="វាយបញ្ចូលចំណងជើងមេរៀន ឬ វិធីសាស្ត្រ..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{
                fontSize: '1.05rem',
                padding: '0.72rem 0.9rem',
                background: 'var(--main-bg)',
                fontWeight: 600,
              }}
            />
          </div>

          {/* Collapsible Option Toggle Chips */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => setShowMetaSection((v) => !v)}
              style={pillBtnStyle(showMetaSection)}
            >
              <AppIcon name="hash" size={13} />
              <span>
                {isStandalonePrint
                  ? 'គ្មាន Post (ឯករាជ្យ)'
                  : postCategory === 'lessons'
                  ? 'មេរៀន'
                  : 'វិធីសាស្ត្រ'}{' '}
                · #{postCodeField || '---'}
              </span>
              <AppIcon
                name="chevron-down"
                size={13}
                style={{ transform: showMetaSection ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
              />
            </button>

            {!isStandalonePrint && (
            <button
              type="button"
              onClick={() => setShowCoverSection((v) => !v)}
              style={pillBtnStyle(showCoverSection)}
            >
              <AppIcon name="image" size={13} />
              <span>រូបគម្រប{coverPhotoField ? ' (មាន)' : ''}</span>
              <AppIcon
                name="chevron-down"
                size={13}
                style={{ transform: showCoverSection ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
              />
            </button>
            )}

            {!isStandalonePrint && (
            <button
              type="button"
              onClick={() => setShowGoogleDocsSection((v) => !v)}
              style={{
                ...pillBtnStyle(showGoogleDocsSection || googleDocs.length > 0),
                border:
                  showGoogleDocsSection || googleDocs.length > 0
                    ? '1.5px solid #1a73e8'
                    : '1px solid var(--border-color)',
                background:
                  showGoogleDocsSection || googleDocs.length > 0
                    ? 'rgba(26, 115, 232, 0.12)'
                    : 'var(--main-bg)',
                color:
                  showGoogleDocsSection || googleDocs.length > 0
                    ? '#1a73e8'
                    : 'var(--text-primary)',
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
                  fill={showGoogleDocsSection || googleDocs.length > 0 ? '#1a73e8' : '#3b82f6'}
                />
                <path d="M14 2v6h6" fill="#93c5fd" />
                <rect x="7.5" y="11" width="9" height="1.6" rx="0.8" fill="#ffffff" />
                <rect x="7.5" y="14.2" width="9" height="1.6" rx="0.8" fill="#ffffff" />
                <rect x="7.5" y="17.4" width="6" height="1.6" rx="0.8" fill="#ffffff" />
              </svg>
              <span>Google Docs ({googleDocs.length})</span>
              <AppIcon
                name="chevron-down"
                size={13}
                style={{
                  transform: showGoogleDocsSection ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.15s',
                }}
              />
            </button>
            )}

            {!isStandalonePrint && (
            <button
              type="button"
              onClick={() => setShowPdfSection((v) => !v)}
              style={pillBtnStyle(showPdfSection || pdfFiles.length > 0)}
            >
              <AppIcon name="file-text" size={13} style={{ color: pdfFiles.length > 0 ? '#dc2626' : undefined }} />
              <span>ឯកសារ PDF ({pdfFiles.length})</span>
              <AppIcon
                name="chevron-down"
                size={13}
                style={{ transform: showPdfSection ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
              />
            </button>
            )}

            <button
              type="button"
              onClick={() => setShowTagsSection((v) => !v)}
              style={pillBtnStyle(showTagsSection)}
            >
              <AppIcon name="tag" size={13} />
              <span>ស្លាក ({selectedTags.length})</span>
              <AppIcon
                name="chevron-down"
                size={13}
                style={{ transform: showTagsSection ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
              />
            </button>

            <button
              type="button"
              onClick={toggleAllOptions}
              style={{
                marginLeft: 'auto',
                background: 'transparent',
                border: 'none',
                color: 'var(--text-secondary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '0.3rem 0.45rem',
              }}
            >
              {anyOptionExpanded ? 'លាក់ Option ទាំងអស់' : 'បើក Option ទាំងអស់'}
            </button>
          </div>

          {/* Selected Tags Preview Strip (when Tags section is collapsed) */}
          {!showTagsSection && selectedTags.length > 0 && (
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {selectedTags.map((tagId) => {
                const tag = availableTags.find((t) => t.id === tagId);
                if (!tag) return null;
                return (
                  <span
                    key={tagId}
                    style={{
                      background: tag.color,
                      color: '#ffffff',
                      padding: '0.16rem 0.55rem',
                      borderRadius: '999px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                    }}
                  >
                    {tag.name}
                  </span>
                );
              })}
            </div>
          )}

          {/* OPTION 1: Category & Post ID */}
          {showMetaSection && (
            <div
              style={{
                display: 'flex',
                gap: '0.75rem',
                flexWrap: 'wrap',
                padding: '0.75rem',
                borderRadius: '10px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
              }}
            >
              {!isStandalonePrint && (
              <div style={{ flex: '1 1 170px' }}>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.84rem' }}>
                  ប្រភេទ
                </label>
                <CustomSelectDropdown
                  value={postCategory}
                  onChange={(v) => setPostCategory(v as PostCategory)}
                  searchable={false}
                  style={{ fontSize: '0.95rem', padding: '0.62rem 0.85rem', background: 'var(--main-bg)' }}
                  options={[
                    { value: 'lessons', label: 'មេរៀន' },
                    { value: 'methodologies', label: 'វិធីសាស្ត្រ' },
                  ]}
                />
              </div>
              )}

              <div style={{ flex: '1 1 160px' }}>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.84rem' }}>
                  លេខកូដ (ID)
                </label>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <input
                    type="text"
                    className="input-field"
                    value={postCodeField}
                    onChange={(e) => setPostCodeField(e.target.value)}
                    placeholder={isStandalonePrint ? 'P-XXXX' : 'XXXX'}
                    style={{ flex: 1, fontSize: '0.95rem', padding: '0.62rem 0.85rem', background: 'var(--main-bg)' }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPostCodeField(
                        isStandalonePrint ? generateStandalonePrintCode() : generatePostCode()
                      )
                    }
                    className="btn"
                    style={{
                      padding: '0.5rem 0.65rem',
                      background: 'var(--main-bg)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--text-secondary)',
                    }}
                    title="បង្កើតលេខកូដថ្មី"
                  >
                    <AppIcon name="refresh-cw" size={15} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* OPTION 2: Cover Photo */}
          {showCoverSection && (
            <div
              style={{
                display: 'flex',
                gap: '0.85rem',
                flexWrap: 'wrap',
                alignItems: 'center',
                background: 'var(--bg-secondary)',
                padding: '0.8rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
              }}
            >
              <ImageUploadBox
                onFileSelect={handleCoverUpload}
                currentImage={coverPhotoField || undefined}
                isUploading={isUploadingCover}
                isUploadSuccess={isUploadSuccess}
                shape="rect"
                width="120px"
                height="80px"
                emptyText="គ្មានរូបថត"
                isActiveModal={showCoverSection}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', flex: 1, minWidth: '200px' }}>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <input
                    type="text"
                    className="input-field"
                    value={coverPhotoField}
                    onChange={(e) => setCoverPhotoField(e.target.value)}
                    placeholder="URL រូបថតគម្រប (Cover Photo)"
                    style={{ flex: 1, padding: '0.5rem 0.7rem', fontSize: '0.85rem', background: 'var(--main-bg)' }}
                  />
                  {coverPhotoField && (
                    <button
                      type="button"
                      onClick={() => setCoverPhotoField('')}
                      className="btn"
                      style={{
                        padding: '0.45rem 0.6rem',
                        background: 'rgba(239, 68, 68, 0.1)',
                        color: '#ef4444',
                        border: 'none',
                      }}
                      title="លុបរូបគម្រប"
                    >
                      <AppIcon name="trash" size={15} />
                    </button>
                  )}
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  ខ្នាតល្អបំផុត 16:9 ។ អាចទាញរូបទម្លាក់ ឬ Paste (Ctrl+V) ផ្ទាល់បាន។
                </span>
              </div>
            </div>
          )}

          {/* OPTION 2.4: Google Docs Attachments (Link & Inline Google Doc Viewer) */}
          {showGoogleDocsSection && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.7rem',
                background: 'var(--bg-secondary)',
                padding: '0.85rem',
                borderRadius: '10px',
                border: '1px solid rgba(26, 115, 232, 0.35)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    color: '#1a73e8',
                  }}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
                      fill="#1a73e8"
                    />
                    <path d="M14 2v6h6" fill="#8ab4f8" />
                    <rect x="7.5" y="11" width="9" height="1.6" rx="0.8" fill="#ffffff" />
                    <rect x="7.5" y="14.2" width="9" height="1.6" rx="0.8" fill="#ffffff" />
                    <rect x="7.5" y="17.4" width="6" height="1.6" rx="0.8" fill="#ffffff" />
                  </svg>
                  <span>ឯកសារ Google Docs ភ្ជាប់ក្នុងអត្ថបទ ({googleDocs.length})</span>
                </div>

                {/* Default display mode for newly added Google Doc */}
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.75rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span>របៀបបើកលំនាំដើម៖</span>
                  <div
                    style={{
                      display: 'inline-flex',
                      borderRadius: '7px',
                      overflow: 'hidden',
                      border: '1px solid var(--border-color)',
                      background: 'var(--main-bg)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setGoogleDocModeInput('preview')}
                      style={{
                        padding: '0.26rem 0.55rem',
                        border: 'none',
                        background: googleDocModeInput === 'preview' ? '#1a73e8' : 'transparent',
                        color: googleDocModeInput === 'preview' ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      មើលស្អាត (Preview)
                    </button>
                    <button
                      type="button"
                      onClick={() => setGoogleDocModeInput('edit')}
                      style={{
                        padding: '0.26rem 0.55rem',
                        border: 'none',
                        borderLeft: '1px solid var(--border-color)',
                        background: googleDocModeInput === 'edit' ? '#1a73e8' : 'transparent',
                        color: googleDocModeInput === 'edit' ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ទម្រង់ Google Docs
                    </button>
                  </div>
                </div>
              </div>

              {/* Paste Google Doc Link Form */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                <input
                  type="text"
                  className="input-field"
                  value={googleDocNameInput}
                  onChange={(e) => setGoogleDocNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddGoogleDoc();
                    }
                  }}
                  placeholder="ឈ្មោះឯកសារ Google Doc (ស្រេចចិត្ត)..."
                  style={{
                    flex: '1 1 170px',
                    padding: '0.45rem 0.65rem',
                    background: 'var(--main-bg)',
                    fontSize: '0.82rem',
                  }}
                />
                <input
                  type="text"
                  className="input-field"
                  value={googleDocUrlInput}
                  onChange={(e) => setGoogleDocUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddGoogleDoc();
                    }
                  }}
                  placeholder="បិទភ្ជាប់ Link Google Docs (https://docs.google.com/document/d/...)"
                  style={{
                    flex: '2 1 260px',
                    padding: '0.45rem 0.65rem',
                    background: 'var(--main-bg)',
                    fontSize: '0.82rem',
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddGoogleDoc}
                  className="btn"
                  style={{
                    padding: '0.45rem 0.85rem',
                    background: '#1a73e8',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                  }}
                >
                  <AppIcon name="plus" size={14} />
                  <span>បន្ថែម Google Doc</span>
                </button>
              </div>

              {/* Live URL Validation Feedback */}
              {googleDocUrlInput.trim() && (() => {
                const check = parseGoogleDocUrl(googleDocUrlInput);
                return (
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      padding: '0.35rem 0.6rem',
                      borderRadius: '7px',
                      background: check.isValid
                        ? 'rgba(16, 185, 129, 0.12)'
                        : 'rgba(239, 68, 68, 0.1)',
                      color: check.isValid ? '#047857' : '#dc2626',
                      border: `1px solid ${
                        check.isValid ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.25)'
                      }`,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <AppIcon name={check.isValid ? 'check-circle' : 'alert-triangle'} size={14} />
                    <span>
                      {check.isValid
                        ? `បានស្គាល់ Link ត្រឹមត្រូវ (${
                            check.sourceType === 'google-doc-published'
                              ? 'Published Google Doc'
                              : check.sourceType === 'google-drive-file'
                              ? 'Google Drive'
                              : 'Google Docs'
                          }) — ចុច "បន្ថែម Google Doc" ឬចុចរក្សាទុកផ្ទាល់បាន។`
                        : check.error}
                    </span>
                  </div>
                );
              })()}

              {/* Attached Google Docs List */}
              {googleDocs.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {googleDocs.map((gdoc, idx) => {
                    const resolved = resolveGoogleDocAttachmentUrls(gdoc);
                    const isPreviewing = previewGoogleDocId === gdoc.id;
                    return (
                      <div
                        key={gdoc.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.5rem',
                          padding: '0.5rem 0.65rem',
                          borderRadius: '8px',
                          background: 'var(--main-bg)',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: '0.45rem',
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path
                              d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
                              fill="#1a73e8"
                            />
                            <path d="M14 2v6h6" fill="#8ab4f8" />
                            <rect x="7.5" y="11" width="9" height="1.6" rx="0.8" fill="#ffffff" />
                            <rect x="7.5" y="14.2" width="9" height="1.6" rx="0.8" fill="#ffffff" />
                            <rect x="7.5" y="17.4" width="6" height="1.6" rx="0.8" fill="#ffffff" />
                          </svg>

                          <input
                            type="text"
                            value={gdoc.name}
                            onChange={(e) =>
                              setGoogleDocs((prev) =>
                                prev.map((item) =>
                                  item.id === gdoc.id ? { ...item, name: e.target.value } : item
                                )
                              )
                            }
                            style={{
                              flex: '1 1 180px',
                              minWidth: 0,
                              border: '1px solid var(--border-color)',
                              borderRadius: '6px',
                              padding: '0.26rem 0.48rem',
                              background: 'transparent',
                              color: 'var(--text-primary)',
                              fontSize: '0.82rem',
                              fontWeight: 600,
                            }}
                          />

                          {resolved.editEmbedUrl && (
                            <div
                              style={{
                                display: 'inline-flex',
                                borderRadius: '6px',
                                overflow: 'hidden',
                                border: '1px solid var(--border-color)',
                              }}
                              title="កំណត់របៀបបង្ហាញលំនាំដើមពេលបើកអត្ថបទ"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setGoogleDocs((prev) =>
                                    prev.map((item) =>
                                      item.id === gdoc.id
                                        ? { ...item, displayMode: 'preview' }
                                        : item
                                    )
                                  )
                                }
                                style={{
                                  padding: '0.22rem 0.48rem',
                                  border: 'none',
                                  background:
                                    gdoc.displayMode !== 'edit' ? '#1a73e8' : 'var(--bg-secondary)',
                                  color:
                                    gdoc.displayMode !== 'edit' ? '#ffffff' : 'var(--text-secondary)',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                មើលស្អាត
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setGoogleDocs((prev) =>
                                    prev.map((item) =>
                                      item.id === gdoc.id
                                        ? { ...item, displayMode: 'edit' }
                                        : item
                                    )
                                  )
                                }
                                style={{
                                  padding: '0.22rem 0.48rem',
                                  border: 'none',
                                  borderLeft: '1px solid var(--border-color)',
                                  background:
                                    gdoc.displayMode === 'edit' ? '#1a73e8' : 'var(--bg-secondary)',
                                  color:
                                    gdoc.displayMode === 'edit' ? '#ffffff' : 'var(--text-secondary)',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Google Docs
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setPreviewGoogleDocId((cur) => (cur === gdoc.id ? null : gdoc.id))
                            }
                            style={{
                              padding: '0.28rem 0.55rem',
                              borderRadius: '6px',
                              border: 'none',
                              background: isPreviewing
                                ? '#1a73e8'
                                : 'rgba(26, 115, 232, 0.12)',
                              color: isPreviewing ? '#ffffff' : '#1a73e8',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                          >
                            <AppIcon name="eye" size={13} />
                            <span>{isPreviewing ? 'បិទមើលសាកល្បង' : 'មើលសាកល្បង'}</span>
                          </button>

                          <a
                            href={resolved.openUrl || gdoc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              padding: '0.28rem 0.55rem',
                              borderRadius: '6px',
                              background: 'rgba(79, 70, 229, 0.12)',
                              color: '#6366f1',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                            title="បើកឯកសារក្នុង Google Docs"
                          >
                            <AppIcon name="external-link" size={13} />
                            <span>បើក</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => {
                              setGoogleDocs((prev) => prev.filter((_, i) => i !== idx));
                              if (previewGoogleDocId === gdoc.id) setPreviewGoogleDocId(null);
                            }}
                            style={{
                              padding: '0.28rem 0.45rem',
                              borderRadius: '6px',
                              border: 'none',
                              background: 'rgba(239, 68, 68, 0.12)',
                              color: '#dc2626',
                              cursor: 'pointer',
                            }}
                            title="លុបឯកសារ Google Doc នេះ"
                          >
                            <AppIcon name="trash" size={13} />
                          </button>
                        </div>

                        {isPreviewing && (
                          <div style={{ marginTop: '0.2rem' }}>
                            <PostGoogleDocViewer googleDocs={[gdoc]} compact />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  បិទភ្ជាប់ Link របស់ Google Docs នៅទីនេះ (គាំទ្រទាំង Link ចែករំលែក <code>/edit</code>, <code>/view</code>, <code>/preview</code> និង Publish to web <code>/pub</code>)។
                  ពេលបើក Post ឯកសារនឹងបង្ហាញជា Google Doc ផ្ទាល់។
                  <strong> សំខាន់៖</strong> សូមបើកសិទ្ធិ Share ក្នុង Google Docs ឱ្យទៅជា <strong>&ldquo;Anyone with the link&rdquo;</strong> ដើម្បីឱ្យគ្រូ និងអ្នកអានបើកមើលបានភ្លាមៗ។
                </div>
              )}
            </div>
          )}

          {/* OPTION 2.5: PDF Attachments Upload & Management (Viewable inline like Web) */}
          {showPdfSection && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.7rem',
                background: 'var(--bg-secondary)',
                padding: '0.85rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.86rem' }}>
                  <AppIcon name="file-text" size={16} style={{ color: '#dc2626' }} />
                  <span>ឯកសារ PDF ភ្ជាប់ក្នុងអត្ថបទ ({pdfFiles.length})</span>
                </div>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.42rem 0.85rem',
                    borderRadius: '8px',
                    background: isUploadingPdf ? '#94a3b8' : '#dc2626',
                    color: '#ffffff',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: isUploadingPdf ? 'wait' : 'pointer',
                  }}
                >
                  <AppIcon name="upload" size={14} />
                  <span>{isUploadingPdf ? 'កំពុង Upload PDF...' : 'Upload PDF ពីម៉ាស៊ីន'}</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    disabled={isUploadingPdf}
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      handleUploadPdfFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {/* Optional Paste PDF / Google Drive Link */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                <input
                  type="text"
                  className="input-field"
                  value={pdfNameInput}
                  onChange={(e) => setPdfNameInput(e.target.value)}
                  placeholder="ឈ្មោះឯកសារ PDF..."
                  style={{ flex: '1 1 160px', padding: '0.45rem 0.65rem', background: 'var(--main-bg)', fontSize: '0.82rem' }}
                />
                <input
                  type="text"
                  className="input-field"
                  value={pdfUrlInput}
                  onChange={(e) => setPdfUrlInput(e.target.value)}
                  placeholder="ឬបិទភ្ជាប់ Link PDF / Google Drive..."
                  style={{ flex: '2 1 220px', padding: '0.45rem 0.65rem', background: 'var(--main-bg)', fontSize: '0.82rem' }}
                />
                <button
                  type="button"
                  onClick={handleAddPdfByUrl}
                  className="btn"
                  style={{
                    padding: '0.45rem 0.75rem',
                    background: 'var(--main-bg)',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + បន្ថែម Link
                </button>
              </div>

              {pdfFiles.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {pdfFiles.map((pdf, idx) => (
                    <div
                      key={pdf.id}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '0.45rem',
                        padding: '0.45rem 0.65rem',
                        borderRadius: '8px',
                        background: 'var(--main-bg)',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <AppIcon name="file-text" size={16} style={{ color: '#dc2626' }} />
                      <input
                        type="text"
                        value={pdf.name}
                        onChange={(e) =>
                          setPdfFiles((prev) =>
                            prev.map((p) => (p.id === pdf.id ? { ...p, name: e.target.value } : p))
                          )
                        }
                        style={{
                          flex: '1 1 180px',
                          minWidth: 0,
                          border: '1px solid var(--border-color)',
                          borderRadius: '6px',
                          padding: '0.25rem 0.45rem',
                          background: 'transparent',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                        }}
                      />
                      {pdf.sizeBytes ? (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {(pdf.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                        </span>
                      ) : null}
                      <a
                        href={buildPdfViewProxyUrl(pdf, false)}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '0.28rem 0.55rem',
                          borderRadius: '6px',
                          background: 'rgba(79, 70, 229, 0.12)',
                          color: '#6366f1',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                        }}
                      >
                        <AppIcon name="eye" size={13} />
                        <span>មើល</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setPdfFiles((prev) => prev.filter((_, i) => i !== idx))}
                        style={{
                          padding: '0.28rem 0.45rem',
                          borderRadius: '6px',
                          border: 'none',
                          background: 'rgba(239, 68, 68, 0.12)',
                          color: '#dc2626',
                          cursor: 'pointer',
                        }}
                        title="លុបឯកសារ PDF នេះ"
                      >
                        <AppIcon name="trash" size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  គាំទ្រឯកសារ PDF (រហូតដល់ 15MB/ឯកសារ)។ ពេលអ្នកប្រើចុចបើកអត្ថបទនេះ នឹងអាចអាន PDF ផ្ទាល់ដូចគេហទំព័រ (Web) តែម្តង។
                </div>
              )}
            </div>
          )}

          {/* OPTION 3: Grouped Tag Selection */}
          {showTagsSection && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.85rem',
                background: 'var(--bg-secondary)',
                padding: '0.85rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
              }}
            >
              {availableTags.length === 0 ? (
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                  មិនទាន់មានស្លាកពាក្យនៅឡើយទេ។ (គ្រប់គ្រងស្លាកពាក្យក្នុងទំព័រ Settings)
                </span>
              ) : (
                <>
                  {tagGroups.map((group) => {
                    const groupTags = availableTags.filter((t) => t.groupId === group.id);
                    if (groupTags.length === 0) return null;
                    return (
                      <div key={group.id}>
                        <span
                          style={{
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            color: 'var(--text-secondary)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            marginBottom: '0.45rem',
                          }}
                        >
                          <AppIcon name="folder" size={14} /> {group.name}
                        </span>
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          {groupTags.map((tag) => {
                            const isSelected = selectedTags.includes(tag.id);
                            return (
                              <button
                                key={tag.id}
                                type="button"
                                onClick={() => {
                                  if (isSelected) {
                                    setSelectedTags(selectedTags.filter((id) => id !== tag.id));
                                  } else {
                                    setSelectedTags([...selectedTags, tag.id]);
                                  }
                                }}
                                style={{
                                  padding: '0.36rem 0.75rem',
                                  borderRadius: '999px',
                                  fontSize: '0.82rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  background: isSelected ? tag.color : 'var(--main-bg)',
                                  color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                                  border: `1px solid ${isSelected ? tag.color : 'var(--border-color)'}`,
                                  transition: 'all 0.15s',
                                }}
                              >
                                {tag.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {(() => {
                    const ungroupedTags = availableTags.filter((t) => !t.groupId);
                    if (ungroupedTags.length === 0) return null;
                    return (
                      <div>
                        <span
                          style={{
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            color: 'var(--text-secondary)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            marginBottom: '0.45rem',
                          }}
                        >
                          <AppIcon name="tag" size={14} /> ស្លាកពាក្យផ្សេងៗ (Others)
                        </span>
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          {ungroupedTags.map((tag) => {
                            const isSelected = selectedTags.includes(tag.id);
                            return (
                              <button
                                key={tag.id}
                                type="button"
                                onClick={() => {
                                  if (isSelected) {
                                    setSelectedTags(selectedTags.filter((id) => id !== tag.id));
                                  } else {
                                    setSelectedTags([...selectedTags, tag.id]);
                                  }
                                }}
                                style={{
                                  padding: '0.36rem 0.75rem',
                                  borderRadius: '999px',
                                  fontSize: '0.82rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  background: isSelected ? tag.color : 'var(--main-bg)',
                                  color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                                  border: `1px solid ${isSelected ? tag.color : 'var(--border-color)'}`,
                                  transition: 'all 0.15s',
                                }}
                              >
                                {tag.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* MAIN FULL-WIDTH EDITOR SECTION */}
      <div className="glass-panel" style={{ padding: '0.75rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <AdvancedEditor
          content={content}
          onChange={setContent}
          embeddedCodes={embeddedCodes}
          onEmbeddedCodesChange={setEmbeddedCodes}
          placeholder="សរសេរទីនេះ..."
          editorMode={editorMode}
          onEditorModeChange={setEditorMode}
          activeTab={editorTab}
          onActiveTabChange={setEditorTab}
          printPages={printPages}
          onPrintPagesChange={setPrintPages}
          printPresets={printPresets}
          onPrintPresetsChange={setPrintPresets}
          onQuickSavePrintPresets={editingIdParam ? handleQuickSavePrintPresets : undefined}
          postId={editingIdParam || undefined}
          postCollection={editingOriginalCollection}
          postTitle={title}
          postCode={postCodeField}
          allowPostContentEdit={!isPrintOnlyTeacherMode && !isStandalonePrint}
          userRole={role}
          userId={userId}
          userName={authorName}
          isPostOwner={canEditPostBodyAndMeta}
          postAuthorName={editingPostAuthor}
          onQuickSavePrintPages={editingIdParam ? handleQuickSavePrintPages : undefined}
          attachedFiles={attachedFiles}
          onAttachedFilesChange={setAttachedFiles}
          onRemoveSavedR2Key={(key) => {
            if (isPostAttachmentR2Key(key)) {
              pendingDeleteR2KeysRef.current.add(key);
            }
          }}
          pdfFiles={pdfFiles}
          googleDocs={googleDocs}
          onOpenPdfSection={() => {
            setFocusMode(false);
            setShowPdfSection(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenGoogleDocsSection={() => {
            setFocusMode(false);
            setShowGoogleDocsSection(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      </div>

      {/* BOTTOM ACTION BAR */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '0.65rem',
          flexWrap: 'wrap',
          paddingTop: '0.25rem',
        }}
      >
        <button
          type="button"
          className="btn"
          style={{
            background: 'var(--card-bg)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-primary)',
          }}
          onClick={() => router.push(returnTo)}
        >
          បោះបង់
        </button>
        <button
          type="button"
          disabled={isSaving}
          className="btn btn-primary"
          onClick={handleSave}
          style={{ minWidth: '160px' }}
        >
          {isSaving
            ? 'កំពុងរក្សាទុក...'
            : isEditMode
            ? 'រក្សាទុក (Update)'
            : 'ផ្សព្វផ្សាយ (Publish)'}
        </button>
      </div>

      <style
        dangerouslySetInnerHTML={{
          __html: `
            .ql-container { flex: 1; overflow-y: auto; font-family: inherit !important; font-size: 1rem !important; }
            .ql-editor { min-height: 320px; padding: 1.25rem !important; }
            .ql-toolbar { border: none !important; border-bottom: 1px solid var(--border-color) !important; background: var(--bg-secondary); padding: 10px !important; }
          `,
        }}
      />
    </div>
  );
}

export default function LessonEditorPage() {
  return (
    <Suspense
      fallback={
        <div
          className="page-container"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '60vh',
            color: 'var(--text-secondary)',
          }}
        >
          កំពុងផ្ទុកទំព័រកែប្រែអត្ថបទ...
        </div>
      }
    >
      <LessonEditorPageInner />
    </Suspense>
  );
}
