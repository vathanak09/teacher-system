"use client";
import { convertDriveImageLink } from '../../../utils/driveLink';
import ImageUploadBox from '@/components/ImageUploadBox';

import { useState, useEffect, useRef, useMemo } from 'react';
import CustomDatePicker from '@/components/CustomDatePicker';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { teacherService, classService, studentService, settingsService, teachingRecordService, taskService, postService, monthlyPaymentService, homeworkR2Service } from '@/services/db';
import { formatDateToDMY } from '@/utils/dateFormatter';
import MultiSortDropdown, { type SortRule } from '@/components/MultiSortDropdown';
import ColumnHeaderControl, { ActiveColumnFiltersBar } from '@/components/table/ColumnHeaderControl';
import {
  applyColumnFilters,
  extractCascadingColumnOptions,
  setColumnFilterValues,
  sortRowsByRules,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';
import {
  usePersistedSortRules,
  sortListByRules,
  parseDateTimestampForSort,
} from '@/utils/multiSort';
import SearchClearButton from '@/components/SearchClearButton';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { useConfirm } from '@/components/ConfirmDialog';
import { AppIcon } from '@/components/AppIcons';
import ClassPhotoPrintModal from '@/components/classes/ClassPhotoPrintModal';
import StudentInfoVerifyPrintModal from '@/components/classes/StudentInfoVerifyPrintModal';
import StudentTaskTrackerModal from '@/components/classes/StudentTaskTrackerModal';
import ClassStudentPickerModal from '@/components/classes/ClassStudentPickerModal';
import CustomizableActionToolbar from '@/components/toolbar/CustomizableActionToolbar';
import { HomeworkWeekCellList } from '@/components/classes/HomeworkWeekCellList';
import {
  normalizeTaskTracker,
  sortTrackersNewestFirst,
  type ClassStudentTaskTracker,
  type TaskKind,
} from '@/components/classes/studentTaskTrackerModel';
import ClassTodoListPanel from '@/components/classes/ClassTodoListPanel';
import { useBackClose } from '@/utils/useBackClose';
import {
  MISSING_INFO_COLOR,
  MISSING_INFO_TEXT,
  getStudentMissingInfo,
  hasRealStudentPhoto,
  isBlankStudentValue,
} from '@/utils/studentMissingInfo';

// 15 Icons
const ICONS = [
  { id: 'book', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>, label: 'សៀវភៅ' },
  { id: 'monitor', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>, label: 'កុំព្យូទ័រ' },
  { id: 'music', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>, label: 'តន្ត្រី' },
  { id: 'science', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 2v7.31"></path><path d="M14 9.3V1.99"></path><path d="M8.5 2h7"></path><path d="M14 9.3a6.5 6.5 0 1 1-4 0"></path><path d="M5.52 16h12.96"></path></svg>, label: 'វិទ្យាសាស្ត្រ' },
  { id: 'globe', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>, label: 'ភូមិវិទ្យា' },
  { id: 'pen-tool', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path><circle cx="11" cy="11" r="2"></circle></svg>, label: 'គំនូរ' },
  { id: 'activity', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>, label: 'កីឡា' },
  { id: 'language', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>, label: 'ភាសា' },
  { id: 'calculator', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect><line x1="8" y1="6" x2="16" y2="6"></line><line x1="16" y1="14" x2="16" y2="18"></line><path d="M16 10h.01"></path><path d="M12 10h.01"></path><path d="M8 10h.01"></path><path d="M12 14h.01"></path><path d="M8 14h.01"></path><path d="M12 18h.01"></path><path d="M8 18h.01"></path></svg>, label: 'គណិតវិទ្យា' },
  { id: 'cpu', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="14" x2="23" y2="14"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="14" x2="4" y2="14"></line></svg>, label: 'បច្ចេកវិទ្យា' },
  { id: 'mic', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>, label: 'ការនិយាយ' },
  { id: 'star', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>, label: 'ពិសេស' },
  { id: 'award', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>, label: 'ឆ្នើម' },
  { id: 'users', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>, label: 'ក្រុម' },
  { id: 'sun', icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>, label: 'ធម្មជាតិ' }
];

// 10 Colors
const COLORS = [
  { id: 'blue', value: '#3b82f6', label: 'ខៀវ' },
  { id: 'indigo', value: '#6366f1', label: 'ខៀវចាស់' },
  { id: 'purple', value: '#8b5cf6', label: 'ស្វាយ' },
  { id: 'pink', value: '#ec4899', label: 'ផ្កាឈូក' },
  { id: 'red', value: '#ef4444', label: 'ក្រហម' },
  { id: 'orange', value: '#f97316', label: 'ទឹកក្រូច' },
  { id: 'yellow', value: '#eab308', label: 'លឿង' },
  { id: 'green', value: '#22c55e', label: 'បៃតង' },
  { id: 'teal', value: '#14b8a6', label: 'ខៀវបៃតង' },
  { id: 'slate', value: '#64748b', label: 'ប្រផេះ' }
];

export default function ClassesPage() {
  const router = useRouter();
  const confirmDialog = useConfirm();
  const [role, setRole] = useState('');
  const [userId, setUserId] = useState('');
  const [userName, setUserName] = useState('');
  const [teacherProfileId, setTeacherProfileId] = useState('');
  
  // States
  const [classes, setClasses] = useState<any[]>([]);
  const [allClasses, setAllClasses] = useState<any[]>([]);
  const [classSearchFilterInput, setClassSearchFilterInput] = useState('');
  const [classSearch, setClassSearch] = useState('');
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [allTeachers, setAllTeachers] = useState<any[]>([]);
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [isPhotoPrintOpen, setIsPhotoPrintOpen] = useState(false);
  const [isInfoVerifyPrintOpen, setIsInfoVerifyPrintOpen] = useState(false);
  const [infoVerifyInitialStudentId, setInfoVerifyInitialStudentId] = useState<string | null>(null);
  const [isStudentTaskTrackerOpen, setIsStudentTaskTrackerOpen] = useState(false);
  const [isStudentPickerOpen, setIsStudentPickerOpen] = useState(false);
  const [allTrackers, setAllTrackers] = useState<ClassStudentTaskTracker[]>([]);
  const [trackerModalOptions, setTrackerModalOptions] = useState<{
    initialTrackerId?: string | null;
    defaultOpenCreateForm?: boolean;
    defaultTaskKind?: TaskKind;
    initialViewAllClasses?: boolean;
  }>({});
  const [classEditId, setClassEditId] = useState<string | null>(null);

  // Student interaction states
  const [hoveredStudent, setHoveredStudent] = useState<any | null>(null);
  const [fullScreenPhoto, setFullScreenPhoto] = useState<string | null>(null);
  const [isEditStudentModalOpen, setIsEditStudentModalOpen] = useState(false);
  const [editStudentData, setEditStudentData] = useState<any | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isUploadSuccess, setIsUploadSuccess] = useState(false);

  // Form Fields
  const [classCodeField, setClassCodeField] = useState('');
  const [classNameField, setClassNameField] = useState('');
  const [teacherNameField, setTeacherNameField] = useState('');
  const [teacherIdField, setTeacherIdField] = useState('');
  const [academicYearField, setAcademicYearField] = useState('');
  const [shiftField, setShiftField] = useState('វេនព្រឹក');
  const [timeField, setTimeField] = useState('');
  const [descriptionField, setDescriptionField] = useState('');
  const [iconField, setIconField] = useState('book');
  const [colorField, setColorField] = useState('blue');
  const [targetLevelsField, setTargetLevelsField] = useState<string[]>([]);
  const [targetShiftsField, setTargetShiftsField] = useState<string[]>([]);
  const [autoImportStudents, setAutoImportStudents] = useState(false);
  const [allowTeacherEditStudent, setAllowTeacherEditStudent] = useState(false);
  const [booksField, setBooksField] = useState<any[]>([]);

  // Option dropdowns from settings
  const [shiftsOptions, setShiftsOptions] = useState<any[]>([]);
  const [levelsOptions, setLevelsOptions] = useState<any[]>([]);
  const [addressOptions, setAddressOptions] = useState<any[]>([]);
  const [transportOptions, setTransportOptions] = useState<any[]>([]);
  const [genderOptions, setGenderOptions] = useState<any[]>([]);
  const [statusOptions, setStatusOptions] = useState<any[]>([]);

  const [isSection1Open, setIsSection1Open] = useState(true);
  const [isSection2Open, setIsSection2Open] = useState(true);

  // Class Management View
  const [viewingClass, setViewingClass] = useState<any | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [enrolledStudentSearch, setEnrolledStudentSearch] = useState('');
  const [activeTab, setActiveTab] = useState('students');
  const [paymentYear, setPaymentYear] = useState(new Date().getFullYear());
  const [monthlyPaymentRecords, setMonthlyPaymentRecords] = useState<Record<string, Record<string, string>>>({});

  // Teaching Records State
  const [teachingRecords, setTeachingRecords] = useState<any[]>([]);
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [recordEditId, setRecordEditId] = useState<string | null>(null);
  const [recordDateField, setRecordDateField] = useState('');
  const [recordBookField, setRecordBookField] = useState('');
  const [recordPagesField, setRecordPagesField] = useState<number | ''>('');
  const [recordContentField, setRecordContentField] = useState('');
  const [recordOtherField, setRecordOtherField] = useState('');

  // Class Tasks State
  const [classTasks, setClassTasks] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);

  const [isAddStudentVisible, setIsAddStudentVisible] = useState(false);
  const [classSortRules, setClassSortRules] = usePersistedSortRules(
    'bsis_sort_rules_class_students_v1',
    [
      'level',
      'shift',
      'studentId',
      'fullName',
      'englishName',
      'gender',
      'enrollDate',
      'nextPaymentDate',
      'paymentStatus',
      'status',
      'className',
      'dob',
      'address',
      'location',
      'transport',
      'contact',
      'father',
      'mother',
      'phoneNum',
    ],
    [{ field: 'fullName', order: 'asc' }]
  );
  const [classStudentColFilters, setClassStudentColFilters] = useState<ColumnFiltersMap>({});
  const [onlyMissingClassStudents, setOnlyMissingClassStudents] = useState(false);
  const [recordSortRules, setRecordSortRules] = useState<SortRule[]>([
    { field: 'date', order: 'desc' },
  ]);
  const [recordColFilters, setRecordColFilters] = useState<ColumnFiltersMap>({});
  const [classPaymentSortRules, setClassPaymentSortRules] = useState<SortRule[]>([]);
  const [classPaymentColFilters, setClassPaymentColFilters] = useState<ColumnFiltersMap>({});
  const [classVisibleColumns, setClassVisibleColumns] = useState<string[]>([
    'level',
    'shift',
    'photo',
    'studentId',
    'fullName',
    'englishName',
    'gender',
  ]);
  const [isClassColumnDropdownOpen, setIsClassColumnDropdownOpen] = useState(false);
  const classColumnDropdownRef = useRef<HTMLDivElement>(null);
  const classStripRef = useRef<HTMLDivElement>(null);
  const classCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pendingDeepLinkRef = useRef<{ classId: string; tab: string } | null>(null);

  useBackClose(Boolean(viewingClass), () => setViewingClass(null), 'classes:detail');
  useBackClose(isClassModalOpen, () => setIsClassModalOpen(false), 'classes:class-modal');
  useBackClose(isPhotoPrintOpen, () => setIsPhotoPrintOpen(false), 'classes:photo-print');
  useBackClose(
    isInfoVerifyPrintOpen,
    () => {
      setIsInfoVerifyPrintOpen(false);
      setInfoVerifyInitialStudentId(null);
    },
    'classes:info-verify-print'
  );
  useBackClose(isStudentTaskTrackerOpen, () => setIsStudentTaskTrackerOpen(false), 'classes:student-task-tracker');
  useBackClose(isStudentPickerOpen, () => setIsStudentPickerOpen(false), 'classes:student-picker');
  useBackClose(
    isEditStudentModalOpen,
    () => {
      setIsEditStudentModalOpen(false);
      setEditStudentData(null);
    },
    'classes:edit-student'
  );
  useBackClose(isRecordModalOpen, () => setIsRecordModalOpen(false), 'classes:record-modal');
  useBackClose(Boolean(fullScreenPhoto), () => setFullScreenPhoto(null), 'classes:photo-lightbox');

  useEffect(() => {
    setEnrolledStudentSearch('');
  }, [viewingClass?.id]);

  const scrollClassStrip = (dir: 'left' | 'right') => {
    if (!classStripRef.current) return;
    classStripRef.current.scrollBy({
      left: dir === 'left' ? -520 : 520,
      behavior: 'smooth',
    });
  };

  const handleSelectClassFromDropdown = (classId: string) => {
    const found = classes.find((c) => c.id === classId);
    if (!found) return;
    setViewingClass(found);
    setTimeout(() => {
      classCardRefs.current[classId]?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }, 40);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (classColumnDropdownRef.current && !classColumnDropdownRef.current.contains(event.target as Node)) {
        setIsClassColumnDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);


  
  const loadMonthlyPayments = async () => {
    if (!viewingClass || activeTab !== 'payments') return;
    const docId = `${viewingClass.id}_${paymentYear}`;
    try {
      const doc = await monthlyPaymentService.getById(docId);
      if (doc && doc.records) {
        setMonthlyPaymentRecords(doc.records);
      } else {
        setMonthlyPaymentRecords({});
      }
    } catch (e) {
      setMonthlyPaymentRecords({});
    }
  };

  useEffect(() => {
    loadMonthlyPayments();
  }, [viewingClass?.id, paymentYear, activeTab]);

  const toggleMonthlyPayment = async (studentId: string, month: number) => {
    if (!viewingClass) return;
    const currentStatus = monthlyPaymentRecords[studentId]?.[month] || '';
    let nextStatus = 'paid';
    if (currentStatus === 'paid') nextStatus = 'unpaid';
    else if (currentStatus === 'unpaid') nextStatus = '';
    
    const newRecords = {
      ...monthlyPaymentRecords,
      [studentId]: {
        ...(monthlyPaymentRecords[studentId] || {}),
        [month]: nextStatus
      }
    };
    
    setMonthlyPaymentRecords(newRecords);
    
    const docId = `${viewingClass.id}_${paymentYear}`;
    try {
      await monthlyPaymentService.add({
        classId: viewingClass.id,
        year: paymentYear,
        records: newRecords,
        updatedAt: new Date().toISOString()
      }, docId);
    } catch (err) {
      console.error("Error saving payment", err);
    }
  };


  const handleDownloadPhoto = async (url: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `student_photo_${Date.now()}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      window.open(url, '_blank');
    }
  };

  const getFirstLetter = (name: string) => {
    if (!name) return '?';
    const parts = name.trim().split(' ');
    const lastPart = parts[parts.length - 1];
    return lastPart.charAt(0);
  };


  // Load Data
  useEffect(() => {
    const currentRole = localStorage.getItem('userRole') || '';
    const currentUserId = localStorage.getItem('userId') || '';
    const currentUserName = localStorage.getItem('userName') || '';
    const currentTeacherProfileId = localStorage.getItem('teacherProfileId') || '';
    setRole(currentRole);
    setUserId(currentUserId);
    setUserName(currentUserName);
    setTeacherProfileId(currentTeacherProfileId);

    if (currentRole !== 'admin' && currentRole !== 'teacher') {
      router.push('/dashboard');
      return;
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const deepClassId = params.get('classId') || '';
      const rawTab = params.get('tab') || '';
      const deepTab =
        rawTab === 'records' || rawTab === 'tasks' || rawTab === 'students' ? rawTab : 'students';
      if (deepClassId) {
        pendingDeepLinkRef.current = { classId: deepClassId, tab: deepTab };
      }
    } catch {
      // ignore URL parse error
    }

    // Load options from settings
    const loadSettings = async () => {
      const d = await settingsService.getById('global');
      if (d) {
           const norm = (arr: any[]) => (arr||[]).map(x => typeof x === 'string' ? {id: x} : x);
           setShiftsOptions(norm(d.appStudentShifts || []));
             setLevelsOptions(norm(d.appStudentLevels || []));
             const normStr = (arr: any[]) => (arr||[]).map(x => typeof x === 'string' ? x : x.id);
             if (d.appStudentAddresses) setAddressOptions(normStr(d.appStudentAddresses));
             if (d.appStudentTransports) setTransportOptions(normStr(d.appStudentTransports));
             if (d.appStudentGenders) setGenderOptions(normStr(d.appStudentGenders));
             if (d.appStudentStatuses) setStatusOptions(normStr(d.appStudentStatuses));
      }
    };
    loadSettings();

    // Fetch teachers list for Admin to assign
    const unsubscribeTeachers = teacherService.subscribeAll(setAllTeachers);

    const unsubscribeClasses = classService.subscribeAll((classesData) => {
      setAllClasses(classesData);
      const teacherProfileId = localStorage.getItem('teacherProfileId') || '';
      const filtered = classesData.filter((data: any) => currentRole === 'admin' || data.teacherId === teacherProfileId || data.teacherId === currentUserId || data.teacherName === currentUserName);
      setClasses(filtered);
      if (pendingDeepLinkRef.current) {
        const targetClass = filtered.find(
          (c: any) => c.id === pendingDeepLinkRef.current?.classId
        );
        if (targetClass) {
          const targetTab = pendingDeepLinkRef.current.tab || 'students';
          pendingDeepLinkRef.current = null;
          setViewingClass(targetClass);
          setActiveTab(targetTab);
          try {
            window.history.replaceState(window.history.state, '', window.location.pathname);
          } catch {
            // ignore history replace error
          }
          return;
        }
      }
      setViewingClass((prev: any) => {
        if (!prev) return prev;
        const updated = filtered.find(c => c.id === prev.id);
        return updated || prev;
      });
    });

    const unsubscribeStudents = studentService.subscribeAll((studentsData) => {
      setAllStudents(studentsData);
      setStudentsLoaded(true);
    });
    const unsubscribeRecords = teachingRecordService.subscribeAll(setTeachingRecords);
    const unsubscribeTasks = taskService.subscribeAll(setClassTasks);
    const unsubscribePosts = postService.subscribeAll(setPosts);
    const unsubscribeTrackers = homeworkR2Service.subscribeAll((items) => {
      setAllTrackers(
        sortTrackersNewestFirst(
          (items || [])
            .map(normalizeTaskTracker)
            .filter((it): it is ClassStudentTaskTracker => Boolean(it))
        )
      );
    });

    return () => {
      unsubscribeClasses();
      unsubscribeStudents();
      unsubscribeRecords();
      unsubscribeTasks();
      unsubscribePosts();
      unsubscribeTeachers();
      unsubscribeTrackers();
    };
  }, [router]);

  // CRUD Class
  const handleOpenAddClass = () => {
    setClassEditId(null);
    setClassCodeField('');
    setClassNameField('');
    setAcademicYearField('2026-2027');
    setShiftField('វេនព្រឹក');
    setTimeField('');
    setDescriptionField('');
    setIconField('book');
    setColorField('blue');
    setTargetLevelsField([]);
    setTargetShiftsField([]);
    setAutoImportStudents(false);
    setAllowTeacherEditStudent(false);
    setBooksField([]);
    
    // Auto assign teacher if role is teacher
    if (role === 'teacher') {
      setTeacherIdField(userId);
      setTeacherNameField(userName);
    } else {
      setTeacherIdField('');
      setTeacherNameField('');
    }

    setIsClassModalOpen(true);
  };

  const handleOpenEditClass = (c: any) => {
    setClassEditId(c.id);
    setClassCodeField(c.classCode || '');
    setClassNameField(c.className || '');
    setAcademicYearField(c.academicYear || '');
    setShiftField(c.shift || '');
    setTimeField(c.time || '');
    setDescriptionField(c.description || '');
    setIconField(c.icon || 'book');
    setColorField(c.color || 'blue');
    setTeacherIdField(c.teacherId || '');
    setTeacherNameField(c.teacherName || '');
    setTargetLevelsField(c.targetLevels || []);
    setTargetShiftsField(c.targetShifts || []);
    setAutoImportStudents(false);
    setAllowTeacherEditStudent(c?.allowTeacherEditStudent || false);
    setBooksField(c.books || []);
    setIsClassModalOpen(true);
  };

  const handleDeleteClass = async (id: string) => {
    if (await confirmDialog({ title: 'បញ្ជាក់ការលុបថ្នាក់រៀន', message: 'តើអ្នកពិតជាចង់លុបថ្នាក់រៀននេះមែនទេ? ទិន្នន័យសិស្សក្នុងថ្នាក់ក៏នឹងត្រូវលុបចេញពីថ្នាក់នេះដែរ។', confirmText: 'លុបថ្នាក់រៀន', variant: 'danger' })) {
      classService.delete(id);
      if (viewingClass?.id === id) setViewingClass(null);
    }
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classNameField || !academicYearField) {
      alert('សូមបំពេញឈ្មោះថ្នាក់ និងឆ្នាំសិក្សា!');
      return;
    }

    let baseStudentIds = classEditId ? (classes.find(c => c.id === classEditId)?.studentIds || (classes.find(c => c.id === classEditId)?.studentsData || []).map((s: any) => s.id)) : [];

    if (autoImportStudents) {
      const existingIds = baseStudentIds;
      const matchingStudents = allStudents.filter(s => {
        const matchLevel = targetLevelsField.length === 0 || targetLevelsField.includes(s.level);
        const matchShift = targetShiftsField.length === 0 || targetShiftsField.includes(s.shift);
        const matchStatus = s.status === 'កំពុងសិក្សា';
        return matchLevel && matchShift && matchStatus && !existingIds.includes(s.id);
      });
      if (matchingStudents.length > 0) {
        baseStudentIds = [...baseStudentIds, ...matchingStudents.map(s => s.id)];
      }
    }

    const newClass = {
      classCode: classCodeField,
      className: classNameField,
      teacherId: teacherIdField,
      teacherName: teacherNameField,
      academicYear: academicYearField,
      shift: shiftField,
      time: timeField,
      icon: iconField,
      color: colorField,
      description: descriptionField,
      targetLevels: targetLevelsField,
      targetShifts: targetShiftsField,
      studentIds: baseStudentIds,
      allowTeacherEditStudent: allowTeacherEditStudent,
      books: booksField,
    };

    if (classEditId) {
      classService.update(classEditId, newClass);
    } else {
      classService.add(newClass);
    }

    setIsClassModalOpen(false);
    if (viewingClass && classEditId === viewingClass.id) {
      setViewingClass({ ...viewingClass, ...newClass });
    }
  };

  // Manage Students in Class
  const handleAddStudentToClass = (studentId: string) => {
    if (!viewingClass) return;
    const existingIds = viewingClass.studentIds || (viewingClass.studentsData ? viewingClass.studentsData.map((s: any) => s.id) : []);
    if (existingIds.includes(studentId)) return;

    const mergedIds = [...existingIds, studentId];
    const updatedClass = { ...viewingClass, studentIds: mergedIds };
    delete updatedClass.studentsData;
    
    classService.update(viewingClass.id, updatedClass);
    setViewingClass(updatedClass);
  };

  const handleRemoveStudentFromClass = async (studentId: string) => {
    if (!viewingClass) return;
    if (await confirmDialog({ title: 'ដកសិស្សចេញពីថ្នាក់', message: 'តើអ្នកពិតជាចង់ដកសិស្សនេះចេញពីថ្នាក់មែនទេ?', confirmText: 'ដកចេញ', variant: 'danger' })) {
      const existingIds = viewingClass.studentIds || (viewingClass.studentsData ? viewingClass.studentsData.map((s: any) => s.id) : []);
      const newIds = existingIds.filter((id: string) => id !== studentId);
      const updatedClass = { ...viewingClass, studentIds: newIds };
      delete updatedClass.studentsData;
      
      classService.update(viewingClass.id, updatedClass);
      setViewingClass(updatedClass);
    }
  };

  const handlePhotoUpload = async (file: File) => {
    if (file && editStudentData) {
      try {
        setIsUploadingPhoto(true);
        setIsUploadSuccess(false);
        const { compressImage } = await import('@/utils/imageCompressor');
        const { uploadStudentPhoto } = await import('@/services/db/StorageService');
        const compressedBlob = await compressImage(file, 300, 1024);
        
        const studentName = editStudentData.englishName || editStudentData.fullName || 'student';
        const studentId = editStudentData.studentId || 'no_id';
        const formattedName = `${studentId}_${studentName}`.replace(/\s+/g, '_');
        
        const url = await uploadStudentPhoto(compressedBlob, formattedName);
        setEditStudentData({...editStudentData, photo: url});
        setIsUploadSuccess(true);
        setTimeout(() => setIsUploadSuccess(false), 3000);
      } catch (err) {
        console.error("Failed to upload photo", err);
        alert("បរាជ័យក្នុងការបញ្ចូលរូបថត។");
      } finally {
        setIsUploadingPhoto(false);
      }
    }
  };

  const calculateStudentOverallScore = async (studentId: string) => {
    if (!viewingClass) return;
    if (await confirmDialog({ title: 'ដកសិស្សចេញពីថ្នាក់', message: 'តើអ្នកពិតជាចង់ដកសិស្សនេះចេញពីថ្នាក់មែនទេ?', confirmText: 'ដកចេញ', variant: 'danger' })) {
      const existingIds = viewingClass.studentIds || (viewingClass.studentsData ? viewingClass.studentsData.map((s: any) => s.id) : []);
      const filteredIds = existingIds.filter((id: string) => id !== studentId);
      
      const updatedClass = { ...viewingClass, studentIds: filteredIds };
      delete updatedClass.studentsData;

      classService.update(viewingClass.id, updatedClass);
      setViewingClass(updatedClass);
    }
  };



  const getClassMemberIds = (cls: any): string[] =>
    cls?.studentIds || (cls?.studentsData ? cls.studentsData.map((s: any) => s.id) : []);

  const studentMap = useMemo(() => {
    const map = new Map<string, any>();
    allStudents.forEach((s: any) => {
      if (s?.id) map.set(s.id, s);
    });
    return map;
  }, [allStudents]);

  const studentClassesMap = useMemo(() => {
    const map = new Map<string, { id: string; label: string }[]>();
    allClasses.forEach((cls: any) => {
      const ids = Array.from(new Set(getClassMemberIds(cls).filter(Boolean)));
      const label = cls.className || cls.classCode || cls.id;
      ids.forEach((sid) => {
        const list = map.get(sid);
        const entry = { id: cls.id, label };
        if (list) list.push(entry);
        else map.set(sid, [entry]);
      });
    });
    return map;
  }, [allClasses]);

  const searchResults = studentSearch.trim() === '' ? [] : allStudents.filter(s => {
    const existingIds = viewingClass?.studentIds || (viewingClass?.studentsData ? viewingClass.studentsData.map((ms: any) => ms.id) : []);
    return !existingIds.includes(s.id) && 
           (s.fullName.includes(studentSearch) || s.studentId.includes(studentSearch) || (s.englishName || '').toLowerCase().includes(studentSearch.toLowerCase()));
  }).slice(0, 5);

  const enrolledStudents = viewingClass ? (
    (viewingClass.studentIds || (viewingClass.studentsData ? viewingClass.studentsData.map((s: any) => s.id) : []))
      .map((id: string) => {
        const student = allStudents.find(s => s.id === id);
        if (student) return student;
        return {
          id: id,
          isDeleted: true,
          fullName: 'សិស្សត្រូវបានលុប',
          studentId: 'N/A',
          gender: '-',
          level: '-',
          shift: '-',
          status: 'លុបចេញ'
        };
      })
  ) : [];



  const handleRequestStudentEdit = async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!editStudentData || !viewingClass) return;

      if (role === 'admin' || viewingClass?.allowTeacherEditStudent) {
         try {
           const { isDeleted, ...dataToUpdate } = editStudentData; // Remove UI-specific fields if any
           await studentService.update(editStudentData.id, dataToUpdate);
           alert('ព័ត៌មានសិស្សត្រូវបានកែប្រែដោយជោគជ័យ!');
           setIsEditStudentModalOpen(false);
           setEditStudentData(null);
         } catch (error) {
           console.error("Error updating student:", error);
           alert("មានបញ្ហាក្នុងការកែប្រែព័ត៌មាន។");
         }
         return;
      }

      alert('អ្នកមិនមានសិទ្ធិកែប្រែព័ត៌មានសិស្សទេ!');
    };
  
  const filteredClassesList = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        (c.className || '').toLowerCase().includes(q) ||
        (c.classCode || '').toLowerCase().includes(q) ||
        (c.teacherName || '').toLowerCase().includes(q)
    );
  }, [classes, classSearch]);

  const classSelectOptions = useMemo(() => {
    return classes.map((c) => {
      const count =
        c.studentsData && c.studentsData.length > 0
          ? c.studentsData.length
          : c.studentIds?.length || 0;
      const codePart = c.classCode ? ` (${c.classCode})` : '';
      const teacherPart = c.teacherName ? ` • ${c.teacherName}` : '';
      return {
        value: c.id,
        label: `${c.className || 'គ្មានឈ្មោះ'}${codePart}${teacherPart} — ${count} នាក់`,
      };
    });
  }, [classes]);

  const openTaskTrackerModal = (opts?: {
    initialTrackerId?: string | null;
    defaultOpenCreateForm?: boolean;
    defaultTaskKind?: TaskKind;
    initialViewAllClasses?: boolean;
  }) => {
    setTrackerModalOptions(opts || {});
    setIsStudentTaskTrackerOpen(true);
  };

  const trackersByClassMap = useMemo(() => {
    const map = new Map<string, ClassStudentTaskTracker[]>();
    allTrackers.forEach((t) => {
      const list = map.get(t.classId) || [];
      list.push(t);
      map.set(t.classId, list);
    });
    return map;
  }, [allTrackers]);

  const viewingClassTrackers = useMemo(
    () => (viewingClass?.id ? trackersByClassMap.get(viewingClass.id) || [] : []),
    [viewingClass, trackersByClassMap]
  );

  if (!role) return null;

  return (
    <>
      <div className="page-container animate-fade-in" style={{ display: 'flex', gap: '1.25rem', flexDirection: 'column' }}>
        
        {/* Top Section: Header + Class Selector Dropdown + Horizontal Scrollable Compact Cards */}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 'bold', color: 'var(--text-primary)', margin: 0 }}>
                ថ្នាក់រៀន
              </h1>
              <span
                style={{
                  padding: '0.18rem 0.6rem',
                  borderRadius: '999px',
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: '#3b82f6',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                }}
              >
                {filteredClassesList.length} / {classes.length} ថ្នាក់
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', flex: '1 1 auto', justifyContent: 'flex-end' }}>
              {/* Dropdown List to Quickly Select a Class */}
              <div style={{ minWidth: '250px', maxWidth: '340px', flex: '1 1 250px' }}>
                <CustomSelectDropdown
                  value={viewingClass?.id || ''}
                  onChange={handleSelectClassFromDropdown}
                  placeholder="ជ្រើសរើសថ្នាក់រៀន..."
                  searchable
                  searchPlaceholder="ស្វែងរកថ្នាក់ ឬគ្រូ..."
                  menuMinWidth={310}
                  options={classSelectOptions}
                />
              </div>

              {/* Quick Filter Input for Horizontal Strip */}
              <div style={{ minWidth: '180px', maxWidth: '230px', flex: '0 1 210px', position: 'relative' }}>
                <input
                  type="text"
                  placeholder="ច្រោះកាតថ្នាក់..."
                  value={classSearch}
                  onChange={(e) => setClassSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.48rem 1.85rem 0.48rem 0.85rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--card-bg)',
                    color: 'var(--text-primary)',
                    fontSize: '0.88rem',
                    outline: 'none',
                  }}
                />
                <SearchClearButton
                  visible={Boolean(classSearch)}
                  onClear={() => setClassSearch('')}
                  title="សម្អាតការស្វែងរក"
                />
              </div>

              {/* Left / Right Scroll Controls for Horizontal Strip */}
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <button
                  type="button"
                  onClick={() => scrollClassStrip('left')}
                  title="រំកិលទៅឆ្វេង"
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--card-bg)',
                    color: 'var(--text-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="chevron-left" size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollClassStrip('right')}
                  title="រំកិលទៅស្តាំ"
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--card-bg)',
                    color: 'var(--text-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon name="chevron-right" size={16} />
                </button>
              </div>

              <CustomizableActionToolbar
                toolbarKey="classes_top"
                title="របារខាងលើ (ទំព័រថ្នាក់រៀន)"
                isAdmin={role === 'admin'}
                style={{ justifyContent: 'flex-end' }}
                items={[
                  {
                    id: 'photo_print',
                    label: 'ព្រីនរូបថត (A4)',
                    accentColor: '#2563eb',
                    icon: <AppIcon name="camera" size={15} />,
                    renderButton: () => (
                      <button
                        type="button"
                        onClick={() => setIsPhotoPrintOpen(true)}
                        disabled={classes.length === 0}
                        style={{
                          padding: '0.48rem 0.9rem',
                          background: 'rgba(37, 99, 235, 0.12)',
                          color: '#2563eb',
                          border: '1px solid rgba(37, 99, 235, 0.35)',
                          borderRadius: '10px',
                          cursor: classes.length === 0 ? 'not-allowed' : 'pointer',
                          fontWeight: 700,
                          fontSize: '0.86rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          whiteSpace: 'nowrap',
                          opacity: classes.length === 0 ? 0.5 : 1,
                        }}
                        title="រៀបចំ និងព្រីនរូបថតសិស្សក្នុងថ្នាក់លើក្រដាស A4"
                      >
                        <AppIcon name="camera" size={16} />
                        <span className="class-btn-full">ព្រីនរូបថត (A4)</span>
                        <span className="class-btn-short">រូបថត</span>
                      </button>
                    ),
                  },
                  {
                    id: 'verify_print',
                    label: 'ព្រីនផ្ទៀងផ្ទាត់ (A6)',
                    accentColor: '#7c3aed',
                    icon: <AppIcon name="file-text" size={15} />,
                    renderButton: () => (
                      <button
                        type="button"
                        onClick={() => {
                          setInfoVerifyInitialStudentId(null);
                          setIsInfoVerifyPrintOpen(true);
                        }}
                        disabled={classes.length === 0}
                        style={{
                          padding: '0.48rem 0.9rem',
                          background: 'rgba(139, 92, 246, 0.12)',
                          color: '#7c3aed',
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: 'rgba(139, 92, 246, 0.35)',
                          borderRadius: '10px',
                          cursor: classes.length === 0 ? 'not-allowed' : 'pointer',
                          fontWeight: 700,
                          fontSize: '0.86rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          whiteSpace: 'nowrap',
                          opacity: classes.length === 0 ? 0.5 : 1,
                        }}
                        title="ព្រីនប័ណ្ណផ្ទៀងផ្ទាត់ព័ត៌មានសិស្សទំហំ A6 (4/ទំព័រ A4) មានប្រអប់សរសេរដៃសម្រាប់ព័ត៌មានខ្វះ"
                      >
                        <AppIcon name="file-text" size={16} />
                        <span className="class-btn-full">ព្រីនផ្ទៀងផ្ទាត់ (A6)</span>
                        <span className="class-btn-short">ផ្ទៀងផ្ទាត់</span>
                      </button>
                    ),
                  },
                  {
                    id: 'task_tracker',
                    label: 'តាមដានការងារសិស្ស',
                    accentColor: '#4f46e5',
                    icon: <AppIcon name="clipboard-check" size={15} />,
                    renderButton: () => (
                      <button
                        type="button"
                        onClick={() =>
                          openTaskTrackerModal({
                            initialViewAllClasses: role === 'admin',
                          })
                        }
                        disabled={classes.length === 0}
                        style={{
                          padding: '0.48rem 0.9rem',
                          background: 'rgba(99, 102, 241, 0.14)',
                          color: '#4f46e5',
                          border: '1px solid rgba(99, 102, 241, 0.38)',
                          borderRadius: '10px',
                          cursor: classes.length === 0 ? 'not-allowed' : 'pointer',
                          fontWeight: 700,
                          fontSize: '0.86rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          whiteSpace: 'nowrap',
                          opacity: classes.length === 0 ? 0.5 : 1,
                        }}
                        title="បើកផ្ទាំងតាមដានការងារសិស្ស (Check + 1/2/3 Column + Screenshot)"
                      >
                        <AppIcon name="clipboard-check" size={16} />
                        <span className="class-btn-full">តាមដានការងារសិស្ស</span>
                        <span className="class-btn-short">តាមដាន</span>
                      </button>
                    ),
                  },
                  {
                    id: 'student_picker',
                    label: 'ហៅឈ្មោះសិស្ស និងចែកក្រុម',
                    accentColor: '#db2777',
                    icon: <AppIcon name="disc" size={15} />,
                    renderButton: () => (
                      <button
                        type="button"
                        onClick={() => setIsStudentPickerOpen(true)}
                        disabled={classes.length === 0}
                        style={{
                          padding: '0.48rem 0.9rem',
                          background: 'rgba(236, 72, 153, 0.12)',
                          color: '#db2777',
                          border: '1px solid rgba(236, 72, 153, 0.38)',
                          borderRadius: '10px',
                          cursor: classes.length === 0 ? 'not-allowed' : 'pointer',
                          fontWeight: 700,
                          fontSize: '0.86rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          whiteSpace: 'nowrap',
                          opacity: classes.length === 0 ? 0.5 : 1,
                        }}
                        title="កង់រង្វិល ក្រឡុកឈ្មោះ ប្រណាំង និងចែកក្រុមសិស្សក្នុងថ្នាក់"
                      >
                        <AppIcon name="disc" size={16} />
                        <span className="class-btn-full">ហៅឈ្មោះសិស្ស និងចែកក្រុម</span>
                        <span className="class-btn-short">ហៅ & ចែកក្រុម</span>
                      </button>
                    ),
                  },
                  {
                    id: 'create_class',
                    label: 'បង្កើតថ្នាក់',
                    accentColor: 'var(--primary-color)',
                    icon: <AppIcon name="plus" size={15} />,
                    renderButton: () => (
                      <button
                        onClick={handleOpenAddClass}
                        style={{
                          padding: '0.48rem 0.95rem',
                          background: 'var(--primary-color)',
                          color: 'white',
                          border: 'none',
                          borderRadius: '10px',
                          cursor: 'pointer',
                          fontWeight: 600,
                          fontSize: '0.88rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="12" y1="5" x2="12" y2="19"></line>
                          <line x1="5" y1="12" x2="19" y2="12"></line>
                        </svg>
                        បង្កើតថ្នាក់
                      </button>
                    ),
                  },
                ]}
              />
            </div>
          </div>

          {/* Horizontal Scrollable Compact Class Cards */}
          <div
            ref={classStripRef}
            style={{
              display: 'flex',
              flexDirection: 'row',
              gap: '0.75rem',
              overflowX: 'auto',
              padding: '0.2rem 0.15rem 0.65rem',
              scrollBehavior: 'smooth',
              WebkitOverflowScrolling: 'touch',
            }}
          >
            {filteredClassesList.map((c) => {
              const IconComp = ICONS.find((i) => i.id === c.icon)?.icon || ICONS[0].icon;
              const colorHex = COLORS.find((co) => co.id === c.color)?.value || COLORS[0].value;
              const isActive = viewingClass?.id === c.id;
              const studentCount =
                c.studentsData && c.studentsData.length > 0
                  ? c.studentsData.length
                  : c.studentIds?.length || 0;

              return (
                <div
                  key={c.id}
                  ref={(el) => {
                    classCardRefs.current[c.id] = el;
                  }}
                  className={`glass-panel ${isActive ? 'active-class' : ''}`}
                  style={{
                    flex: '0 0 248px',
                    width: '248px',
                    padding: '0.75rem 0.85rem',
                    borderRadius: '12px',
                    cursor: 'pointer',
                    borderStyle: 'solid',
                    borderWidth: isActive ? '2px 2px 2px 5px' : '1px 1px 1px 4px',
                    borderColor: isActive
                      ? colorHex
                      : `var(--border-color) var(--border-color) var(--border-color) ${colorHex}`,
                    boxShadow: isActive ? `0 6px 18px ${colorHex}28` : undefined,
                    transition: 'all 0.2s ease',
                    position: 'relative',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.45rem',
                  }}
                  onClick={() => setViewingClass(c)}
                >
                  {/* Subtle Background Icon */}
                  <div
                    style={{
                      position: 'absolute',
                      right: '-8px',
                      bottom: '-8px',
                      opacity: 0.05,
                      transform: 'scale(2.4)',
                      pointerEvents: 'none',
                    }}
                  >
                    {IconComp}
                  </div>

                  {/* Card Top: Icon + Full Class Name & Code (Edit/Delete moved into Class Details header) */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.55rem',
                      position: 'relative',
                      zIndex: 1,
                    }}
                  >
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '9px',
                        background: `${colorHex}18`,
                        color: colorHex,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '0.05rem',
                        transform: 'scale(0.85)',
                      }}
                    >
                      {IconComp}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.32rem' }}>
                        <h3
                          style={{
                            fontSize: '0.95rem',
                            fontWeight: 700,
                            color: 'var(--text-primary)',
                            margin: 0,
                            lineHeight: 1.3,
                            wordBreak: 'break-word',
                          }}
                        >
                          {c.className}
                        </h3>
                        {c.classCode && (
                          <span
                            style={{
                              padding: '0.08rem 0.35rem',
                              background: 'var(--bg-secondary)',
                              borderRadius: '4px',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              color: 'var(--text-secondary)',
                              flexShrink: 0,
                            }}
                          >
                            {c.classCode}
                          </span>
                        )}
                      </div>
                      <p
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-secondary)',
                          margin: '0.15rem 0 0',
                          lineHeight: 1.25,
                        }}
                      >
                        {c.shift || c.academicYear}
                        {c.time ? ` • ${c.time}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Card Middle: Teacher + Student Count */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.4rem',
                      fontSize: '0.78rem',
                      position: 'relative',
                      zIndex: 1,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
                      <div
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          background: 'var(--bg-secondary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                          <circle cx="12" cy="7" r="4"></circle>
                        </svg>
                      </div>
                      <span
                        style={{
                          color: 'var(--text-primary)',
                          fontWeight: 500,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {c.teacherName || 'មិនទាន់កំណត់'}
                      </span>
                    </div>
                    <span
                      style={{
                        padding: '0.1rem 0.45rem',
                        borderRadius: '999px',
                        background: `${colorHex}15`,
                        color: colorHex,
                        fontWeight: 700,
                        fontSize: '0.73rem',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      {studentCount} នាក់
                    </span>
                  </div>

                  {/* Deleted / Dropped Out / Multi-Class Student Alerts (Compact) */}
                  {(() => {
                    const memberIds = Array.from(new Set(getClassMemberIds(c).filter(Boolean)));
                    let deletedFromMainCount = 0;
                    let droppedOutCount = 0;
                    let multiClassCount = 0;
                    memberIds.forEach((sid) => {
                      const st = studentMap.get(sid);
                      if (studentsLoaded) {
                        if (!st) deletedFromMainCount++;
                        else if (st.status === 'ឈប់រៀន') droppedOutCount++;
                      }
                      if ((studentClassesMap.get(sid)?.length || 0) > 1) {
                        multiClassCount++;
                      }
                    });
                    if (deletedFromMainCount === 0 && droppedOutCount === 0 && multiClassCount === 0) {
                      return null;
                    }
                    return (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', position: 'relative', zIndex: 1 }}>
                        {deletedFromMainCount > 0 && (
                          <span
                            style={{
                              padding: '0.08rem 0.4rem',
                              borderRadius: '999px',
                              fontSize: '0.66rem',
                              fontWeight: 600,
                              background: 'rgba(239, 68, 68, 0.12)',
                              color: '#ef4444',
                              border: '1px solid rgba(239, 68, 68, 0.25)',
                            }}
                            title="សិស្សដែលត្រូវបានលុបចេញពីបញ្ជីធំ ប៉ុន្តែនៅក្នុងថ្នាក់មិនទាន់បានលុប"
                          >
                            លុប៖ {deletedFromMainCount}
                          </span>
                        )}
                        {droppedOutCount > 0 && (
                          <span
                            style={{
                              padding: '0.08rem 0.4rem',
                              borderRadius: '999px',
                              fontSize: '0.66rem',
                              fontWeight: 600,
                              background: 'rgba(245, 158, 11, 0.12)',
                              color: '#d97706',
                              border: '1px solid rgba(245, 158, 11, 0.25)',
                            }}
                            title="សិស្សមានស្ថានភាពឈប់រៀន ប៉ុន្តែនៅក្នុងថ្នាក់មិនទាន់បានលុប"
                          >
                            ឈប់៖ {droppedOutCount}
                          </span>
                        )}
                        {multiClassCount > 0 && (
                          <span
                            style={{
                              padding: '0.08rem 0.4rem',
                              borderRadius: '999px',
                              fontSize: '0.66rem',
                              fontWeight: 600,
                              background: 'rgba(139, 92, 246, 0.12)',
                              color: '#7c3aed',
                              border: '1px solid rgba(139, 92, 246, 0.25)',
                            }}
                            title="សិស្សដែលមានឈ្មោះនៅក្នុងថ្នាក់លើសពីមួយថ្នាក់"
                          >
                            លើស១ថ្នាក់៖ {multiClassCount}
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  {/* Class Homework Count Pill */}
                  {(() => {
                    const clsHwList = trackersByClassMap.get(c.id) || [];
                    if (clsHwList.length === 0) return null;
                    const hwOnly = clsHwList.filter((t) => t.taskKind === 'homework').length;
                    return (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', position: 'relative', zIndex: 1 }}>
                        <span
                          style={{
                            padding: '0.06rem 0.42rem',
                            borderRadius: '999px',
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            background: 'rgba(37, 99, 235, 0.12)',
                            color: '#2563eb',
                            border: '1px solid rgba(37, 99, 235, 0.25)',
                          }}
                        >
                          📚 {hwOnly > 0 ? `${hwOnly} Homework` : `${clsHwList.length} ការងារ`}
                        </span>
                      </div>
                    );
                  })()}

                  {/* Book Progress (Compact) */}
                  {(() => {
                    if (!c.books || c.books.length === 0) return null;
                    const classRecords = teachingRecords.filter((r: any) => r.classId === c.id);
                    let totalBookPages = 0;
                    let totalTaughtPages = 0;
                    c.books.forEach((b: any) => {
                      if (b.totalPages > 0) {
                        totalBookPages += b.totalPages;
                        const bookRecords = classRecords.filter((r: any) => r.bookId === b.id);
                        if (bookRecords.length > 0) {
                          const maxPages = Math.max(...bookRecords.map((r: any) => Number(r.pages) || 0));
                          totalTaughtPages += maxPages;
                        }
                      }
                    });
                    if (totalBookPages === 0) return null;
                    const percent = Math.min(100, Math.round((totalTaughtPages / totalBookPages) * 100));
                    return (
                      <div style={{ position: 'relative', zIndex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: '0.18rem' }}>
                          <span>វឌ្ឍនភាព</span>
                          <span style={{ fontWeight: 700, color: colorHex }}>{percent}%</span>
                        </div>
                        <div style={{ width: '100%', height: '4px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${percent}%`, background: colorHex, borderRadius: '3px', transition: 'width 0.5s ease' }}></div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
            {filteredClassesList.length === 0 && (
              <div style={{ width: '100%', padding: '1.25rem', textAlign: 'center', color: 'var(--text-secondary)', background: 'var(--bg-secondary)', borderRadius: '12px', fontSize: '0.9rem' }}>
                មិនទាន់មានថ្នាក់រៀនទេ
              </div>
            )}
          </div>
        </div>

        {/* Bottom Full-Width Section: Class Details & Student Management */}
        <div style={{ width: '100%', minWidth: 0 }}>
          {viewingClass ? (
            <div className="glass-panel class-detail-panel" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: '600px' }}>
              <div className="class-detail-header" style={{ background: `${COLORS.find(c => c.id === viewingClass.color)?.value || COLORS[0].value}15` }}>
                <div style={{ flex: '1 1 220px', minWidth: 0, maxWidth: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', marginBottom: '0.4rem', minWidth: 0 }}>
                    <div style={{ color: COLORS.find(c => c.id === viewingClass.color)?.value || COLORS[0].value, flexShrink: 0 }}>
                       {ICONS.find(i => i.id === viewingClass.icon)?.icon || ICONS[0].icon}
                    </div>
                    <h2 style={{ fontSize: '1.35rem', fontWeight: 'bold', color: 'var(--text-primary)', margin: 0, wordBreak: 'break-word' }}>ថ្នាក់ {viewingClass.className} {viewingClass.classCode && `(${viewingClass.classCode})`}</h2>
                  </div>
                  <p style={{ color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center', margin: 0, fontSize: '0.88rem' }}>
                    <span><strong style={{ color: 'var(--text-primary)' }}>គ្រូ៖</strong> {viewingClass.teacherName || 'មិនទាន់កំណត់'}</span>
                    <span>•</span>
                    <span><strong style={{ color: 'var(--text-primary)' }}>ម៉ោង៖</strong> {viewingClass.time || 'មិនទាន់កំណត់'}</span>
                    <span>•</span>
                    <span>{viewingClass.shift}</span>
                  </p>
                  {viewingClass.description && <p style={{ color: 'var(--text-secondary)', marginTop: '0.45rem', marginBottom: 0, fontStyle: 'italic' }}>{viewingClass.description}</p>}
                </div>

                {/* Class Print Photos, Verify, Task Tracker, Edit & Delete Actions inside Class Detail Header */}
                <CustomizableActionToolbar
                  toolbarKey="classes_detail"
                  title="ប៊ូតុងក្នុងព័ត៌មានលម្អិតថ្នាក់រៀន"
                  isAdmin={role === 'admin'}
                  className="class-detail-actions"
                  items={[
                    {
                      id: 'photo_print',
                      label: 'ព្រីនរូបថត A4',
                      accentColor: '#059669',
                      icon: <AppIcon name="printer" size={14} />,
                      renderButton: () => (
                        <button
                          type="button"
                          onClick={() => setIsPhotoPrintOpen(true)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.78rem',
                            background: 'rgba(16, 185, 129, 0.14)',
                            color: '#059669',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'rgba(16, 185, 129, 0.38)',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            whiteSpace: 'nowrap',
                          }}
                          title="ព្រីនបញ្ជីរូបថតសិស្សថ្នាក់នេះលើក្រដាស A4"
                        >
                          <AppIcon name="printer" size={14} />
                          <span className="class-btn-full">ព្រីនរូបថត A4</span>
                          <span className="class-btn-short">រូប A4</span>
                        </button>
                      ),
                    },
                    {
                      id: 'verify_print',
                      label: 'ព្រីនផ្ទៀងផ្ទាត់ A6',
                      accentColor: '#7c3aed',
                      icon: <AppIcon name="file-text" size={14} />,
                      renderButton: () => (
                        <button
                          type="button"
                          onClick={() => {
                            setInfoVerifyInitialStudentId(null);
                            setIsInfoVerifyPrintOpen(true);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.78rem',
                            background: 'rgba(139, 92, 246, 0.14)',
                            color: '#7c3aed',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'rgba(139, 92, 246, 0.38)',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            whiteSpace: 'nowrap',
                          }}
                          title="ព្រីនប័ណ្ណផ្ទៀងផ្ទាត់ព័ត៌មានសិស្សទំហំ A6 លើក្រដាស A4 (មានប្រអប់សរសេរដៃសម្រាប់ព័ត៌មានខ្វះ)"
                        >
                          <AppIcon name="file-text" size={14} />
                          <span className="class-btn-full">ព្រីនផ្ទៀងផ្ទាត់ A6</span>
                          <span className="class-btn-short">ផ្ទៀងផ្ទាត់</span>
                        </button>
                      ),
                    },
                    {
                      id: 'task_tracker',
                      label: 'តាមដានការងារសិស្ស',
                      accentColor: '#4f46e5',
                      icon: <AppIcon name="clipboard-check" size={14} />,
                      renderButton: () => (
                        <button
                          type="button"
                          onClick={() => openTaskTrackerModal({})}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.78rem',
                            background: 'rgba(99, 102, 241, 0.14)',
                            color: '#4f46e5',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'rgba(99, 102, 241, 0.38)',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            whiteSpace: 'nowrap',
                          }}
                          title="តាមដានការងារសិស្សក្នុងថ្នាក់នេះ (Check + 1/2/3 Column + Screenshot)"
                        >
                          <AppIcon name="clipboard-check" size={14} />
                          <span className="class-btn-full">តាមដានការងារសិស្ស</span>
                          <span className="class-btn-short">តាមដាន</span>
                        </button>
                      ),
                    },
                    {
                      id: 'student_picker',
                      label: 'ហៅឈ្មោះសិស្ស និងចែកក្រុម',
                      accentColor: '#db2777',
                      icon: <AppIcon name="disc" size={14} />,
                      renderButton: () => (
                        <button
                          type="button"
                          onClick={() => setIsStudentPickerOpen(true)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.78rem',
                            background: 'rgba(236, 72, 153, 0.13)',
                            color: '#db2777',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'rgba(236, 72, 153, 0.38)',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            whiteSpace: 'nowrap',
                          }}
                          title="ហៅឈ្មោះសិស្ស (កង់រង្វិល ក្រឡុកឈ្មោះ ប្រណាំង) និងចែកក្រុមថ្នាក់នេះ"
                        >
                          <AppIcon name="disc" size={14} />
                          <span className="class-btn-full">ហៅឈ្មោះសិស្ស និងចែកក្រុម</span>
                          <span className="class-btn-short">ហៅ & ចែកក្រុម</span>
                        </button>
                      ),
                    },
                    {
                      id: 'edit_class',
                      label: 'កែប្រែថ្នាក់',
                      accentColor: '#2563eb',
                      icon: <AppIcon name="edit" size={14} />,
                      renderButton: () => (
                        <button
                          type="button"
                          onClick={() => handleOpenEditClass(viewingClass)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.78rem',
                            background: 'rgba(59, 130, 246, 0.14)',
                            color: '#2563eb',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'rgba(59, 130, 246, 0.35)',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            whiteSpace: 'nowrap',
                          }}
                          title="កែប្រែថ្នាក់"
                        >
                          <AppIcon name="edit" size={14} />
                          <span className="class-btn-full">កែប្រែថ្នាក់</span>
                          <span className="class-btn-short">កែ</span>
                        </button>
                      ),
                    },
                    {
                      id: 'delete_class',
                      label: 'លុបថ្នាក់',
                      accentColor: '#dc2626',
                      icon: <AppIcon name="trash" size={14} />,
                      renderButton: () => (
                        <button
                          type="button"
                          onClick={() => handleDeleteClass(viewingClass.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.78rem',
                            background: 'rgba(239, 68, 68, 0.12)',
                            color: '#dc2626',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            borderColor: 'rgba(239, 68, 68, 0.35)',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            whiteSpace: 'nowrap',
                          }}
                          title="លុបថ្នាក់"
                        >
                          <AppIcon name="trash" size={14} />
                          <span className="class-btn-full">លុបថ្នាក់</span>
                          <span className="class-btn-short">លុប</span>
                        </button>
                      ),
                    },
                  ]}
                />
              </div>
              
              <div style={{ borderBottom: '1px solid var(--border-color)', display: 'flex' }}>
                <button 
                  onClick={() => setActiveTab('students')}
                  style={{ padding: '0.85rem 1.25rem', background: 'transparent', border: 'none', borderBottom: activeTab === 'students' ? '2px solid var(--primary-color)' : '2px solid transparent', color: activeTab === 'students' ? 'var(--primary-color)' : 'var(--text-secondary)', fontWeight: activeTab === 'students' ? '600' : '500', cursor: 'pointer', outline: 'none' }}
                >
                  បញ្ជីសិស្ស
                </button>
                <button 
                  onClick={() => setActiveTab('records')}
                  style={{ padding: '0.85rem 1.25rem', background: 'transparent', border: 'none', borderBottom: activeTab === 'records' ? '2px solid var(--primary-color)' : '2px solid transparent', color: activeTab === 'records' ? 'var(--primary-color)' : 'var(--text-secondary)', fontWeight: activeTab === 'records' ? '600' : '500', cursor: 'pointer', outline: 'none' }}
                >
                  កំណត់ត្រាបង្រៀន
                </button>
                <button 
                  onClick={() => setActiveTab('tasks')}
                  style={{ padding: '0.85rem 1.25rem', background: 'transparent', border: 'none', borderBottom: activeTab === 'tasks' ? '2px solid var(--primary-color)' : '2px solid transparent', color: activeTab === 'tasks' ? 'var(--primary-color)' : 'var(--text-secondary)', fontWeight: activeTab === 'tasks' ? '600' : '500', cursor: 'pointer', outline: 'none' }}
                >
                  កិច្ចការ{viewingClassTrackers.length > 0 ? ` (${viewingClassTrackers.length})` : ''}
                </button>
              </div>

              <div className={`class-tab-body${activeTab === 'students' ? ' class-tab-body-students' : ''}`}>
                {activeTab === 'students' && (
                  <>
                {/* Search & Add Students (Toggled) */}
                {isAddStudentVisible && (
                  <div className="class-tab-controls-pad" style={{ marginBottom: '1.25rem' }}>
                    <div style={{ position: 'relative', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                        <label style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', margin: 0 }}>បន្ថែមសិស្សចូលថ្នាក់</label>
                        <button onClick={() => setIsAddStudentVisible(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>
                      </div>
                      <div style={{ position: 'relative' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="2" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }}><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                        <input 
                          type="text" 
                          placeholder="វាយឈ្មោះ (ខ្មែរ / English) ឬអត្តលេខសិស្ស ដើម្បីបន្ថែម..." 
                          value={studentSearch}
                          onChange={(e) => setStudentSearch(e.target.value)}
                          style={{ width: '100%', padding: '0.75rem 2.2rem 0.75rem 2.65rem', borderRadius: '10px', border: '1px solid var(--primary-color)', background: 'var(--modal-bg)', color: 'var(--text-primary)', fontSize: '0.92rem' }}
                        />
                        <SearchClearButton
                          visible={Boolean(studentSearch)}
                          onClear={() => setStudentSearch('')}
                          rightOffset="0.55rem"
                          title="សម្អាតការស្វែងរក"
                        />
                      </div>

                      {/* Search Results Dropdown */}
                      {studentSearch.trim() !== '' && (
                        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '0.5rem', background: 'var(--modal-bg)', border: '1px solid var(--border-color)', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.1)', zIndex: 20, overflow: 'hidden' }}>
                          {searchResults.length > 0 ? (
                            searchResults.map(s => (
                              <div key={s.id} style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} className="table-row-hover">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--bg-secondary)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                    {s.photo && String(s.photo).trim() !== '' ? <img src={convertDriveImageLink(s.photo)} alt={s.fullName} onClick={() => setFullScreenPhoto(convertDriveImageLink(s.photo))} style={{ cursor: 'pointer',  width: '100%', height: '100%', objectFit: 'cover' }} /> : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>}
                                  </div>
                                  <div>
                                    <p style={{ fontWeight: '600', color: 'var(--text-primary)', marginBottom: '0.12rem', fontSize: '0.9rem' }}>
                                      {s.fullName}{s.englishName ? ` • ${s.englishName}` : ''} ({s.studentId})
                                    </p>
                                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{s.level || '-'} • {s.shift || '-'} • {s.gender}</p>
                                  </div>
                                </div>
                                <button 
                                  onClick={() => { handleAddStudentToClass(s.id); setStudentSearch(''); }}
                                  style={{ padding: '0.4rem 0.85rem', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', border: '1px solid #10b981', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
                                >
                                  + បញ្ចូល
                                </button>
                              </div>
                            ))
                          ) : (
                            <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                              រកមិនឃើញសិស្សឈ្មោះនេះទេ (ឬសិស្សនេះមានក្នុងថ្នាក់រួចហើយ)
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Advanced Student List Table Controls */}
                {(() => {
                  const COLUMN_DEFS = [
                    { id: 'level', label: 'កម្រិត', title: 'កម្រិតសិក្សា' },
                    { id: 'shift', label: 'វេន', title: 'វេន' },
                    { id: 'photo', label: 'រូបថត', title: 'រូបថត' },
                    { id: 'studentId', label: 'អត្តលេខ', title: 'អត្តលេខ' },
                    { id: 'fullName', label: 'ឈ្មោះ', title: 'ឈ្មោះពេញ' },
                    { id: 'englishName', label: 'ឈ្មោះអង់គ្លេស', title: 'ឈ្មោះអង់គ្លេស' },
                    { id: 'gender', label: 'ភេទ', title: 'ភេទ' },
                    { id: 'enrollDate', label: 'ថ្ងៃចូលរៀន', title: 'ថ្ងៃចូលរៀន' },
                    { id: 'nextPaymentDate', label: 'ថ្ងៃបង់បន្ទាប់', title: 'ថ្ងៃបង់បន្ទាប់' },
                    { id: 'paymentStatus', label: 'ស្ថានភាពបង់ប្រាក់', title: 'ស្ថានភាពបង់ប្រាក់' },
                    { id: 'status', label: 'ស្ថានភាព', title: 'ស្ថានភាព' },
                    { id: 'className', label: 'ថ្នាក់', title: 'ថ្នាក់' },
                    { id: 'dob', label: 'ថ្ងៃខែឆ្នាំកំណើត', title: 'ថ្ងៃខែឆ្នាំកំណើត' },
                    { id: 'address', label: 'អាសយដ្ឋាន', title: 'អាសយដ្ឋាន' },
                    { id: 'location', label: 'ទីតាំង', title: 'ទីតាំង' },
                    { id: 'transport', label: 'មធ្យោបាយ', title: 'មធ្យោបាយ' },
                    { id: 'contact', label: 'ទំនាក់ទំនង', title: 'ទំនាក់ទំនង' },
                    { id: 'father', label: 'ឈ្មោះឪពុក', title: 'ឈ្មោះឪពុក' },
                    { id: 'mother', label: 'ឈ្មោះម្តាយ', title: 'ឈ្មោះម្តាយ' },
                    { id: 'phoneNum', label: 'លេខទូរស័ព្ទ', title: 'លេខទូរស័ព្ទ' },
                  ] as const;

                  const maleCount = enrolledStudents.filter((s: any) => s.gender === 'ប្រុស').length;
                  const femaleCount = enrolledStudents.filter((s: any) => s.gender === 'ស្រី').length;
                  const missingStudentsCount = enrolledStudents.filter(
                    (s: any) => getStudentMissingInfo(s).count > 0
                  ).length;

                  const normalizedQuery = enrolledStudentSearch.trim().toLowerCase();
                  const filteredEnrolledStudents = enrolledStudents.filter((s: any) => {
                    if (onlyMissingClassStudents && getStudentMissingInfo(s).count === 0) {
                      return false;
                    }
                    if (!normalizedQuery) return true;
                    const khName = String(s.fullName || '').toLowerCase();
                    const enName = String(s.englishName || '').toLowerCase();
                    const sid = String(s.studentId || '').toLowerCase();
                    return (
                      khName.includes(normalizedQuery) ||
                      enName.includes(normalizedQuery) ||
                      sid.includes(normalizedQuery)
                    );
                  });
                  
                  const classStudentColExtractors: Record<string, (s: any) => unknown> = {};
                  const classStudentColLabels: Record<string, string> = {};
                  for (const col of COLUMN_DEFS) {
                    classStudentColLabels[col.id] = col.label;
                    if (col.id === 'photo') continue;
                    classStudentColExtractors[col.id] = (s: any) => {
                      if (col.id === 'enrollDate' || col.id === 'nextPaymentDate' || col.id === 'dob') {
                        return s[col.id] ? formatDateToDMY(s[col.id]) : '';
                      }
                      return s[col.id] ?? '';
                    };
                  }

                  const colFilteredEnrolled = applyColumnFilters(
                    filteredEnrolledStudents,
                    classStudentColFilters,
                    classStudentColExtractors
                  );

                  const sortedEnrolledStudents = sortListByRules(
                    colFilteredEnrolled,
                    classSortRules,
                    (s: any, field: string) => {
                      if (field === 'enrollDate' || field === 'nextPaymentDate' || field === 'dob') {
                        return parseDateTimestampForSort(s[field]);
                      }
                      return s[field] ?? '';
                    }
                  );

                  const toggleClassColumn = (colId: string) => {
                    if (classVisibleColumns.includes(colId)) {
                      setClassVisibleColumns(classVisibleColumns.filter(c => c !== colId));
                    } else {
                      setClassVisibleColumns([...classVisibleColumns, colId]);
                    }
                  };

                  const setSummaryView = () => setClassVisibleColumns(['level', 'shift', 'photo', 'fullName', 'englishName', 'gender']);
                  const setFullView = () => setClassVisibleColumns(COLUMN_DEFS.map(c => c.id));

                  const orderedVisibleCols = COLUMN_DEFS.filter(c => classVisibleColumns.includes(c.id));
                  const activeProfileStudent = hoveredStudent
                    ? enrolledStudents.find((st: any) => st.id === hoveredStudent) || null
                    : null;

                  const handleDownloadClassCSV = () => {
                    const exportCols = orderedVisibleCols.filter(c => c.id !== 'photo');
                    const headers = ['ល.រ', ...exportCols.map(c => c.label)];

                    const rows = sortedEnrolledStudents.map((s: any, idx: number) => {
                      const rowData: string[] = [(idx + 1).toString()];
                      exportCols.forEach(col => {
                        rowData.push('"' + String(s[col.id] || '').replace(/"/g, '""') + '"');
                      });
                      return rowData.join(',');
                    });

                    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + headers.join(',') + '\n' + rows.join('\n');
                    const encodedUri = encodeURI(csvContent);
                    const link = document.createElement("a");
                    link.setAttribute("href", encodedUri);
                    link.setAttribute("download", `${viewingClass?.className || 'class'}_students.csv`);
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                  };

                  return (
                    <>
                      <div className="class-tab-controls-pad" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '0.85rem' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 0.4rem 0' }}>បញ្ជីសិស្សក្នុងថ្នាក់</h3>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', fontSize: '0.8rem' }}>
                              <span style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', padding: '0.16rem 0.55rem', borderRadius: '12px', fontWeight: '600' }}>សរុប {enrolledStudents.length} នាក់</span>
                              <span style={{ background: 'rgba(236, 72, 153, 0.1)', color: '#ec4899', padding: '0.16rem 0.55rem', borderRadius: '12px', fontWeight: '600' }}>ស្រី {femaleCount} នាក់</span>
                              <span style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '0.16rem 0.55rem', borderRadius: '12px', fontWeight: '600' }}>ប្រុស {maleCount} នាក់</span>
                              {missingStudentsCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setOnlyMissingClassStudents((prev) => !prev)}
                                  title="ចុចដើម្បីច្រោះមើលតែសិស្សដែលខ្វះព័ត៌មាន (មិនរាប់ Google Maps)"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.26rem',
                                    background: onlyMissingClassStudents
                                      ? '#dc2626'
                                      : 'rgba(220, 38, 38, 0.12)',
                                    color: onlyMissingClassStudents ? '#ffffff' : '#dc2626',
                                    borderWidth: '1px',
                                    borderStyle: 'solid',
                                    borderColor: 'rgba(220, 38, 38, 0.3)',
                                    padding: '0.16rem 0.58rem',
                                    borderRadius: '12px',
                                    fontWeight: 700,
                                    fontSize: '0.78rem',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <AppIcon name="alert-triangle" size={12} />
                                  <span>ខ្វះព័ត៌មាន {missingStudentsCount} នាក់</span>
                                </button>
                              )}
                              {normalizedQuery && (
                                <span style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed', padding: '0.16rem 0.55rem', borderRadius: '12px', fontWeight: '700' }}>
                                  រកឃើញ {sortedEnrolledStudents.length} / {enrolledStudents.length}
                                </span>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', flex: '1 1 auto', justifyContent: 'flex-end' }}>
                            {/* Search Box (Khmer & English Student Name / ID) */}
                            <div className="class-student-search-wrap">
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="var(--text-secondary)"
                                strokeWidth="2.2"
                                style={{ position: 'absolute', left: '0.72rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                              >
                                <circle cx="11" cy="11" r="8"></circle>
                                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                              </svg>
                              <input
                                type="text"
                                value={enrolledStudentSearch}
                                onChange={(e) => setEnrolledStudentSearch(e.target.value)}
                                placeholder="ស្វែងរកឈ្មោះសិស្ស (ខ្មែរ / English)..."
                                aria-label="ស្វែងរកឈ្មោះសិស្សទាំងអង់គ្លេស និងខ្មែរ"
                                className="class-student-search-input"
                              />
                              <SearchClearButton
                                visible={Boolean(enrolledStudentSearch)}
                                onClear={() => setEnrolledStudentSearch('')}
                                rightOffset="0.45rem"
                                title="សម្អាតការស្វែងរក"
                              />
                            </div>

                            {/* Add Button */}
                            <button 
                              onClick={() => setIsAddStudentVisible(!isAddStudentVisible)}
                              style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--primary-color)', color: 'white', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)', flexShrink: 0 }}
                              title="បន្ថែមសិស្ស"
                            >
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                            </button>

                            {/* Sort Button */}
                            <MultiSortDropdown
                              options={[
                                { value: 'level', label: 'កម្រិតសិក្សា' },
                                { value: 'shift', label: 'វេន' },
                                { value: 'studentId', label: 'អត្តលេខ' },
                                { value: 'fullName', label: 'ឈ្មោះ' },
                                { value: 'englishName', label: 'ឈ្មោះឡាតាំង' },
                                { value: 'gender', label: 'ភេទ' },
                                { value: 'enrollDate', label: 'ថ្ងៃខែចុះឈ្មោះ' },
                                { value: 'phoneNum', label: 'លេខទូរស័ព្ទ' }
                              ]}
                              rules={classSortRules}
                              defaultRules={[{ field: 'fullName', order: 'asc' }]}
                              onChange={setClassSortRules}
                            />

                            {/* Columns Dropdown */}
                            <div style={{ position: 'relative' }} ref={classColumnDropdownRef}>
                              <button 
                                onClick={() => setIsClassColumnDropdownOpen(!isClassColumnDropdownOpen)}
                                style={{ padding: '0.45rem 0.78rem', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: '500', fontSize: '0.84rem' }}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg>
                                ជួរឈរ
                              </button>
                              {isClassColumnDropdownOpen && (
                                <div onClick={() => setIsClassColumnDropdownOpen(false)} style={{ position: 'absolute', top: '100%', right: 0, marginTop: '0.5rem', background: 'var(--modal-bg)', border: '1px solid var(--border-color)', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.1)', zIndex: 30, minWidth: '220px', padding: '0.5rem' }}>
                                  <div onClick={(e) => e.stopPropagation()} style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-color)' }}>
                                    <button onClick={setSummaryView} style={{ width: '100%', padding: '0.5rem', textAlign: 'left', background: 'var(--bg-secondary)', border: 'none', borderRadius: '6px', cursor: 'pointer', marginBottom: '0.25rem' }}>ទិដ្ឋភាពសង្ខេប</button>
                                    <button onClick={setFullView} style={{ width: '100%', padding: '0.5rem', textAlign: 'left', background: 'var(--bg-secondary)', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>បង្ហាញទាំងអស់</button>
                                  </div>
                                  <div onClick={(e) => e.stopPropagation()} style={{ maxHeight: '250px', overflowY: 'auto', padding: '0.5rem' }}>
                                    {COLUMN_DEFS.map(col => (
                                      <label key={col.id} style={{ display: 'flex', alignItems: 'center', padding: '0.4rem', cursor: 'pointer', gap: '0.5rem' }}>
                                        <input type="checkbox" checked={classVisibleColumns.includes(col.id)} onChange={() => toggleClassColumn(col.id)} />
                                        {col.title}
                                      </label>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Download CSV */}
                            <button 
                              onClick={handleDownloadClassCSV}
                              style={{ padding: '0.45rem 0.78rem', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: '500', fontSize: '0.84rem' }}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                              CSV
                            </button>
                          </div>
                        </div>
                      </div>
                      
                      <ActiveColumnFiltersBar
                        filters={classStudentColFilters}
                        labels={classStudentColLabels}
                        onRemoveKey={(key) =>
                          setClassStudentColFilters((prev) => setColumnFilterValues(prev, key, []))
                        }
                        onClearAll={() => setClassStudentColFilters({})}
                      />

                      {/* Enrolled Students Table (Edge-to-Edge on Mobile, Ultra-Compact Columns) */}
                      <div className="class-student-table-edge" style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                        <div className="table-responsive">
                          <table className="compact-student-table class-student-table">
                            <thead>
                              <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
                                <th className="col-tight" style={{ textAlign: 'center' }}>ល.រ</th>
                                {COLUMN_DEFS.map((col) => {
                                  if (!classVisibleColumns.includes(col.id)) return null;
                                  const isTight =
                                    col.id === 'level' ||
                                    col.id === 'shift' ||
                                    col.id === 'photo' ||
                                    col.id === 'gender';
                                  const sortType: 'text' | 'date' =
                                    col.id === 'enrollDate' ||
                                    col.id === 'nextPaymentDate' ||
                                    col.id === 'dob'
                                      ? 'date'
                                      : 'text';
                                  return (
                                    <th
                                      key={col.id}
                                      className={isTight ? 'col-tight' : undefined}
                                      style={isTight ? { textAlign: 'center' } : undefined}
                                    >
                                      {col.id === 'photo' ? (
                                        col.label
                                      ) : (
                                        <ColumnHeaderControl
                                          label={col.label}
                                          align={isTight ? 'center' : 'left'}
                                          sortField={col.id}
                                          sortRules={classSortRules}
                                          onSortRulesChange={setClassSortRules}
                                          sortType={sortType}
                                          filterOptions={extractCascadingColumnOptions(
                                            filteredEnrolledStudents,
                                            classStudentColFilters,
                                            col.id,
                                            classStudentColExtractors
                                          )}
                                          selectedValues={classStudentColFilters[col.id] || []}
                                          onFilterChange={(vals) =>
                                            setClassStudentColFilters((prev) =>
                                              setColumnFilterValues(prev, col.id, vals)
                                            )
                                          }
                                        />
                                      )}
                                    </th>
                                  );
                                })}
                                <th className="col-tight" style={{ textAlign: 'center' }}>សកម្មភាព</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sortedEnrolledStudents.map((s: any, index: number) => {
                                const missingInfo = getStudentMissingInfo(s);
                                return (
                                <tr key={s.id} onClick={() => setHoveredStudent(hoveredStudent === s.id ? null : s.id)} style={{ cursor: 'pointer', borderBottom: '1px solid var(--border-color)', backgroundColor: s.isDeleted ? 'rgba(239, 68, 68, 0.1)' : (s.status === 'ឈប់រៀន' || s.status === 'ព្យួរការសិក្សា') ? 'rgba(245, 158, 11, 0.1)' : 'transparent' }} className="table-row-hover">
                                  <td className="col-tight" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>{index + 1}</td>

                                  {classVisibleColumns.includes('level') && (
                                    <td className="col-tight" style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-primary)' }}>{s.level || '-'}</td>
                                  )}
                                  {classVisibleColumns.includes('shift') && (
                                    <td className="col-tight" style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)' }}>{s.shift || '-'}</td>
                                  )}

                                  {classVisibleColumns.includes('photo') && (
                                    <td className="col-tight" style={{ position: 'relative', textAlign: 'center' }}>
                                      <div className="student-row-avatar" style={{ borderRadius: '50%', background: 'var(--bg-secondary)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                                        {hasRealStudentPhoto(s.photo) ? (
                                          <img
                                            src={convertDriveImageLink(s.photo)}
                                            alt={s.fullName}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setFullScreenPhoto(convertDriveImageLink(s.photo));
                                            }}
                                            style={{ cursor: 'pointer', width: '100%', height: '100%', objectFit: 'cover' }}
                                          />
                                        ) : (
                                          <div style={{ width: '100%', height: '100%', background: s.gender === 'ស្រី' ? 'linear-gradient(135deg, #ec4899, #f43f5e)' : 'linear-gradient(135deg, #3b82f6, #6366f1)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}>{getFirstLetter(s.fullName)}</div>
                                        )}
                                      </div>
                                    </td>
                                  )}
                                  
                                  {classVisibleColumns.includes('studentId') && <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{s.studentId}</td>}
                                  {classVisibleColumns.includes('fullName') && (
                                    <td className="student-name-text" style={{ color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                        <span>{s.fullName}</span>
                                        {missingInfo.count > 0 && (
                                          <span
                                            title={missingInfo.tooltipText}
                                            style={{
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '0.18rem',
                                              padding: '0.06rem 0.36rem',
                                              borderRadius: '999px',
                                              fontSize: '0.64rem',
                                              fontWeight: 700,
                                              background: 'rgba(220, 38, 38, 0.12)',
                                              color: '#dc2626',
                                              borderWidth: '1px',
                                              borderStyle: 'solid',
                                              borderColor: 'rgba(220, 38, 38, 0.28)',
                                            }}
                                          >
                                            <AppIcon name="alert-triangle" size={10} />
                                            <span>ខ្វះ {missingInfo.count}</span>
                                          </span>
                                        )}
                                        {s.status === 'ឈប់រៀន' && (
                                          <span style={{ padding: '0.06rem 0.32rem', borderRadius: '999px', fontSize: '0.64rem', fontWeight: 600, background: 'rgba(245, 158, 11, 0.14)', color: '#d97706' }}>
                                            ឈប់រៀន
                                          </span>
                                        )}
                                        {(studentClassesMap.get(s.id)?.length || 0) > 1 && (
                                          <span
                                            title={`កំពុងស្ថិតនៅក្នុងថ្នាក់៖ ${studentClassesMap.get(s.id)!.map(x => x.label).join(', ')}`}
                                            style={{ padding: '0.06rem 0.32rem', borderRadius: '999px', fontSize: '0.64rem', fontWeight: 600, background: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed' }}
                                          >
                                            {studentClassesMap.get(s.id)!.length} ថ្នាក់
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                  )}
                                  {classVisibleColumns.includes('englishName') && (
                                    <td className="student-eng-name" style={{ whiteSpace: 'nowrap' }}>{s.englishName || '-'}</td>
                                  )}
                                  {classVisibleColumns.includes('gender') && (
                                    <td className="col-tight" style={{ textAlign: 'center', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{s.gender}</td>
                                  )}
                                  {classVisibleColumns.includes('enrollDate') && <td style={{ whiteSpace: 'nowrap' }}>{formatDateToDMY(s.enrollDate)}</td>}
                                  {classVisibleColumns.includes('nextPaymentDate') && <td style={{ whiteSpace: 'nowrap' }}>{s.nextPaymentDate}</td>}
                                  {classVisibleColumns.includes('paymentStatus') && <td style={{ whiteSpace: 'nowrap' }}>
                                    {s.paymentStatus === 'បានបង់' ? <span style={{ padding: '0.12rem 0.38rem', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', borderRadius: '4px', fontSize: '0.74rem' }}>{s.paymentStatus}</span> : s.paymentStatus === 'ជំពាក់' ? <span style={{ padding: '0.12rem 0.38rem', background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', borderRadius: '4px', fontSize: '0.74rem' }}>{s.paymentStatus}</span> : s.paymentStatus === 'ផុតកំណត់' ? <span style={{ padding: '0.12rem 0.38rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '4px', fontSize: '0.74rem' }}>{s.paymentStatus}</span> : s.paymentStatus}
                                  </td>}
                                  {classVisibleColumns.includes('status') && <td style={{ whiteSpace: 'nowrap' }}>
                                    {s.status === 'កំពុងសិក្សា' ? <span style={{ padding: '0.12rem 0.38rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', borderRadius: '4px', fontSize: '0.74rem' }}>{s.status}</span> : s.status === 'ឈប់សម្រាក' ? <span style={{ padding: '0.12rem 0.38rem', background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', borderRadius: '4px', fontSize: '0.74rem' }}>{s.status}</span> : s.status === 'បោះបង់' ? <span style={{ padding: '0.12rem 0.38rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '4px', fontSize: '0.74rem' }}>{s.status}</span> : s.status}
                                  </td>}
                                  {classVisibleColumns.includes('className') && <td style={{ whiteSpace: 'nowrap' }}>{s.className}</td>}
                                  {classVisibleColumns.includes('dob') && <td style={{ whiteSpace: 'nowrap' }}>{s.dob}</td>}
                                  {classVisibleColumns.includes('address') && <td className="col-address">{s.address}</td>}
                                  {classVisibleColumns.includes('location') && <td style={{ whiteSpace: 'nowrap' }}>{s.location}</td>}
                                  {classVisibleColumns.includes('transport') && <td style={{ whiteSpace: 'nowrap' }}>{s.transport}</td>}
                                  {classVisibleColumns.includes('contact') && <td style={{ whiteSpace: 'nowrap' }}>{s.contact}</td>}
                                  {classVisibleColumns.includes('father') && <td style={{ whiteSpace: 'nowrap' }}>{s.father}</td>}
                                  {classVisibleColumns.includes('mother') && <td style={{ whiteSpace: 'nowrap' }}>{s.mother}</td>}
                                  {classVisibleColumns.includes('phoneNum') && <td style={{ whiteSpace: 'nowrap' }}>{s.phoneNum}</td>}

                                  <td className="col-tight actions-cell" style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                    <div style={{ display: 'flex', gap: '0.24rem', justifyContent: 'center' }}>
                                      {(role === 'admin' || viewingClass?.allowTeacherEditStudent) && (
                                        <button onClick={(e) => { e.stopPropagation(); setEditStudentData(s); setIsEditStudentModalOpen(true); }} style={{ padding: '0.24rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} title="កែប្រែ">
                                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                                        </button>
                                      )}
                                      <button onClick={(e) => { e.stopPropagation(); handleRemoveStudentFromClass(s.id); }} style={{ padding: '0.24rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} title="ដកចេញ">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                                );
                              })}
                              {sortedEnrolledStudents.length === 0 && (
                                <tr>
                                  <td colSpan={orderedVisibleCols.length + 2} style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                                      <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="var(--border-color)" strokeWidth="1"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                                      <p style={{ margin: 0 }}>
                                        {normalizedQuery
                                          ? `រកមិនឃើញសិស្សដែលត្រូវនឹង "${enrolledStudentSearch}" ទេ`
                                          : 'មិនទាន់មានសិស្សក្នុងថ្នាក់នេះទេ'}
                                      </p>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Centered Student Profile Popup */}
                      {activeProfileStudent && typeof window !== 'undefined' && (() => {
                        const profileMissing = getStudentMissingInfo(activeProfileStudent);
                        const renderProfileVal = (val: unknown) =>
                          !isBlankStudentValue(val) ? (
                            <strong style={{ color: 'var(--text-primary)' }}>{String(val)}</strong>
                          ) : (
                            <strong style={{ color: MISSING_INFO_COLOR, fontWeight: 700 }}>{MISSING_INFO_TEXT}</strong>
                          );
                        const enrollFormatted = !isBlankStudentValue(activeProfileStudent.enrollDate)
                          ? formatDateToDMY(activeProfileStudent.enrollDate)
                          : '';
                        return createPortal(
                        <div onClick={() => setHoveredStudent(null)} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999, pointerEvents: 'auto', background: 'rgba(0,0,0,0.2)' }}>
                          <div style={{ background: 'var(--main-bg)', border: '1px solid var(--border-color)', borderRadius: '24px', padding: '2rem', width: '90%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column', gap: '1.5rem', backdropFilter: 'blur(10px)', position: 'relative' }} onClick={e => e.stopPropagation()}>
                            <button onClick={() => setHoveredStudent(null)} style={{ position: 'absolute', top: '1.5rem', right: '1.5rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10 }}>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                            </button>
                            {/* Header */}
                            <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center', borderBottom: '1px solid rgba(0,0,0,0.05)', paddingBottom: '1.5rem' }}>
                              {hasRealStudentPhoto(activeProfileStudent.photo) ? (
                                <img src={convertDriveImageLink(activeProfileStudent.photo)} alt={activeProfileStudent.fullName} onClick={() => setFullScreenPhoto(convertDriveImageLink(activeProfileStudent.photo))} style={{ cursor: 'pointer', width: '100px', height: '100px', borderRadius: '24px', objectFit: 'cover', border: '3px solid var(--accent-primary)', boxShadow: '0 8px 16px rgba(0,0,0,0.1)' }} />
                              ) : (
                                <div style={{ width: '100px', height: '100px', borderRadius: '24px', background: activeProfileStudent.gender === 'ស្រី' ? 'linear-gradient(135deg, #ec4899, #f43f5e)' : 'linear-gradient(135deg, #3b82f6, #6366f1)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '3rem', border: '3px solid var(--accent-primary)', boxShadow: '0 8px 16px rgba(0,0,0,0.1)' }}>{getFirstLetter(activeProfileStudent.fullName)}</div>
                              )}
                              <div style={{ flex: 1 }}>
                                <h2 style={{ margin: '0 0 0.25rem 0', fontSize: '1.8rem', fontWeight: 800, color: 'var(--accent-primary)' }}>{activeProfileStudent.fullName}</h2>
                                <p style={{ margin: 0, fontSize: '1.1rem', color: !isBlankStudentValue(activeProfileStudent.englishName) ? 'var(--text-secondary)' : MISSING_INFO_COLOR, fontWeight: !isBlankStudentValue(activeProfileStudent.englishName) ? 500 : 700 }}>
                                  {!isBlankStudentValue(activeProfileStudent.englishName) ? activeProfileStudent.englishName : MISSING_INFO_TEXT}
                                </p>
                                <div style={{ display: 'flex', gap: '0.55rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '0.85rem', padding: '0.3rem 0.8rem', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', fontWeight: 700 }}>
                                    ID: {!isBlankStudentValue(activeProfileStudent.studentId) ? activeProfileStudent.studentId : MISSING_INFO_TEXT}
                                  </span>
                                  <span style={{ fontSize: '0.85rem', padding: '0.3rem 0.8rem', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: 700 }}>{activeProfileStudent.status || 'កំពុងសិក្សា'}</span>
                                  {profileMissing.count > 0 && (
                                    <span
                                      title={profileMissing.tooltipText}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                        fontSize: '0.82rem',
                                        padding: '0.3rem 0.72rem',
                                        borderRadius: '8px',
                                        background: 'rgba(220, 38, 38, 0.12)',
                                        color: MISSING_INFO_COLOR,
                                        fontWeight: 800,
                                      }}
                                    >
                                      <AppIcon name="alert-triangle" size={13} />
                                      <span>ខ្វះព័ត៌មាន {profileMissing.count} ចំណុច</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {profileMissing.count > 0 && (
                              <div
                                style={{
                                  padding: '0.68rem 0.95rem',
                                  borderRadius: '12px',
                                  background: 'rgba(220, 38, 38, 0.08)',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'rgba(220, 38, 38, 0.24)',
                                  color: MISSING_INFO_COLOR,
                                  fontSize: '0.82rem',
                                  fontWeight: 700,
                                  lineHeight: 1.5,
                                }}
                              >
                                ព័ត៌មានដែលខ្វះ ({profileMissing.count})៖ {profileMissing.labels.join(', ')}
                              </div>
                            )}
                            
                            {/* Details */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                              <div style={{ background: 'rgba(139, 92, 246, 0.04)', borderRadius: '16px', padding: '1.25rem', border: '1px solid rgba(139, 92, 246, 0.1)' }}>
                                <h4 style={{ margin: '0 0 1rem 0', color: '#8b5cf6', fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"></path><path d="M6 12v5c3 3 9 3 12 0v-5"></path></svg>
                                  ព័ត៌មានសិក្សា
                                </h4>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.9rem' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ថ្នាក់៖</span> {renderProfileVal(viewingClass?.className || activeProfileStudent.className)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>គ្រូបង្រៀន៖</span> {renderProfileVal(viewingClass?.teacherName)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>កម្រិត៖</span> {renderProfileVal(activeProfileStudent.level)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>វេន៖</span> {renderProfileVal(activeProfileStudent.shift)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ថ្ងៃចូលរៀន៖</span> {renderProfileVal(enrollFormatted)}</div>
                                </div>
                              </div>

                              <div style={{ background: 'rgba(236, 72, 153, 0.04)', borderRadius: '16px', padding: '1.25rem', border: '1px solid rgba(236, 72, 153, 0.1)' }}>
                                <h4 style={{ margin: '0 0 1rem 0', color: '#ec4899', fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                                  ជីវប្រវត្តិ & ទំនាក់ទំនង
                                </h4>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.9rem' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ភេទ៖</span> {renderProfileVal(activeProfileStudent.gender)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ថ្ងៃកំណើត៖</span> {renderProfileVal(activeProfileStudent.dob)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ឪពុក៖</span> {renderProfileVal(activeProfileStudent.father)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ម្តាយ៖</span> {renderProfileVal(activeProfileStudent.mother)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>លេខទូរស័ព្ទ៖</span> {renderProfileVal(activeProfileStudent.phoneNum)}</div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>មធ្យោបាយ៖</span> {renderProfileVal(activeProfileStudent.transport)}</div>
                                </div>
                              </div>

                              <div style={{ gridColumn: '1 / -1', background: 'rgba(59, 130, 246, 0.04)', borderRadius: '16px', padding: '1.25rem', border: '1px solid rgba(59, 130, 246, 0.1)' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.9rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}><span style={{ color: 'var(--text-secondary)', minWidth: '90px' }}>អាសយដ្ឋាន៖</span> <span style={{ lineHeight: 1.5 }}>{renderProfileVal(activeProfileStudent.address)}</span></div>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}><span style={{ color: 'var(--text-secondary)', minWidth: '90px' }}>បណ្តាញសង្គម (Facebook, Telegram, TikTok)៖</span> 
                                    {!isBlankStudentValue(activeProfileStudent.contact) ? (String(activeProfileStudent.contact).startsWith('http') ? <a href={activeProfileStudent.contact} target="_blank" style={{ color: '#3b82f6', fontWeight: 600, textDecoration: 'underline' }}>ចុចទីនេះ</a> : <strong style={{ color: 'var(--text-primary)' }}>{activeProfileStudent.contact}</strong>) : <strong style={{ color: MISSING_INFO_COLOR, fontWeight: 700 }}>{MISSING_INFO_TEXT}</strong>}
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}><span style={{ color: 'var(--text-secondary)', minWidth: '90px' }}>ទីតាំងផ្ទះ៖</span> 
                                    {!isBlankStudentValue(activeProfileStudent.location) ? (String(activeProfileStudent.location).startsWith('http') ? <a href={activeProfileStudent.location} target="_blank" style={{ color: '#10b981', fontWeight: 600, textDecoration: 'underline' }}>ផែនទី</a> : <strong style={{ color: 'var(--text-primary)' }}>{activeProfileStudent.location}</strong>) : <span style={{ color: 'var(--text-secondary)' }}>មិនបានកំណត់</span>}
                                  </div>
                                </div>
                              </div>
                            </div>
                            
                            <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  const sid = activeProfileStudent.id;
                                  setHoveredStudent(null);
                                  setInfoVerifyInitialStudentId(sid);
                                  setIsInfoVerifyPrintOpen(true);
                                }}
                                style={{
                                  flex: '1 1 180px',
                                  padding: '0.8rem 1rem',
                                  display: 'flex',
                                  justifyContent: 'center',
                                  alignItems: 'center',
                                  gap: '0.55rem',
                                  borderRadius: '14px',
                                  borderWidth: '1px',
                                  borderStyle: 'solid',
                                  borderColor: 'rgba(139, 92, 246, 0.38)',
                                  background: 'rgba(139, 92, 246, 0.12)',
                                  color: '#7c3aed',
                                  fontSize: '0.96rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                <AppIcon name="printer" size={17} />
                                <span>ព្រីនផ្ទៀងផ្ទាត់ (A6)</span>
                              </button>
                              {(role === 'admin' || viewingClass?.allowTeacherEditStudent) && (
                              <button onClick={() => { setHoveredStudent(null); setEditStudentData(activeProfileStudent); setIsEditStudentModalOpen(true); }} className="btn btn-primary" style={{ flex: '1 1 180px', padding: '0.8rem 1rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.6rem', borderRadius: '14px', border: 'none', fontSize: '0.98rem', fontWeight: 700, boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)', cursor: 'pointer' }}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                                កែប្រែព័ត៌មានសិស្ស
                              </button>
                              )}
                            </div>
                          </div>
                        </div>,
                        document.body
                        );
                      })()}
                    </>
                  );
                })()}
                  </>
                )}

                                {activeTab === 'records' && (() => {
                  const classRecsBase = teachingRecords.filter((r) => r.classId === viewingClass.id);
                  const getBookLabel = (r: any) => {
                    const b = (viewingClass.books || []).find((bk: any) => bk.id === r.bookId);
                    return b ? `${b.name} (${b.level})` : 'N/A';
                  };
                  const recordColExtractors: Record<string, (r: any) => unknown> = {
                    date: (r) => (r.date ? formatDateToDMY(r.date) : ''),
                    book: (r) => getBookLabel(r),
                    pages: (r) => String(r.pages ?? ''),
                    content: (r) => r.content || '',
                  };
                  const filteredRecs = applyColumnFilters(
                    classRecsBase,
                    recordColFilters,
                    recordColExtractors
                  );
                  const sortedRecs = sortRowsByRules(filteredRecs, recordSortRules, (r: any, field) => {
                    if (field === 'date') return parseDateTimestampForSort(r.date);
                    if (field === 'book') return getBookLabel(r);
                    if (field === 'pages') return Number(r.pages || 0);
                    return r.content || '';
                  });

                  return (
                  <div style={{ marginTop: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1.1rem', margin: 0, color: 'var(--text-primary)' }}>កំណត់ត្រាបង្រៀន</h3>
                      <button onClick={() => { setRecordEditId(null); setRecordDateField(new Date().toISOString().split('T')[0]); setRecordBookField(''); setRecordPagesField(''); setRecordContentField(''); setRecordOtherField(''); setIsRecordModalOpen(true); }} style={{ padding: '0.6rem 1rem', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}>+ បន្ថែមកំណត់ត្រា</button>
                    </div>
                    <ActiveColumnFiltersBar
                      filters={recordColFilters}
                      labels={{
                        date: 'កាលបរិច្ឆេទ',
                        book: 'សៀវភៅ/កម្រិត',
                        pages: 'ទំព័រ',
                        content: 'ខ្លឹមសារបង្រៀន',
                      }}
                      onRemoveKey={(key) =>
                        setRecordColFilters((prev) => setColumnFilterValues(prev, key, []))
                      }
                      onClearAll={() => setRecordColFilters({})}
                    />
                    <div style={{ overflowX: 'auto', background: 'var(--bg-primary)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '800px' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
                              <ColumnHeaderControl
                                label="កាលបរិច្ឆេទ"
                                sortField="date"
                                sortRules={recordSortRules}
                                onSortRulesChange={setRecordSortRules}
                                sortType="date"
                                filterOptions={extractCascadingColumnOptions(classRecsBase, recordColFilters, 'date', recordColExtractors)}
                                selectedValues={recordColFilters.date || []}
                                onFilterChange={(vals) => setRecordColFilters((prev) => setColumnFilterValues(prev, 'date', vals))}
                              />
                            </th>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
                              <ColumnHeaderControl
                                label="សៀវភៅ/កម្រិត"
                                sortField="book"
                                sortRules={recordSortRules}
                                onSortRulesChange={setRecordSortRules}
                                filterOptions={extractCascadingColumnOptions(classRecsBase, recordColFilters, 'book', recordColExtractors)}
                                selectedValues={recordColFilters.book || []}
                                onFilterChange={(vals) => setRecordColFilters((prev) => setColumnFilterValues(prev, 'book', vals))}
                              />
                            </th>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
                              <ColumnHeaderControl
                                label="ទំព័រដែលបានរៀន"
                                sortField="pages"
                                sortRules={recordSortRules}
                                onSortRulesChange={setRecordSortRules}
                                sortType="number"
                                filterOptions={extractCascadingColumnOptions(classRecsBase, recordColFilters, 'pages', recordColExtractors)}
                                selectedValues={recordColFilters.pages || []}
                                onFilterChange={(vals) => setRecordColFilters((prev) => setColumnFilterValues(prev, 'pages', vals))}
                              />
                            </th>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
                              <ColumnHeaderControl
                                label="ខ្លឹមសារបង្រៀន"
                                sortField="content"
                                sortRules={recordSortRules}
                                onSortRulesChange={setRecordSortRules}
                                filterOptions={extractCascadingColumnOptions(classRecsBase, recordColFilters, 'content', recordColExtractors)}
                                selectedValues={recordColFilters.content || []}
                                onFilterChange={(vals) => setRecordColFilters((prev) => setColumnFilterValues(prev, 'content', vals))}
                              />
                            </th>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: '500', width: '100px' }}>សកម្មភាព</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sortedRecs.map(record => {
                            const b = (viewingClass.books || []).find((bk: any) => bk.id === record.bookId);
                            const percent = b && b.totalPages ? Math.min(100, Math.round((record.pages / b.totalPages) * 100)) : 0;
                            return (
                            <tr key={record.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ padding: '1rem' }}>{formatDateToDMY(record.date)}</td>
                              <td style={{ padding: '1rem' }}>
                                {b ? <span style={{ padding: '0.2rem 0.5rem', background: 'var(--bg-secondary)', borderRadius: '4px', fontSize: '0.85rem' }}>{b.name} ({b.level})</span> : 'N/A'}
                              </td>
                              <td style={{ padding: '1rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <span style={{ fontWeight: '500' }}>{record.pages}</span> <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>/ {b?.totalPages || '?'}</span>
                                  {b && b.totalPages > 0 && (
                                    <div style={{ flex: 1, height: '6px', background: 'var(--border-color)', borderRadius: '3px', overflow: 'hidden', minWidth: '50px' }}>
                                      <div style={{ height: '100%', background: 'var(--primary-color)', width: `${percent}%` }}></div>
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '1rem', whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}>{record.content}</td>
                              <td style={{ padding: '1rem' }}>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                  <button onClick={() => { setRecordEditId(record.id); setRecordDateField(record.date); setRecordBookField(record.bookId); setRecordPagesField(record.pages); setRecordContentField(record.content); setRecordOtherField(record.other || ''); setIsRecordModalOpen(true); }} style={{ background: 'transparent', border: 'none', color: 'var(--primary-color)', cursor: 'pointer' }}>កែ</button>
                                  <button onClick={async () => { if (await confirmDialog('តើអ្នកចង់លុបកំណត់ត្រានេះទេ?')) teachingRecordService.delete(record.id); }} style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}>លុប</button>
                                </div>
                              </td>
                            </tr>
                          )})}
                          {sortedRecs.length === 0 && (
                            <tr>
                              <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>មិនទាន់មានកំណត់ត្រាបង្រៀនទេ</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  );
                })()}

                                
                                {activeTab === 'payments' && (() => {
                                  const payColExtractors: Record<string, (st: any) => unknown> = {
                                    studentId: (st) => st.studentId || '',
                                    fullName: (st) => st.fullName || '',
                                  };
                                  const payColLabels: Record<string, string> = {
                                    studentId: 'អត្តលេខ',
                                    fullName: 'ឈ្មោះសិស្ស',
                                  };
                                  for (let m = 1; m <= 12; m++) {
                                    const mk = `m_${m}`;
                                    payColLabels[mk] = `ខែ ${m}`;
                                    payColExtractors[mk] = (st) => {
                                      const stVal = monthlyPaymentRecords[st.id]?.[m] || '';
                                      return stVal === 'paid' ? 'បង់រួច' : stVal === 'unpaid' ? 'មិនទាន់បង់' : '';
                                    };
                                  }
                                  const filteredPayStudents = applyColumnFilters(
                                    enrolledStudents,
                                    classPaymentColFilters,
                                    payColExtractors
                                  );
                                  const sortedPayStudents = sortRowsByRules(
                                    filteredPayStudents,
                                    classPaymentSortRules,
                                    (st: any, field) => {
                                      if (field.startsWith('m_')) {
                                        const m = Number(field.slice(2));
                                        const stVal = monthlyPaymentRecords[st.id]?.[m] || '';
                                        return stVal === 'paid' ? 2 : stVal === 'unpaid' ? 1 : 0;
                                      }
                                      return st[field] || '';
                                    }
                                  );

                                  return (
                                  <div className="animate-fade-in" style={{ padding: '1.5rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                                      <h3 style={{ margin: 0 }}>តាមដានការបង់ប្រាក់ប្រចាំខែ</h3>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <label style={{ fontWeight: 600 }}>ឆ្នាំ៖</label>
                                        <CustomSelectDropdown
                                          value={String(paymentYear)}
                                          onChange={(v) => setPaymentYear(Number(v))}
                                          searchable={false}
                                          menuMinWidth={120}
                                          style={{ width: 'auto', minWidth: '100px', padding: '0.4rem 0.75rem', background: 'var(--main-bg)' }}
                                          options={Array.from({length: 5}, (_, i) => {
                                            const y = new Date().getFullYear() - 2 + i;
                                            return { value: String(y), label: String(y) };
                                          })}
                                        />
                                      </div>
                                    </div>

                                    <ActiveColumnFiltersBar
                                      filters={classPaymentColFilters}
                                      labels={payColLabels}
                                      onRemoveKey={(key) =>
                                        setClassPaymentColFilters((prev) =>
                                          setColumnFilterValues(prev, key, [])
                                        )
                                      }
                                      onClearAll={() => setClassPaymentColFilters({})}
                                    />
                                    
                                    <div style={{ overflowX: 'auto', background: 'var(--main-bg)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                      <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '800px' }}>
                                        <thead>
                                          <tr style={{ background: 'var(--bg-secondary)' }}>
                                            <th style={{ padding: '0.75rem', textAlign: 'left', minWidth: '50px' }}>ល.រ</th>
                                            <th style={{ padding: '0.75rem', textAlign: 'left', minWidth: '100px' }}>
                                              <ColumnHeaderControl
                                                label="អត្តលេខ"
                                                sortField="studentId"
                                                sortRules={classPaymentSortRules}
                                                onSortRulesChange={setClassPaymentSortRules}
                                                filterOptions={extractCascadingColumnOptions(enrolledStudents, classPaymentColFilters, 'studentId', payColExtractors)}
                                                selectedValues={classPaymentColFilters.studentId || []}
                                                onFilterChange={(vals) => setClassPaymentColFilters((prev) => setColumnFilterValues(prev, 'studentId', vals))}
                                              />
                                            </th>
                                            <th style={{ padding: '0.75rem', textAlign: 'left', minWidth: '150px' }}>
                                              <ColumnHeaderControl
                                                label="ឈ្មោះសិស្ស"
                                                sortField="fullName"
                                                sortRules={classPaymentSortRules}
                                                onSortRulesChange={setClassPaymentSortRules}
                                                filterOptions={extractCascadingColumnOptions(enrolledStudents, classPaymentColFilters, 'fullName', payColExtractors)}
                                                selectedValues={classPaymentColFilters.fullName || []}
                                                onFilterChange={(vals) => setClassPaymentColFilters((prev) => setColumnFilterValues(prev, 'fullName', vals))}
                                              />
                                            </th>
                                            {Array.from({length: 12}, (_, i) => i + 1).map(month => {
                                              const mk = `m_${month}`;
                                              return (
                                                <th key={month} style={{ padding: '0.55rem 0.35rem', textAlign: 'center', minWidth: '52px' }}>
                                                  <ColumnHeaderControl
                                                    label={String(month)}
                                                    align="center"
                                                    sortField={mk}
                                                    sortRules={classPaymentSortRules}
                                                    onSortRulesChange={setClassPaymentSortRules}
                                                    filterOptions={extractCascadingColumnOptions(enrolledStudents, classPaymentColFilters, mk, payColExtractors)}
                                                    selectedValues={classPaymentColFilters[mk] || []}
                                                    onFilterChange={(vals) => setClassPaymentColFilters((prev) => setColumnFilterValues(prev, mk, vals))}
                                                  />
                                                </th>
                                              );
                                            })}
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {sortedPayStudents.map((student: any, idx: number) => (
                                            <tr key={student.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                              <td style={{ padding: '0.5rem 0.75rem' }}>{idx + 1}</td>
                                              <td style={{ padding: '0.5rem 0.75rem' }}>{student.studentId}</td>
                                              <td style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>{student.fullName}</td>
                                              {Array.from({length: 12}, (_, i) => i + 1).map(month => {
                                                const status = monthlyPaymentRecords[student.id]?.[month] || '';
                                                let bgColor = 'transparent';
                                                let color = 'inherit';
                                                let iconNode: React.ReactNode = null;
                                                
                                                if (status === 'paid') { bgColor = 'rgba(16, 185, 129, 0.15)'; color = '#10b981'; iconNode = <AppIcon name="check" size={14} />; }
                                                else if (status === 'unpaid') { bgColor = 'rgba(239, 68, 68, 0.15)'; color = '#ef4444'; iconNode = <AppIcon name="x" size={14} />; }
                                                
                                                return (
                                                  <td 
                                                    key={month} 
                                                    onClick={() => toggleMonthlyPayment(student.id, month)}
                                                    style={{ 
                                                      padding: '0.5rem 0.25rem', 
                                                      textAlign: 'center', 
                                                      cursor: 'pointer',
                                                      borderLeft: '1px solid var(--border-color)',
                                                      background: bgColor,
                                                      color: color,
                                                      fontWeight: 'bold',
                                                      userSelect: 'none'
                                                    }}
                                                  >
                                                    {iconNode}
                                                  </td>
                                                )
                                              })}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                  );
                                })()}

                                {activeTab === 'tasks' && (
                  <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Class Homeworks & Student Checklists (Cloudflare R2) */}
                    <div
                      style={{
                        padding: '0.95rem 1rem',
                        borderRadius: '14px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.7rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div>
                          <div style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <span>📚 កិច្ចការផ្ទះ &amp; តាមដានការងារសិស្ស ({viewingClassTrackers.length})</span>
                            <span
                              style={{
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                padding: '0.1rem 0.42rem',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.14)',
                                color: '#059669',
                              }}
                            >
                              ☁️ Cloudflare R2
                            </span>
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.12rem' }}>
                            មើលកិច្ចការផ្ទះរួមរបស់គ្រូទាំងអស់ក្នុងថ្នាក់ {viewingClass.className} • Check សិស្ស និងថត Screenshot
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() =>
                              openTaskTrackerModal({
                                defaultOpenCreateForm: true,
                                defaultTaskKind: 'homework',
                              })
                            }
                            style={{
                              padding: '0.42rem 0.78rem',
                              borderRadius: '9px',
                              border: 'none',
                              background: 'linear-gradient(135deg, #2563eb, #4f46e5)',
                              color: '#ffffff',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            + Add Homework
                          </button>
                          <button
                            type="button"
                            onClick={() => openTaskTrackerModal({})}
                            style={{
                              padding: '0.42rem 0.75rem',
                              borderRadius: '9px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--main-bg)',
                              color: 'var(--text-primary)',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            📋 ផ្ទាំង Check &amp; Screenshot
                          </button>
                        </div>
                      </div>

                      {viewingClassTrackers.length === 0 ? (
                        <div
                          style={{
                            padding: '1rem',
                            borderRadius: '10px',
                            border: '1px dashed var(--border-color)',
                            background: 'var(--main-bg)',
                            textAlign: 'center',
                            fontSize: '0.8rem',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          មិនទាន់មានកិច្ចការផ្ទះសម្រាប់ថ្នាក់នេះនៅឡើយទេ — ចុច <strong>«+ Add Homework»</strong> ដើម្បីដាក់កិច្ចការថ្មី។
                        </div>
                      ) : (
                        <HomeworkWeekCellList
                          items={viewingClassTrackers}
                          allTrackers={allTrackers}
                          classes={classes}
                          allStudents={allStudents}
                          onOpenTracker={(tr) =>
                            openTaskTrackerModal({
                              initialTrackerId: tr.id,
                            })
                          }
                        />
                      )}
                    </div>

                    <ClassTodoListPanel
                      classId={viewingClass.id}
                      classNameLabel={viewingClass.className || viewingClass.classCode}
                      tasks={classTasks}
                      posts={posts}
                      teacherId={
                        role === 'admin'
                          ? String(viewingClass.teacherId || userId || '')
                          : String(teacherProfileId || userId || '')
                      }
                      teacherName={
                        role === 'admin'
                          ? String(viewingClass.teacherName || userName || 'គ្រូបង្រៀន')
                          : String(userName || 'គ្រូបង្រៀន')
                      }
                      teacherMatchIds={[teacherProfileId, userId, viewingClass.teacherId].filter(Boolean)}
                      isAdminAllTeachers={role === 'admin'}
                      compact={false}
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="glass-panel" style={{ height: '100%', minHeight: '600px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', padding: '2rem', textAlign: 'center' }}>
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--border-color)" strokeWidth="1" style={{ marginBottom: '1rem' }}><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path></svg>
              <h2>សូមជ្រើសរើសថ្នាក់រៀនណាមួយ</h2>
              <p>ដើម្បីមើលព័ត៌មានលម្អិត និងគ្រប់គ្រងសិស្សក្នុងថ្នាក់</p>
            </div>
          )}
        </div>
      </div>

            {/* Teaching Record Modal */}
      {isRecordModalOpen && (
        <div 
          onClick={() => setIsRecordModalOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', background: 'rgba(0, 0, 0, 0.5)', backdropFilter: 'blur(4px)' }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="glass-panel animate-scale-in" 
            style={{ width: '100%', maxWidth: '500px', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', margin: 0, color: 'var(--text-primary)' }}>{recordEditId ? 'កែប្រែកំណត់ត្រាបង្រៀន' : 'បន្ថែមថ្មី'}</h2>
              <button onClick={() => setIsRecordModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!recordDateField || !recordBookField) {
                alert('សូមបំពេញកាលបរិច្ឆេទ និងជ្រើសរើសសៀវភៅ!');
                return;
              }
              const data = {
                classId: viewingClass.id,
                date: recordDateField,
                bookId: recordBookField,
                pages: Number(recordPagesField),
                content: recordContentField,
                other: recordOtherField
              };
              if (recordEditId) {
                teachingRecordService.update(recordEditId, data);
              } else {
                teachingRecordService.add(data);
              }
              setIsRecordModalOpen(false);
            }} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>កាលបរិច្ឆេទ</label>
                <CustomDatePicker selected={recordDateField} onChange={(date) => setRecordDateField(date)}      required style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}  />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>សៀវភៅ / កម្រិតសិក្សា</label>
                <CustomSelectDropdown
                  value={recordBookField}
                  onChange={setRecordBookField}
                  emptyOptionLabel="-- ជ្រើសរើសសៀវភៅ --"
                  placeholder="-- ជ្រើសរើសសៀវភៅ --"
                  searchable={(viewingClass?.books || []).length > 6}
                  style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}
                  options={(viewingClass?.books || []).map((b: any) => ({
                    value: b.id,
                    label: `${b.name} (${b.level}) - ${b.totalPages} ទំព័រ`
                  }))}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>បង្រៀនដល់ទំព័រទី</label>
                <input type="number" value={recordPagesField} onChange={e => setRecordPagesField(e.target.value ? Number(e.target.value) : '')} placeholder="ឧ. ១៥" style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>ខ្លឹមសារបង្រៀន</label>
                <textarea value={recordContentField} onChange={e => setRecordContentField(e.target.value)} rows={3} placeholder="សរសេរពីចំណុចសំខាន់ៗដែលបានបង្រៀន..." style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', resize: 'vertical' }}></textarea>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>ផ្សេងៗ</label>
                <input type="text" value={recordOtherField} onChange={e => setRecordOtherField(e.target.value)} placeholder="កំណត់សម្គាល់ផ្សេងៗ" style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setIsRecordModalOpen(false)} style={{ padding: '0.75rem 1.5rem', background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}>បោះបង់</button>
                <button type="submit" style={{ padding: '0.75rem 1.5rem', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}>រក្សាទុក</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Class Modal */}
      {isClassModalOpen && (
        <div 
          onClick={() => setIsClassModalOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', background: 'rgba(0, 0, 0, 0.5)', backdropFilter: 'blur(4px)' }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="glass-panel animate-scale-in" 
            style={{ width: '100%', maxWidth: '700px', background: 'var(--modal-bg)', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: 'var(--modal-bg)', zIndex: 10 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold', color: 'var(--text-primary)' }}>{classEditId ? 'កែប្រែថ្នាក់រៀន' : 'បង្កើតថ្នាក់រៀនថ្មី'}</h2>
              <button onClick={() => setIsClassModalOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            
            <form onSubmit={handleSaveClass} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>លេខកូដថ្នាក់ (ID)</label>
                  <input type="text" value={classCodeField} onChange={e => setClassCodeField(e.target.value)} placeholder="ឧ. C-101" style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>ឈ្មោះថ្នាក់ *</label>
                  <input type="text" value={classNameField} onChange={e => setClassNameField(e.target.value)} required placeholder="ឧ. 10A" style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>ឈ្មោះគ្រូ</label>
                  {role === 'admin' ? (
                    <CustomSelectDropdown
                      value={teacherIdField}
                      onChange={(val) => {
                        const t = allTeachers.find(x => x.id === val);
                        setTeacherIdField(t?.id || '');
                        setTeacherNameField(t?.fullName || '');
                      }}
                      emptyOptionLabel="-- ជ្រើសរើសគ្រូ --"
                      placeholder="-- ជ្រើសរើសគ្រូ --"
                      searchable={allTeachers.length > 6}
                      style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}
                      options={allTeachers.map(t => ({ value: t.id, label: t.fullName }))}
                    />
                  ) : (
                    <input type="text" value={teacherNameField} readOnly style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', opacity: 0.7, cursor: 'not-allowed' }} />
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>ឆ្នាំសិក្សា *</label>
                  <input type="text" value={academicYearField} onChange={e => setAcademicYearField(e.target.value)} required placeholder="ឧ. 2026-2027" style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>វេនសិក្សា</label>
                  <CustomSelectDropdown
                    value={shiftField}
                    onChange={setShiftField}
                    searchable={false}
                    style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}
                    options={shiftsOptions.length > 0 ? shiftsOptions.map(opt => opt.id) : ['វេនព្រឹក', 'វេនរសៀល', 'វេនល្ងាច', 'សៅរ៍-អាទិត្យ']}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>ពេលសិក្សា (ម៉ោង)</label>
                  <input type="text" value={timeField} onChange={e => setTimeField(e.target.value)} placeholder="ឧ. 07:00 AM - 09:00 AM" style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
                </div>
              </div>

              {/* Target Criteria for importing students */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>គោលដៅកម្រិតសិក្សា (Target Levels)</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', padding: '0.5rem', border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--bg-secondary)', maxHeight: '120px', overflowY: 'auto' }}>
                    {levelsOptions.length > 0 ? levelsOptions.map(opt => (
                      <label key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', cursor: 'pointer', background: 'var(--modal-bg)', padding: '0.2rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
                        <input 
                          type="checkbox" 
                          checked={targetLevelsField.includes(opt.id)}
                          onChange={(e) => {
                            if (e.target.checked) setTargetLevelsField([...targetLevelsField, opt.id]);
                            else setTargetLevelsField(targetLevelsField.filter(l => l !== opt.id));
                          }}
                        /> {opt.id}
                      </label>
                    )) : <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>មិនទាន់មានទិន្នន័យ</span>}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>គោលដៅវេនសិក្សា (Target Shifts)</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', padding: '0.5rem', border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--bg-secondary)', maxHeight: '120px', overflowY: 'auto' }}>
                    {shiftsOptions.length > 0 ? shiftsOptions.map(opt => (
                      <label key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', cursor: 'pointer', background: 'var(--modal-bg)', padding: '0.2rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
                        <input 
                          type="checkbox" 
                          checked={targetShiftsField.includes(opt.id)}
                          onChange={(e) => {
                            if (e.target.checked) setTargetShiftsField([...targetShiftsField, opt.id]);
                            else setTargetShiftsField(targetShiftsField.filter(s => s !== opt.id));
                          }}
                        /> {opt.id}
                      </label>
                    )) : <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>មិនទាន់មានទិន្នន័យ</span>}
                  </div>
                </div>
              </div>

              {/* Allow Teacher Edit Checkbox */}
              {role === 'admin' && (
              <div style={{ marginTop: '0.5rem', marginBottom: '1rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--primary-color)' }}>
                  <input 
                    type="checkbox" 
                    checked={allowTeacherEditStudent} 
                    onChange={(e) => setAllowTeacherEditStudent(e.target.checked)} 
                    style={{ width: '1.2rem', height: '1.2rem', accentColor: 'var(--primary-color)' }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--primary-color)', fontSize: '0.95rem' }}>អនុញ្ញាតឱ្យគ្រូកែប្រែព័ត៌មានសិស្ស</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>អនុញ្ញាតឱ្យគ្រូបង្រៀនកែប្រែព័ត៌មានសិស្សក្នុងថ្នាក់នេះដោយផ្ទាល់។</div>
                  </div>
                </label>
              </div>
              )}
              
              {/* Auto Import Checkbox */}
              <div style={{ marginTop: '0.5rem', marginBottom: '1rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--primary-color)' }}>
                  <input 
                    type="checkbox" 
                    checked={autoImportStudents} 
                    onChange={(e) => setAutoImportStudents(e.target.checked)} 
                    style={{ width: '1.2rem', height: '1.2rem', accentColor: 'var(--primary-color)' }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--primary-color)', fontSize: '0.95rem' }}>ទាញយកសិស្សចូលថ្នាក់ដោយស្វ័យប្រវត្តិ (Import Students)</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>ទាញយកសិស្សទាំងអស់ដែលត្រូវនឹងគោលដៅខាងលើ ចូលក្នុងថ្នាក់នេះពេលរក្សាទុក។</div>
                  </div>
                </label>
              </div>

              {/* Icon Selector */}
              <div>
                <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.75rem' }}>រូបតំណាង (Icon)</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(48px, 1fr))', gap: '0.75rem' }}>
                  {ICONS.map(i => (
                    <div 
                      key={i.id}
                      onClick={() => setIconField(i.id)}
                      style={{ 
                        width: '48px', height: '48px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                        background: iconField === i.id ? 'var(--primary-color)' : 'var(--bg-secondary)',
                        color: iconField === i.id ? 'white' : 'var(--text-secondary)',
                        border: `1px solid ${iconField === i.id ? 'var(--primary-color)' : 'var(--border-color)'}`,
                        transition: 'all 0.2s ease'
                      }}
                      title={i.label}
                    >
                      {i.icon}
                    </div>
                  ))}
                </div>
              </div>

              {/* Color Selector */}
              <div>
                <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.75rem' }}>ពណ៌កាត (Card Color)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
                  {COLORS.map(c => (
                    <div 
                      key={c.id}
                      onClick={() => setColorField(c.id)}
                      style={{ 
                        width: '36px', height: '36px', borderRadius: '50%', cursor: 'pointer',
                        background: c.value,
                        border: colorField === c.id ? '3px solid var(--modal-bg)' : 'none',
                        boxShadow: colorField === c.id ? `0 0 0 2px ${c.value}` : 'none',
                        transition: 'all 0.2s ease'
                      }}
                      title={c.label}
                    />
                  ))}
                </div>
              </div>

              
              {/* Books Section */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 100%', padding: '1rem', background: 'var(--bg-primary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '1rem', margin: 0, color: 'var(--text-primary)' }}>សៀវភៅសិក្សា (Books)</h3>
                  <button type="button" onClick={() => setBooksField([...booksField, { id: Date.now().toString(), level: levelsOptions[0]?.id || '', name: '', totalPages: 0 }])} style={{ background: 'var(--accent-primary)', color: 'white', padding: '0.35rem 0.75rem', borderRadius: '4px', fontSize: '0.85rem', border: 'none', cursor: 'pointer', fontWeight: '500' }}>+ បន្ថែមសៀវភៅ</button>
                </div>
                {booksField.map((book, index) => (
                  <div key={book.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.5rem' }}>
                    <div style={{ flex: '1', minWidth: '120px' }}>
                      <CustomSelectDropdown
                        value={book.level}
                        onChange={(val) => { const newB = [...booksField]; newB[index].level = val; setBooksField(newB); }}
                        emptyOptionLabel="ជ្រើសរើសកម្រិត"
                        placeholder="ជ្រើសរើសកម្រិត"
                        searchable={levelsOptions.length > 6}
                        style={{ padding: '0.5rem 0.65rem', borderRadius: '6px', background: 'var(--main-bg)' }}
                        options={levelsOptions.map(l => l.id)}
                      />
                    </div>
                    <input type="text" placeholder="ឈ្មោះសៀវភៅ" value={book.name} onChange={e => { const newB = [...booksField]; newB[index].name = e.target.value; setBooksField(newB); }} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)', flex: '2' }} />
                    <input type="number" placeholder="ទំព័រសរុប" value={book.totalPages || ''} onChange={e => { const newB = [...booksField]; newB[index].totalPages = parseInt(e.target.value) || 0; setBooksField(newB); }} style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)', width: '100px' }} />
                    <button type="button" onClick={() => setBooksField(booksField.filter(b => b.id !== book.id))} style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', padding: '0.5rem', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                  </div>
                ))}
                {booksField.length === 0 && <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', fontStyle: 'italic', margin: 0, marginTop: '0.5rem' }}>មិនទាន់មានសៀវភៅនៅឡើយ។</p>}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>ពិពណ៌នា</label>
                <textarea value={descriptionField} onChange={e => setDescriptionField(e.target.value)} rows={2} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', resize: 'vertical' }}></textarea>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setIsClassModalOpen(false)} style={{ padding: '0.75rem 1.5rem', background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}>បោះបង់</button>
                <button type="submit" style={{ padding: '0.75rem 1.5rem', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}>រក្សាទុក</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
        {isEditStudentModalOpen && editStudentData && (
          <div 
            onClick={() => { setIsEditStudentModalOpen(false); setEditStudentData(null); }}
            style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', background: 'rgba(0, 0, 0, 0.5)', backdropFilter: 'blur(4px)' }}
          >
            <div 
              onClick={(e) => e.stopPropagation()}
              className="glass-panel animate-scale-in" 
              style={{ width: '100%', maxWidth: '800px', background: 'var(--modal-bg)', maxHeight: '90vh', overflowY: 'auto' }}
            >
              <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: 'var(--modal-bg)', zIndex: 10 }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold', color: 'var(--text-primary)' }}>កែប្រែព័ត៌មានសិស្ស</h2>
                <button onClick={() => { setIsEditStudentModalOpen(false); setEditStudentData(null); }} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
              </div>
              
              <form onSubmit={handleRequestStudentEdit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                
                {/* Section 1: Academic Info */}
                <div style={{ background: 'var(--bg-secondary)', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                  <div onClick={() => setIsSection1Open(!isSection1Open)} style={{ cursor: 'pointer', background: 'rgba(139, 92, 246, 0.08)', padding: '0.75rem 1rem', borderBottom: isSection1Open ? '1px solid var(--border-color)' : 'none', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                    <AppIcon name="graduation-cap" size={18} style={{ color: '#8b5cf6' }} /> ផ្នែកទី១៖ ព័ត៌មានសិក្សា (Student ID ដល់ Enroll Date)
                    <span style={{ marginLeft: 'auto', color: 'var(--text-secondary)', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <AppIcon name={isSection1Open ? 'chevron-down' : 'chevron-right'} size={14} />
                      <span>{isSection1Open ? 'លាក់ (Hide)' : 'បង្ហាញ (Show)'}</span>
                    </span>
                  </div>
                  {isSection1Open && (
                  <div style={{ padding: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>អត្តលេខ (Student ID) *</label>
                      <input type="text" value={editStudentData.studentId} readOnly style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)', opacity: 0.7 }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ឈ្មោះពេញ (Khmer Name) *</label>
                      <input type="text" value={editStudentData.fullName} onChange={e => setEditStudentData({...editStudentData, fullName: e.target.value})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} required />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ឈ្មោះឡាតាំង (English Name) *</label>
                      <input type="text" value={editStudentData.englishName || ''} onChange={e => setEditStudentData({...editStudentData, englishName: e.target.value})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} required />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ភេទ (Gender) *</label>
                      <CustomSelectDropdown
                        value={editStudentData.gender || ''}
                        onChange={(val) => setEditStudentData({...editStudentData, gender: val})}
                        emptyOptionLabel="ជ្រើសរើស"
                        placeholder="ជ្រើសរើស"
                        searchable={false}
                        options={genderOptions}
                        style={{ padding: '0.75rem', borderRadius: '8px', background: 'var(--main-bg)' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>កម្រិតសិក្សា (Level) *</label>
                      <CustomSelectDropdown
                        value={editStudentData.level || ''}
                        onChange={(val) => setEditStudentData({...editStudentData, level: val})}
                        emptyOptionLabel="ជ្រើសរើសកម្រិត"
                        placeholder="ជ្រើសរើសកម្រិត"
                        searchable={levelsOptions.length > 6}
                        options={levelsOptions.map(opt => opt.id)}
                        style={{ padding: '0.75rem', borderRadius: '8px', background: 'var(--main-bg)' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>វេនសិក្សា (Shift) *</label>
                      <CustomSelectDropdown
                        value={editStudentData.shift || ''}
                        onChange={(val) => setEditStudentData({...editStudentData, shift: val})}
                        emptyOptionLabel="ជ្រើសរើសវេន"
                        placeholder="ជ្រើសរើសវេន"
                        searchable={shiftsOptions.length > 6}
                        options={shiftsOptions.map(opt => opt.id)}
                        style={{ padding: '0.75rem', borderRadius: '8px', background: 'var(--main-bg)' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ថ្ងៃចូលរៀន (Enroll Date) *</label>
                      <CustomDatePicker selected={editStudentData.enrollDate} onChange={(date) => setEditStudentData({...editStudentData, enrollDate: date})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: role === 'teacher' ? 'var(--bg-secondary)' : 'var(--main-bg)', color: 'var(--text-primary)' }} required disabled={role === 'teacher'} />
                    </div>

                  </div>
                  )}
                </div>

                {/* Section 2: Personal & Contact Info */}
                <div style={{ background: 'var(--bg-secondary)', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                  <div onClick={() => setIsSection2Open(!isSection2Open)} style={{ cursor: 'pointer', background: 'rgba(236, 72, 153, 0.08)', padding: '0.75rem 1rem', borderBottom: isSection2Open ? '1px solid var(--border-color)' : 'none', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                    <AppIcon name="home" size={18} style={{ color: '#ec4899' }} /> ផ្នែកទី២៖ ព័ត៌មានផ្ទាល់ខ្លួន និងទំនាក់ទំនង (DOB ដល់ Phone Num)
                    <span style={{ marginLeft: 'auto', color: 'var(--text-secondary)', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <AppIcon name={isSection2Open ? 'chevron-down' : 'chevron-right'} size={14} />
                      <span>{isSection2Open ? 'លាក់ (Hide)' : 'បង្ហាញ (Show)'}</span>
                    </span>
                  </div>
                  {isSection2Open && (
                  <div style={{ padding: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ថ្ងៃខែឆ្នាំកំណើត (DOB)</label>
                      <CustomDatePicker selected={editStudentData.dob} onChange={(date) => setEditStudentData({...editStudentData, dob: date})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>អាសយដ្ឋាន (Address)</label>
                      <CustomSelectDropdown
                        value={editStudentData.address || ''}
                        onChange={(val) => setEditStudentData({...editStudentData, address: val})}
                        emptyOptionLabel="ជ្រើសរើស"
                        placeholder="ជ្រើសរើស"
                        searchable={addressOptions.length > 6}
                        options={addressOptions}
                        style={{ padding: '0.75rem', borderRadius: '8px', background: 'var(--main-bg)' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ទីតាំង (Google Maps Link)</label>
                      <input type="text" placeholder="https://maps.google.com/..." value={editStudentData.location || ''} onChange={e => setEditStudentData({...editStudentData, location: e.target.value})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>មធ្យោបាយធ្វើដំណើរ (Transport)</label>
                      <CustomSelectDropdown
                        value={editStudentData.transport || ''}
                        onChange={(val) => setEditStudentData({...editStudentData, transport: val})}
                        emptyOptionLabel="ជ្រើសរើស"
                        placeholder="ជ្រើសរើស"
                        searchable={transportOptions.length > 6}
                        options={transportOptions}
                        style={{ padding: '0.75rem', borderRadius: '8px', background: 'var(--main-bg)' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', gridColumn: 'span 2' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>តំណភ្ជាប់រូបថត (Photo URL / Google Drive)</label>
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        <ImageUploadBox
                          onFileSelect={handlePhotoUpload}
                          currentImage={editStudentData.photo ? convertDriveImageLink(editStudentData.photo) : undefined}
                          isUploading={isUploadingPhoto}
                          isUploadSuccess={isUploadSuccess}
                          shape="rect"
                          width="80px"
                          height="60px"
                          isActiveModal={isEditStudentModalOpen}
                        />
                        <input type="text" placeholder="https://drive.google.com/file/d/..." value={editStudentData.photo || ''} onChange={e => setEditStudentData({...editStudentData, photo: e.target.value})} style={{ flex: 1, padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} />
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ស្ថានភាពសិក្សា (Status)</label>
                      <CustomSelectDropdown
                        value={editStudentData.status || ''}
                        onChange={(val) => setEditStudentData({...editStudentData, status: val})}
                        emptyOptionLabel="ជ្រើសរើស"
                        placeholder="ជ្រើសរើស"
                        searchable={false}
                        options={statusOptions}
                        style={{ padding: '0.75rem', borderRadius: '8px', background: 'var(--main-bg)' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', gridColumn: 'span 2' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>បណ្តាញសង្គម (Facebook, Telegram, TikTok)</label>
                      <input type="text" placeholder="Facebook, Telegram, TikTok ឬ Link ផ្សេងៗ" value={editStudentData.contact || ''} onChange={e => setEditStudentData({...editStudentData, contact: e.target.value})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ឈ្មោះឪពុក (Father Name)</label>
                      <input type="text" placeholder="ឧ. លី សុវណ្ណ" value={editStudentData.father || ''} onChange={e => setEditStudentData({...editStudentData, father: e.target.value})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ឈ្មោះម្តាយ (Mother Name)</label>
                      <input type="text" placeholder="ឧ. មាស សុខ" value={editStudentData.mother || ''} onChange={e => setEditStudentData({...editStudentData, mother: e.target.value})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 200px' }}>
                      <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>លេខទូរស័ព្ទ (Phone Num)</label>
                      <input type="text" placeholder="ឧ. 012345678" value={editStudentData.phoneNum || ''} onChange={e => setEditStudentData({...editStudentData, phoneNum: e.target.value})} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }} />
                    </div>
                  </div>
                  )}
                </div>

                <div style={{ paddingTop: '1rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button type="button" onClick={() => { setIsEditStudentModalOpen(false); setEditStudentData(null); }} style={{ padding: '0.75rem 1.5rem', background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}>បោះបង់</button>
                  <button type="submit" style={{ padding: '0.75rem 1.5rem', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '600' }}>
                    រក្សាទុក
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
    
      <ClassPhotoPrintModal
        isOpen={isPhotoPrintOpen}
        onClose={() => setIsPhotoPrintOpen(false)}
        classes={classes}
        allStudents={allStudents}
        initialClassId={viewingClass?.id || null}
      />

      <StudentInfoVerifyPrintModal
        isOpen={isInfoVerifyPrintOpen}
        onClose={() => {
          setIsInfoVerifyPrintOpen(false);
          setInfoVerifyInitialStudentId(null);
        }}
        classes={classes}
        allStudents={allStudents}
        initialClassId={viewingClass?.id || null}
        initialStudentId={infoVerifyInitialStudentId}
        isAdmin={role === 'admin'}
      />

      <StudentTaskTrackerModal
        isOpen={isStudentTaskTrackerOpen}
        onClose={() => {
          setIsStudentTaskTrackerOpen(false);
          setTrackerModalOptions({});
        }}
        isAdmin={role === 'admin'}
        classes={classes}
        allStudents={allStudents}
        initialClassId={trackerModalOptions.initialViewAllClasses ? null : viewingClass?.id || null}
        initialTrackerId={trackerModalOptions.initialTrackerId || null}
        initialViewAllClasses={Boolean(trackerModalOptions.initialViewAllClasses)}
        defaultOpenCreateForm={Boolean(trackerModalOptions.defaultOpenCreateForm)}
        defaultTaskKind={trackerModalOptions.defaultTaskKind || 'task'}
        currentUserName={userName}
      />

      <ClassStudentPickerModal
        isOpen={isStudentPickerOpen}
        onClose={() => setIsStudentPickerOpen(false)}
        classes={classes}
        allStudents={allStudents}
        initialClassId={viewingClass?.id || null}
      />

      {fullScreenPhoto && typeof window !== 'undefined' && createPortal(
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100000, background: 'rgba(0,0,0,0.85)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(8px)' }} onClick={() => setFullScreenPhoto(null)}>
          <img src={fullScreenPhoto} alt="Full Size" style={{ maxWidth: '90%', maxHeight: '75vh', objectFit: 'contain', borderRadius: '16px', boxShadow: '0 20px 40px rgba(0,0,0,0.4)', border: '4px solid rgba(255,255,255,0.1)' }} onClick={e => e.stopPropagation()} />
          <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem' }} onClick={e => e.stopPropagation()}>
            <button onClick={() => handleDownloadPhoto(fullScreenPhoto)} className="btn btn-primary" style={{ padding: '0.85rem 1.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem', borderRadius: '14px', border: 'none', fontWeight: 600, fontSize: '1.05rem', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)', cursor: 'pointer' }}>
               <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
               ទាញយករូបថត
            </button>
            <button onClick={() => setFullScreenPhoto(null)} style={{ padding: '0.85rem 1.75rem', background: 'rgba(255,255,255,0.1)', color: 'white', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '14px', display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 600, fontSize: '1.05rem', transition: 'all 0.2s' }} onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'} onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}>
               <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
               បិទ (Close)
            </button>
          </div>
        </div>,
        document.body
      )}
  
</>
  );
}

