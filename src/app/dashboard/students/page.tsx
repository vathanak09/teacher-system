"use client";
import { convertDriveImageLink } from '../../../utils/driveLink';

import { useEffect, useState, useRef, useMemo } from 'react';
import CustomDatePicker from '@/components/CustomDatePicker';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { settingsService, studentService, classService, paymentService } from '@/services/db';
import {
  alignDateToAnniversaryDay,
  buildEnrollDateBillingPatch,
  parseLocalDate,
  toISODateString,
} from '@/utils/paymentBilling';

import ImageUploadBox from '@/components/ImageUploadBox';
import { formatDateToDMY } from '@/utils/dateFormatter';
import MultiSortDropdown from '@/components/MultiSortDropdown';
import ColumnHeaderControl, { ActiveColumnFiltersBar } from '@/components/table/ColumnHeaderControl';
import TopSyncedScrollTable from '@/components/table/TopSyncedScrollTable';
import {
  applyColumnFilters,
  extractCascadingColumnOptions,
  setColumnFilterValues,
  type ColumnFiltersMap,
} from '@/utils/tableColumnFilter';
import {
  usePersistedSortRules,
  sortListByRules,
  parseDateTimestampForSort,
} from '@/utils/multiSort';
import SearchClearButton from '@/components/SearchClearButton';
import MultiSelectDropdown from '@/components/MultiSelectDropdown';
import CustomSelectDropdown from '@/components/CustomSelectDropdown';
import { useConfirm, useConfirmWithReason } from '@/components/ConfirmDialog';
import { AppIcon } from '@/components/AppIcons';
import EntityAuditHistoryModal from '@/components/audit/EntityAuditHistoryModal';
import { useBackClose } from '@/utils/useBackClose';
import StudentIdCardPrintModal from '@/components/students/StudentIdCardPrintModal';
import {
  MISSING_INFO_COLOR,
  MISSING_INFO_TEXT,
  getStudentMissingInfo,
  hasRealStudentPhoto,
  isBlankStudentValue,
} from '@/utils/studentMissingInfo';

function InlineDateCellEditor({
  initialValue,
  onSave,
  onCancel,
}: {
  initialValue: string;
  onSave: (val: string) => void;
  onCancel: () => void;
}) {
  const [dateVal, setDateVal] = useState(initialValue);
  const latestRef = useRef(initialValue);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (wrapperRef.current && wrapperRef.current.contains(target)) return;
      if (target?.closest?.('#date-picker-portal')) return;
      onSave(latestRef.current);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [onSave, onCancel]);

  return (
    <div ref={wrapperRef} onClick={(e) => e.stopPropagation()} style={{ minWidth: '175px' }}>
      <CustomDatePicker
        autoFocus
        selected={dateVal}
        onChange={(val) => {
          latestRef.current = val;
          setDateVal(val);
        }}
        onConfirm={(iso) => {
          const finalVal = iso || latestRef.current;
          onSave(finalVal);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onSave(latestRef.current);
          } else if (e.key === 'Escape') {
            onCancel();
          }
        }}
        style={{ padding: '0.35rem 0.5rem', fontSize: '0.88rem' }}
      />
    </div>
  );
}

export default function StudentsPage() {
  const router = useRouter();
  const confirmDialog = useConfirm();
  const confirmWithReason = useConfirmWithReason();
  const [role, setRole] = useState('');
  
  // Student States
  const [students, setStudents] = useState<any[]>([]);
  const [classesData, setClassesData] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  // Inline Editing & Column Visibility
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [isSyncSettingsModalOpen, setIsSyncSettingsModalOpen] = useState(false);
  const [syncSettings, setSyncSettings] = useState<any>({ googleSheetUrl: '' });
  const AVAILABLE_COLUMNS = [
    { id: 'photo', label: 'រូបថត' },
    { id: 'photoLink', label: 'តំណភ្ជាប់រូបថត' },
    { id: 'studentId', label: 'អត្តលេខ' },
    { id: 'fullName', label: 'ឈ្មោះពេញ' },
    { id: 'englishName', label: 'ឈ្មោះអង់គ្លេស' },
    { id: 'gender', label: 'ភេទ' },
    { id: 'level', label: 'កម្រិតសិក្សា' },
    { id: 'shift', label: 'វេន' },
    { id: 'enrollDate', label: 'ថ្ងៃចូលរៀន' },
    { id: 'fee', label: 'ថ្លៃសិក្សា (Fee)' },
    { id: 'status', label: 'ស្ថានភាពសិក្សា' },
    { id: 'className', label: 'ថ្នាក់' },
    { id: 'teacherName', label: 'គ្រូ' },
    { id: 'dob', label: 'ថ្ងៃកំណើត (DOB)' },
    { id: 'address', label: 'អាសយដ្ឋាន' },
    { id: 'location', label: 'ទីតាំង' },
    { id: 'transport', label: 'មធ្យោបាយ' },
    { id: 'contact', label: 'អ្នកទំនាក់ទំនង' },
    { id: 'father', label: 'ឪពុក' },
    { id: 'mother', label: 'ម្តាយ' },
    { id: 'phoneNum', label: 'លេខទូរស័ព្ទ' },
    { id: 'updatedAt', label: 'កែប្រែចុងក្រោយ' }
  ];
  const [visibleColumns, setVisibleColumns] = useState<string[]>([]);
  const [isColumnMenuOpen, setIsColumnMenuOpen] = useState(false);
  const [editingCell, setEditingCell] = useState<{ id: string, field: string, value: string } | null>(null);
  const [hoveredPhotoId, setHoveredPhotoId] = useState<string | null>(null);
  const [fullScreenPhoto, setFullScreenPhoto] = useState<string | null>(null);
  const [studentEditReason, setStudentEditReason] = useState('');
  const [historyModalStudent, setHistoryModalStudent] = useState<any | null>(null);
  const [isCardPrintModalOpen, setIsCardPrintModalOpen] = useState(false);

  useBackClose(isStudentModalOpen, () => setIsStudentModalOpen(false), 'students:student-modal');
  useBackClose(isSyncSettingsModalOpen, () => setIsSyncSettingsModalOpen(false), 'students:sync-settings');
  useBackClose(Boolean(historyModalStudent), () => setHistoryModalStudent(null), 'students:history');
  useBackClose(Boolean(fullScreenPhoto), () => setFullScreenPhoto(null), 'students:photo-lightbox');
  useBackClose(isCardPrintModalOpen, () => setIsCardPrintModalOpen(false), 'students:id-card-print');
  const studentModalOpenedAtRef = useRef<number>(0);
  const inlineCellOpenedAtRef = useRef<number>(0);
  const hoverTimeout = useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnterPhoto = (id: string) => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    setHoveredPhotoId(id);
  };

  const handleMouseLeavePhoto = () => {
    hoverTimeout.current = setTimeout(() => setHoveredPhotoId(null), 400);
  };

  useEffect(() => {
    const saved = localStorage.getItem('studentTableColumns');
    if (saved) {
      setVisibleColumns(JSON.parse(saved));
    } else {
      setVisibleColumns(AVAILABLE_COLUMNS.map(c => c.id).filter(id => id !== 'photoLink')); 
    }
  }, []);

  const toggleColumn = (colId: string) => {
    let updated;
    if (visibleColumns.includes(colId)) {
      updated = visibleColumns.filter(c => c !== colId);
    } else {
      updated = [...visibleColumns, colId];
    }
    setVisibleColumns(updated);
    localStorage.setItem('studentTableColumns', JSON.stringify(updated));
  };

  const handleCellClick = (e: React.MouseEvent, student: any, field: string) => {
    e.stopPropagation();
    if (role !== 'admin' || isStudentTableLocked) return;
    inlineCellOpenedAtRef.current = Date.now();
    setEditingCell({ id: student.id, field, value: student[field] || '' });
  };

  const handleCellSave = async () => {
    if (!editingCell) return;
    try {
      const editDurationMs = inlineCellOpenedAtRef.current
        ? Date.now() - inlineCellOpenedAtRef.current
        : undefined;
      await studentService.update(
        editingCell.id,
        {
          [editingCell.field]:
            editingCell.field === 'fee'
              ? editingCell.value.trim() !== '' && !isNaN(Number(editingCell.value))
                ? Number(editingCell.value)
                : 0
              : editingCell.value,
        },
        { editDurationMs, source: 'inline_table_edit' }
      );
      setEditingCell(null);
    } catch (error) {
      console.error('Error updating cell', error);
    }
  };

  const handleCellKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleCellSave();
    if (e.key === 'Escape') setEditingCell(null);
  };
  
  const renderCell = (student: any, field: string, defaultRender: React.ReactNode) => {
    if (editingCell && editingCell.id === student.id && editingCell.field === field) {
      if (field === 'enrollDate' || field === 'dob') {
        return (
          <InlineDateCellEditor
            initialValue={editingCell.value}
            onCancel={() => setEditingCell(null)}
            onSave={async (val) => {
              try {
                const patch: Record<string, any> = {
                  [field]: val,
                  ...(field === 'enrollDate' ? buildEnrollDateBillingPatch(student, val) : {}),
                };
                const editDurationMs = inlineCellOpenedAtRef.current
                  ? Date.now() - inlineCellOpenedAtRef.current
                  : undefined;
                await studentService.update(student.id, patch, {
                  editDurationMs,
                  source: 'inline_table_edit',
                });
                setEditingCell(null);
              } catch (error) {
                console.error('Error updating date cell', error);
              }
            }}
          />
        );
      }

      if (field === 'className') {
        const matchedClass =
          classesData.find((c: any) => c.studentIds && c.studentIds.includes(student.id)) ||
          classesData.find((c: any) => (c.classCode || c.className) && (c.classCode || c.className) === student.className);
        const currentClassId = matchedClass ? matchedClass.id : '';

        return (
          <div onClick={(e) => e.stopPropagation()} style={{ minWidth: '170px' }}>
            <CustomSelectDropdown
              autoOpen
              value={currentClassId}
              placeholder="-- ជ្រើសរើសថ្នាក់រៀន --"
              emptyOptionLabel="-- មិនទាន់កំណត់ថ្នាក់ --"
              searchPlaceholder="ស្វែងរកលេខថ្នាក់ ឬ ឈ្មោះគ្រូ..."
              options={classesData.map((c: any) => {
                const code = c.classCode || c.className || 'គ្មានលេខថ្នាក់';
                const nameSuffix = c.classCode && c.className && c.classCode !== c.className ? ` (${c.className})` : '';
                return {
                  value: c.id,
                  label: `${code}${nameSuffix}`,
                  sublabel: `គ្រូ៖ ${c.teacherName || 'មិនទាន់កំណត់'}`,
                };
              })}
              onChange={async (newClassId) => {
                try {
                  const selectedClass = classesData.find((c: any) => c.id === newClassId);
                  const editDurationMs = inlineCellOpenedAtRef.current
                    ? Date.now() - inlineCellOpenedAtRef.current
                    : undefined;
                  await studentService.update(
                    student.id,
                    {
                      className: selectedClass ? (selectedClass.classCode || selectedClass.className || '') : '',
                      teacherName: selectedClass ? (selectedClass.teacherName || '') : '',
                    },
                    { editDurationMs, source: 'inline_table_edit' }
                  );
                  if (newClassId !== currentClassId) {
                    if (matchedClass) {
                      const updatedPrevIds = (matchedClass.studentIds || []).filter((id: string) => id !== student.id);
                      await classService.update(
                        matchedClass.id,
                        { studentIds: updatedPrevIds },
                        { studentId: student.id, studentName: student.fullName, source: 'inline_table_edit' }
                      );
                    }
                    if (selectedClass) {
                      const currentIds = selectedClass.studentIds || [];
                      if (!currentIds.includes(student.id)) {
                        await classService.update(
                          selectedClass.id,
                          { studentIds: [...currentIds, student.id] },
                          { studentId: student.id, studentName: student.fullName, source: 'inline_table_edit' }
                        );
                      }
                    }
                  }
                  setEditingCell(null);
                } catch (error) {
                  console.error('Error updating class cell', error);
                }
              }}
              onMenuClose={() => setEditingCell(null)}
              style={{ width: '100%', minWidth: '140px', padding: '0.25rem 0.5rem', border: '1px solid var(--accent)', borderRadius: '6px', background: 'var(--main-bg)' }}
            />
          </div>
        );
      }

      const selectFields = ['gender', 'level', 'shift', 'status', 'address', 'transport'];
      if (selectFields.includes(field)) {
        let baseOptions: string[] = [];
        if (field === 'gender') baseOptions = genderOptions;
        else if (field === 'level') baseOptions = levelOptions;
        else if (field === 'shift') baseOptions = shiftOptions;
        else if (field === 'status') baseOptions = statusOptions;
        else if (field === 'address') baseOptions = addressOptions;
        else if (field === 'transport') baseOptions = transportOptions;

        const mergedOptions = Array.from(new Set(editingCell.value ? [...baseOptions, editingCell.value] : baseOptions));

        return (
          <div onClick={(e) => e.stopPropagation()} style={{ minWidth: '120px' }}>
            <CustomSelectDropdown
              autoOpen
              value={editingCell.value}
              options={mergedOptions}
              searchable={mergedOptions.length > 6}
              onChange={async (val) => {
                try {
                  const editDurationMs = inlineCellOpenedAtRef.current
                    ? Date.now() - inlineCellOpenedAtRef.current
                    : undefined;
                  await studentService.update(
                    editingCell.id,
                    { [editingCell.field]: val },
                    { editDurationMs, source: 'inline_table_edit' }
                  );
                  setEditingCell(null);
                } catch (error) {
                  console.error('Error updating cell', error);
                }
              }}
              onMenuClose={() => setEditingCell(null)}
              style={{ width: '100%', minWidth: '100px', padding: '0.25rem 0.5rem', border: '1px solid var(--accent)', borderRadius: '6px', background: 'var(--main-bg)' }}
            />
          </div>
        );
      }
      return (
        <input
          autoFocus
          type={field === 'fee' ? 'number' : 'text'}
          value={editingCell.value}
          onChange={e => setEditingCell({ ...editingCell, value: e.target.value })}
          onBlur={handleCellSave}
          onKeyDown={handleCellKeyDown}
          onClick={(e) => e.stopPropagation()}
          style={{ width: '100%', minWidth: '80px', padding: '0.25rem', border: '1px solid var(--accent)', borderRadius: '4px', background: 'var(--main-bg)', color: 'var(--text-primary)' }}
        />
      );
    }
    return (
      <div onClick={(e) => handleCellClick(e, student, field)} style={{ cursor: role === 'admin' && !isStudentTableLocked ? 'text' : 'default', minHeight: '1.2rem', display: 'flex', alignItems: 'center' }}>
        {defaultRender}
      </div>
    );
  };

  const [studentEditId, setStudentEditId] = useState<string | null>(null);
  const [isStudentTableLocked, setIsStudentTableLocked] = useState(true);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Student Form Fields
  const [studentIdField, setStudentIdField] = useState('');
  const [studentFullNameField, setStudentFullNameField] = useState('');
  const [studentEnglishNameField, setStudentEnglishNameField] = useState('');
  const [studentGenderField, setStudentGenderField] = useState('');
  const [studentLevelField, setStudentLevelField] = useState('');
  const [studentShiftField, setStudentShiftField] = useState('');
  const [studentEnrollDateField, setStudentEnrollDateField] = useState('');
  const [studentFeeField, setStudentFeeField] = useState('120'); // 1 = 1000 Riels
  const [studentClassIdField, setStudentClassIdField] = useState('');
  const [initialStudentClassId, setInitialStudentClassId] = useState('');
  const [studentClassNameField, setStudentClassNameField] = useState('');
  const [studentTeacherField, setStudentTeacherField] = useState('');
  const [studentDobField, setStudentDobField] = useState('');
  const [studentAddressField, setStudentAddressField] = useState('');
  const [studentLocationField, setStudentLocationField] = useState('');
  const [studentTransportField, setStudentTransportField] = useState('');
  const [studentPhotoField, setStudentPhotoField] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isUploadSuccess, setIsUploadSuccess] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [studentStatusField, setStudentStatusField] = useState('កំពុងសិក្សា');
  const [studentContactField, setStudentContactField] = useState('');
  const [studentFatherField, setStudentFatherField] = useState('');
  const [studentMotherField, setStudentMotherField] = useState('');
  const [studentPhoneNumField, setStudentPhoneNumField] = useState('');

  // Form Part Visibility toggles
  const [showPart1, setShowPart1] = useState(true);
  const [showPart2, setShowPart2] = useState(true);

  // Student Filters
  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState<string[]>([]);
  const [studentLevelFilter, setStudentLevelFilter] = useState<string[]>([]);
  const [studentShiftFilter, setStudentShiftFilter] = useState<string[]>([]);
  const [studentStatusFilter, setStudentStatusFilter] = useState<string[]>(['កំពុងសិក្សា']);
  const [onlyMissingStudents, setOnlyMissingStudents] = useState(false);
  const [studentColFilters, setStudentColFilters] = useState<ColumnFiltersMap>({});
  const [studentSortRules, setStudentSortRules] = usePersistedSortRules(
    'bsis_sort_rules_students_v1',
    [
      'studentId',
      'fullName',
      'englishName',
      'gender',
      'level',
      'shift',
      'enrollDate',
      'fee',
      'status',
      'className',
      'teacherName',
      'dob',
      'address',
      'location',
      'transport',
      'contact',
      'father',
      'mother',
      'phoneNum',
      'updatedAt',
    ],
    [{ field: 'studentId', order: 'asc' }]
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dynamic Options States
  const [levelOptions, setLevelOptions] = useState<string[]>(['កម្រិតបឋមសិក្សា', 'កម្រិតមធ្យមសិក្សា', 'កម្រិតវិទ្យាល័យ']);
  const [shiftOptions, setShiftOptions] = useState<string[]>(['វេនព្រឹក', 'វេនរសៀល', 'វេនល្ងាច', 'សៅរ៍-អាទិត្យ']);
  const [addressOptions, setAddressOptions] = useState<string[]>(['ភ្នំពេញ', 'កណ្ដាល', 'តាកែវ', 'កំពង់ចាម']);
  const [transportOptions, setTransportOptions] = useState<string[]>(['Bus', 'Personal', 'ម៉ូតូ', 'កង់']);
  const [genderOptions, setGenderOptions] = useState<string[]>(['ប្រុស', 'ស្រី']);
  const [statusOptions, setStatusOptions] = useState<string[]>(['កំពុងសិក្សា', 'ព្យួរការសិក្សា', 'ឈប់រៀន']);

  useEffect(() => {
    const currentRole = localStorage.getItem('userRole') || '';
    setRole(currentRole);
    if (currentRole !== 'admin') {
      router.push('/dashboard');
      return;
    }

    const unsubSettings = settingsService.subscribeOne('global', (data) => {
      if (data) {
        if (data.appStudentLevels) setLevelOptions(data.appStudentLevels.map((opt: any) => typeof opt === 'string' ? opt : opt.id));
        if (data.appStudentShifts) setShiftOptions(data.appStudentShifts.map((opt: any) => typeof opt === 'string' ? opt : opt.id));
        if (data.appStudentAddresses) setAddressOptions(data.appStudentAddresses.map((opt: any) => typeof opt === 'string' ? opt : opt.id));
        if (data.appStudentTransports) setTransportOptions(data.appStudentTransports.map((opt: any) => typeof opt === 'string' ? opt : opt.id));
        if (data.appStudentGenders) setGenderOptions(data.appStudentGenders.map((opt: any) => typeof opt === 'string' ? opt : opt.id));
        if (data.appStudentStatuses) setStatusOptions(data.appStudentStatuses.map((opt: any) => typeof opt === 'string' ? opt : opt.id));
      }
    });

    const unsubSyncSettings = settingsService.subscribeOne('studentSettings', (data) => {
      if (data) {
        setSyncSettings(data);
      }
    });

    return () => {
      unsubSettings();
      unsubSyncSettings();
    };
  }, [router]);

  useEffect(() => {
    const isRefresh = refreshTrigger > 0;
    const unsubscribe = studentService.subscribeAll(setStudents, undefined, undefined, isRefresh);
    const unsubClasses = classService.subscribeAll(setClassesData, undefined, undefined, isRefresh);
    const unsubPayments = paymentService.subscribeAll(setPayments, undefined, undefined, isRefresh);

    return () => {
      unsubscribe();
      unsubClasses();
      unsubPayments();
    };
  }, [refreshTrigger]);

  const getStatusInfo = (nextDateStr: string | null, hasPaid: boolean) => {
    if (!nextDateStr) return { label: 'មិនទាន់មានទិន្នន័យ', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)' };
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nextDate = new Date(nextDateStr);
    nextDate.setHours(0, 0, 0, 0);
    
    const diffTime = nextDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) return { label: 'ហួសកំណត់', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)' };
    if (!hasPaid) return { label: 'មិនទាន់បង់', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)' };
    if (diffDays <= 10) return { label: 'មិនទាន់បង់', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)' };
    return { label: 'បានបង់', color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)' };
  };

  const augmentedStudents = students.map(s => {
    const sClasses = classesData.filter(c => c.studentIds && c.studentIds.includes(s.id));
    const sPayments = payments.filter(p => p.studentId === s.id).sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
    const lastPayment = sPayments.length > 0 ? sPayments[0] : null;
    const rawNextObj =
      parseLocalDate(s.nextPaymentDate) ||
      parseLocalDate(lastPayment ? lastPayment.validUntil : null) ||
      parseLocalDate(s.enrollDate);
    const enrollObj = parseLocalDate(s.enrollDate);
    const alignedNextObj =
      rawNextObj && enrollObj ? alignDateToAnniversaryDay(rawNextObj, enrollObj) : rawNextObj;
    const nextDate = alignedNextObj ? toISODateString(alignedNextObj) : null;
    const hasPaid = sPayments.length > 0;
    const statusInfo = getStatusInfo(nextDate, hasPaid);
    if (sClasses.length > 0) {
      return {
        ...s,
        className: sClasses.map(c => c.classCode || c.className).join(', '),
        teacherName: sClasses.map(c => c.teacherName).filter(Boolean).join(', '),
        statusInfo
      };
    }
    const matchedByClassName = s.className
      ? classesData.find(c => (c.classCode || c.className) === s.className)
      : null;
    return {
      ...s,
      teacherName: matchedByClassName ? (matchedByClassName.teacherName || '') : (s.className ? (s.teacherName || '') : ''),
      statusInfo
    };
  });

  // Student CRUD Functions
  const handleOpenAddStudent = () => {
    if (isStudentTableLocked) return;
    studentModalOpenedAtRef.current = Date.now();
    setStudentEditReason('');
    setStudentEditId(null);
    
    // Auto-generate next largest student ID (Format: BS####)
    let nextId = 'BS0001';
    if (students && students.length > 0) {
      let max = 0;
      students.forEach((s: any) => {
        if (s && s.studentId) {
          // Extract only digits from the ID string
          const numStr = s.studentId.replace(/\D/g, '');
          const idNum = parseInt(numStr, 10);
          if (!isNaN(idNum) && idNum > max) {
            max = idNum;
          }
        }
      });
      if (max > 0) {
        nextId = 'BS' + (max + 1).toString().padStart(4, '0');
      }
    }
    setStudentIdField(nextId);
    setStudentFullNameField('');
    setStudentEnglishNameField('');
    setStudentGenderField(genderOptions.length > 0 ? genderOptions[0] : '');
      setStudentLevelField(levelOptions.length > 0 ? levelOptions[0] : '');
    setStudentShiftField(shiftOptions.length > 0 ? shiftOptions[0] : '');
    setStudentEnrollDateField(new Date().toISOString().slice(0, 10));
    setStudentFeeField('120');
    setStudentClassIdField('');
    setInitialStudentClassId('');
    setStudentClassNameField('');
    setStudentTeacherField('');
    setStudentDobField('');
    setStudentAddressField(addressOptions.length > 0 ? addressOptions[0] : '');
    setStudentLocationField('');
    setStudentTransportField(transportOptions.includes('Personal') ? 'Personal' : transportOptions.length > 0 ? transportOptions[0] : 'Personal');
    setStudentPhotoField('');
    setStudentStatusField('កំពុងសិក្សា');
    setStudentContactField('');
    setStudentFatherField('');
    setStudentMotherField('');
    setStudentPhoneNumField('');
    setIsStudentModalOpen(true);
  };

  const handlePhotoUpload = async (file: File) => {
    if (file) {
      try {
        setIsUploadingPhoto(true);
        setIsUploadSuccess(false);
        const { compressImage } = await import('@/utils/imageCompressor');
        const { uploadStudentPhoto } = await import('@/services/db/StorageService');
        const compressedBlob = await compressImage(file, 300, 1024);
        
        const studentName = studentEnglishNameField || studentFullNameField || 'student';
        const studentId = studentIdField || 'no_id';
        const formattedName = `${studentId}_${studentName}`.replace(/\s+/g, '_');
        
        const url = await uploadStudentPhoto(compressedBlob, formattedName);
        setStudentPhotoField(url);
        setIsUploadSuccess(true);
        setTimeout(() => setIsUploadSuccess(false), 3000);
      } catch (err) {
        console.error('Failed to upload photo', err);
        alert('បរាជ័យក្នុងការបញ្ចូលរូបថត។');
      } finally {
        setIsUploadingPhoto(false);
      }
    }
  };

  const handleOpenEditStudent = (student: any) => {
    if (role !== 'admin') return;
    studentModalOpenedAtRef.current = Date.now();
    setStudentEditReason('');
    setStudentEditId(student.id);
    setStudentIdField(student.studentId || '');
    setStudentFullNameField(student.fullName || '');
    setStudentEnglishNameField(student.englishName || '');
    setStudentGenderField(student.gender || (genderOptions.length > 0 ? genderOptions[0] : ''));
    setStudentLevelField(student.level || '');
    setStudentShiftField(student.shift || '');
    setStudentEnrollDateField(student.enrollDate || '');
    setStudentFeeField(student.fee !== undefined && student.fee !== null ? student.fee.toString() : '120');
    const matchedClass =
      classesData.find((c: any) => c.studentIds && c.studentIds.includes(student.id)) ||
      classesData.find((c: any) => (c.classCode || c.className) && (c.classCode || c.className) === student.className);
    const matchedClassId = matchedClass ? matchedClass.id : '';
    setStudentClassIdField(matchedClassId);
    setInitialStudentClassId(matchedClassId);
    setStudentClassNameField(student.className || '');
    setStudentTeacherField(student.teacherName || '');
    setStudentDobField(student.dob || '');
    setStudentAddressField(student.address || '');
    setStudentLocationField(student.location || '');
    setStudentTransportField(student.transport || '');
    setStudentPhotoField(student.photo || '');
    setStudentStatusField(student.status || 'កំពុងសិក្សា');
    setStudentContactField(student.contact || '');
    setStudentFatherField(student.father || '');
    setStudentMotherField(student.mother || '');
    setStudentPhoneNumField(student.phoneNum || '');
    setIsStudentModalOpen(true);
  };

  const convertDriveUrl = (url: string): string => {
    if (!url) return '';
    if (url.includes('drive.google.com')) {
      let fileId = '';
      const matchD = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (matchD && matchD[1]) {
        fileId = matchD[1];
      } else {
        const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (matchId && matchId[1]) {
          fileId = matchId[1];
        }
      }
      if (fileId) {
        return `https://lh3.googleusercontent.com/d/${fileId}`;
      }
    }
    return url;
  };

  const handleSaveStudent = async () => {
    // Validate all Part 1 fields (Mandatory)
    if (!studentIdField.trim() || !studentFullNameField.trim() || !studentEnglishNameField.trim() || !studentGenderField || !studentLevelField || !studentShiftField || !studentEnrollDateField || studentFeeField.trim() === '') {
      alert('សូមបំពេញរាល់ព័ត៌មានសិក្សានៅផ្នែកទី១ ឱ្យបានគ្រប់ជ្រុងជ្រោយ (មិនអាចរំលងបានឡើយ)!');
      return;
    }

    // Validate uniqueness of studentId
    const isDuplicate = students.some((s: any) => 
      s.studentId?.toLowerCase() === studentIdField.trim().toLowerCase() && 
      s.id !== studentEditId
    );

    if (isDuplicate) {
      alert('អត្តលេខនេះមានរួចហើយក្នុងប្រព័ន្ធ! សូមបញ្ចូលអត្តលេខផ្សេង (Student ID must be unique).');
      return;
    }

    const directPhotoUrl = convertDriveUrl(studentPhotoField);
    const selectedClass = classesData.find((c: any) => c.id === studentClassIdField);
    const resolvedClassName = selectedClass
      ? (selectedClass.classCode || selectedClass.className || '')
      : (initialStudentClassId ? '' : studentClassNameField);
    const resolvedTeacherName = selectedClass
      ? (selectedClass.teacherName || '')
      : (initialStudentClassId ? '' : studentTeacherField);

    const existingStudent = studentEditId ? students.find((s) => s.id === studentEditId) : null;
    const billingDatePatch = buildEnrollDateBillingPatch(existingStudent, studentEnrollDateField);

    const studentData = {
      studentId: studentIdField,
      fullName: studentFullNameField,
      englishName: studentEnglishNameField,
      gender: studentGenderField,
      level: studentLevelField,
      shift: studentShiftField,
      enrollDate: studentEnrollDateField,
      ...billingDatePatch,
      fee: studentFeeField.trim() !== '' && !isNaN(Number(studentFeeField)) ? Number(studentFeeField) : 0,
      className: resolvedClassName,
      teacherName: resolvedTeacherName,
      dob: studentDobField,
      address: studentAddressField,
      location: studentLocationField,
      transport: studentTransportField,
      photo: directPhotoUrl,
      status: studentStatusField,
      contact: studentContactField,
      father: studentFatherField,
      mother: studentMotherField,
      phoneNum: studentPhoneNumField
    };

    const editDurationMs = studentModalOpenedAtRef.current
      ? Date.now() - studentModalOpenedAtRef.current
      : undefined;
    const trimmedReason = studentEditReason.trim() || undefined;

    let savedStudentDocId = studentEditId;
    if (studentEditId) {
      await studentService.update(studentEditId, studentData, {
        editDurationMs,
        reason: trimmedReason,
        source: 'student_modal',
      });
    } else {
      savedStudentDocId = await studentService.add(studentData, undefined, {
        editDurationMs,
        reason: trimmedReason,
        source: 'student_modal',
      });
    }

    if (savedStudentDocId && studentClassIdField !== initialStudentClassId) {
      if (initialStudentClassId) {
        const prevClass = classesData.find((c: any) => c.id === initialStudentClassId);
        if (prevClass) {
          const updatedPrevIds = (prevClass.studentIds || []).filter((id: string) => id !== savedStudentDocId);
          await classService.update(prevClass.id, { studentIds: updatedPrevIds });
        }
      }
      if (selectedClass) {
        const currentIds = selectedClass.studentIds || [];
        if (!currentIds.includes(savedStudentDocId)) {
          await classService.update(selectedClass.id, { studentIds: [...currentIds, savedStudentDocId] });
        }
      }
    }

    setIsStudentModalOpen(false);
  };

  const handleDeleteStudent = async (id: string) => {
    if (isStudentTableLocked) return;
    const { confirmed, reason } = await confirmWithReason({
      title: 'បញ្ជាក់ការលុបសិស្ស',
      message: 'តើអ្នកពិតជាចង់លុបទិន្នន័យសិស្សនេះមែនទេ?',
      confirmText: 'លុបទិន្នន័យ',
      variant: 'danger',
      reasonLabel: 'មូលហេតុនៃការលុប',
      requireReason: true,
      quickReasons: ['សិស្សឈប់រៀន', 'ទិន្នន័យស្ទួន', 'បញ្ចូលច្រឡំ', 'សំណើគ្រប់គ្រង'],
    });
    if (confirmed) {
      const studentToDelete = students.find(s => s.id === id);

      // Update classes that contain this student to preserve their final data
      classesData.forEach(c => {
        if (c.studentIds && c.studentIds.includes(id)) {
          const deletedData = c.deletedStudentsData || [];
          if (studentToDelete) {
            classService.update(c.id, {
              deletedStudentsData: [...deletedData, studentToDelete]
            });
          }
        }
      });

      await studentService.delete(id, { reason, source: 'student_delete' });
    }
  };

  const handleBulkDelete = async () => {
    if (isStudentTableLocked) return;
    if (selectedStudentIds.length === 0) return;
    const { confirmed, reason } = await confirmWithReason({
      title: 'បញ្ជាក់ការលុបសិស្សច្រើននាក់',
      message: `តើអ្នកពិតជាចង់លុបទិន្នន័យសិស្សទាំង ${selectedStudentIds.length} នាក់នេះមែនទេ?`,
      confirmText: 'លុបទាំងអស់',
      variant: 'danger',
      reasonLabel: 'មូលហេតុនៃការលុប',
      requireReason: true,
      quickReasons: ['សិស្សឈប់រៀន', 'ទិន្នន័យស្ទួន', 'បញ្ចូលច្រឡំ', 'សំណើគ្រប់គ្រង'],
    });
    if (confirmed) {
      await Promise.all(
        selectedStudentIds.map(async (id) => {
          const studentToDelete = students.find(s => s.id === id);

          classesData.forEach(c => {
            if (c.studentIds && c.studentIds.includes(id)) {
              const deletedData = c.deletedStudentsData || [];
              if (studentToDelete) {
                classService.update(c.id, {
                  deletedStudentsData: [...deletedData, studentToDelete]
                });
              }
            }
          });

          await studentService.delete(id, { reason, source: 'student_bulk_delete' });
        })
      );
      setSelectedStudentIds([]);
    }
  };

  const STUDENT_EXPORT_HEADERS = [
    'ល.រ', 'អត្តលេខ', 'ឈ្មោះពេញ', 'ឈ្មោះអង់គ្លេស', 'ភេទ',
    'កម្រិតសិក្សា', 'វេន', 'ថ្នាក់', 'ថ្ងៃចូលរៀន', 'ថ្លៃសិក្សា', 'ស្ថានភាព', 'ឈ្មោះគ្រូ',
    'ថ្ងៃកំណើត', 'អាសយដ្ឋាន', 'ទីតាំង', 'មធ្យោបាយ', 'អ្នកទំនាក់ទំនង',
    'ឪពុក', 'ម្តាយ', 'លេខទូរស័ព្ទ', 'តំណភ្ជាប់រូបថត (Photo Link)'
  ];

  const DROPPED_STATUSES = new Set(['ឈប់រៀន', 'បោះបង់ការសិក្សា']);
  const SUSPENDED_STATUSES = new Set(['ព្យួរការសិក្សា', 'ផ្អាក']);

  const partitionStudentsByStatus = (sourceList: any[]) => {
    const studying: any[] = [];
    const dropped: any[] = [];
    const suspended: any[] = [];

    sourceList.forEach((s) => {
      const st = (s.status || 'កំពុងសិក្សា').trim();
      if (DROPPED_STATUSES.has(st)) {
        dropped.push(s);
      } else if (SUSPENDED_STATUSES.has(st)) {
        suspended.push(s);
      } else {
        studying.push(s);
      }
    });

    return { studying, dropped, suspended };
  };

  const writeThreeSheetStudentWorkbook = async (
    studying: any[],
    dropped: any[],
    suspended: any[],
    filename: string
  ) => {
    const XLSX = await import('xlsx');
    const buildSheetData = (list: any[]) => [
      STUDENT_EXPORT_HEADERS,
      ...list.map((s, index) => [
        index + 1,
        s.studentId || '',
        s.fullName || '',
        s.englishName || '',
        s.gender || '',
        s.level || '',
        s.shift || '',
        s.className || '',
        s.enrollDate || '',
        s.fee !== undefined && s.fee !== null && s.fee !== '' && !isNaN(Number(s.fee)) ? Number(s.fee) : '',
        s.status || 'កំពុងសិក្សា',
        s.teacherName || '',
        s.dob || '',
        s.address || '',
        s.location || '',
        s.transport || '',
        s.contact || '',
        s.father || '',
        s.mother || '',
        s.phoneNum || '',
        s.photo || ''
      ])
    ];

    const appendSheetWithWidths = (wb: any, sheetName: string, list: any[]) => {
      const aoa = buildSheetData(list);
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = STUDENT_EXPORT_HEADERS.map((h, colIdx) => {
        const maxLen = aoa.reduce((acc, row) => {
          const cellVal = row[colIdx] !== undefined && row[colIdx] !== null ? String(row[colIdx]) : '';
          return Math.max(acc, cellVal.length);
        }, h.length);
        return { wch: Math.min(Math.max(maxLen + 3, 8), 38) };
      });
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    };

    const workbook = XLSX.utils.book_new();
    appendSheetWithWidths(workbook, 'កំពុងសិក្សា', studying);
    appendSheetWithWidths(workbook, 'ឈប់រៀន', dropped);
    appendSheetWithWidths(workbook, 'ព្យួរការសិក្សា', suspended);

    XLSX.writeFile(workbook, filename);
  };

  const downloadSampleExcel = async () => {
    const { studying, dropped, suspended } = partitionStudentsByStatus(augmentedStudents);

    const fallbackSample = {
      studentId: 'BS0001',
      fullName: 'លី តិចស្រេង',
      englishName: 'Ly Tichsreng',
      gender: 'ស្រី',
      level: 'កម្រិតមធ្យមសិក្សា',
      shift: 'វេនព្រឹក',
      className: '10C',
      enrollDate: '2026-05-10',
      fee: 120,
      status: 'កំពុងសិក្សា',
      teacherName: 'ស៊ុន សុខ',
      dob: '2012-06-27',
      address: 'ភ្នំពេញ',
      location: 'ច្បារអំពៅ',
      transport: 'Personal',
      contact: 'មាស សុខ',
      father: 'លី សុវណ្ណ',
      mother: 'មាស សុខ',
      phoneNum: '012345678',
      photo: ''
    };

    const sampleStudying = studying.length > 0 ? studying.slice(0, 3) : (augmentedStudents.length === 0 ? [fallbackSample] : []);
    const sampleDropped = dropped.slice(0, 2);
    const sampleSuspended = suspended.slice(0, 2);

    await writeThreeSheetStudentWorkbook(
      sampleStudying,
      sampleDropped,
      sampleSuspended,
      'sample_students_import.xlsx'
    );
  };

  // Excel Export (3 Sheets in 1 File) & Excel/CSV Import
  const exportToExcel = async () => {
    const { studying, dropped, suspended } = partitionStudentsByStatus(augmentedStudents);
    await writeThreeSheetStudentWorkbook(
      studying,
      dropped,
      suspended,
      `student_data_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const mapRowToStudentData = (fields: any[], defaultStatus = 'កំពុងសិក្សា') => {
    const getStr = (idx: number) => (fields[idx] !== undefined && fields[idx] !== null ? String(fields[idx]).trim() : '');
    const className = getStr(7);
    const matchedClass = className
      ? classesData.find((c: any) => (c.classCode || c.className) === className)
      : null;
    const rawFee = getStr(9);
    const parsedFee = rawFee !== '' && !isNaN(Number(rawFee)) ? Number(rawFee) : 0;
    const rawTeacher = getStr(11);

    return {
      studentId: getStr(1),
      fullName: getStr(2),
      englishName: getStr(3),
      gender: getStr(4),
      level: getStr(5),
      shift: getStr(6),
      className,
      enrollDate: getStr(8),
      fee: parsedFee,
      status: getStr(10) || defaultStatus,
      teacherName: rawTeacher || (matchedClass?.teacherName || ''),
      dob: getStr(12),
      address: getStr(13),
      location: getStr(14),
      transport: getStr(15),
      contact: getStr(16),
      father: getStr(17),
      mother: getStr(18),
      phoneNum: getStr(19),
      photo: getStr(20)
    };
  };

  const importFromFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const imported: any[] = [];

    try {
      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        const XLSX = await import('xlsx');
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });

        for (const sheetName of workbook.SheetNames) {
          const ws = workbook.Sheets[sheetName];
          if (!ws) continue;

          const rows = XLSX.utils.sheet_to_json<any[]>(ws, {
            header: 1,
            defval: '',
            raw: false,
          });
          if (!rows || rows.length <= 1) continue;

          let sheetDefaultStatus = 'កំពុងសិក្សា';
          if (sheetName.includes('ឈប់រៀន') || sheetName.includes('បោះបង់')) {
            sheetDefaultStatus = 'ឈប់រៀន';
          } else if (sheetName.includes('ព្យួរ') || sheetName.includes('ផ្អាក')) {
            sheetDefaultStatus = 'ព្យួរការសិក្សា';
          }

          for (let i = 1; i < rows.length; i++) {
            const fields = rows[i];
            if (!Array.isArray(fields)) continue;
            const idVal = fields[1] !== undefined && fields[1] !== null ? String(fields[1]).trim() : '';
            const nameVal = fields[2] !== undefined && fields[2] !== null ? String(fields[2]).trim() : '';
            if (!idVal && !nameVal) continue;
            imported.push(mapRowToStudentData(fields, sheetDefaultStatus));
          }
        }
      } else {
        const text = await file.text();
        if (!text) return;

        const lines = text.split(/\r?\n/);
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;

          const fields: string[] = [];
          let current = '';
          let inQuotes = false;
          for (let j = 0; j < line.length; j++) {
            const char = line[j];
            if (char === '"' && line[j + 1] === '"') {
              current += '"';
              j++;
            } else if (char === '"') {
              inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
              fields.push(current.trim());
              current = '';
            } else {
              current += char;
            }
          }
          fields.push(current.trim());

          if ((fields[1] && fields[1].trim()) || (fields[2] && fields[2].trim())) {
            imported.push(mapRowToStudentData(fields, 'កំពុងសិក្សា'));
          }
        }
      }

      if (imported.length === 0) {
        alert('រកមិនឃើញទិន្នន័យសិស្សទេ! សូមពិនិត្យមើលឯកសារ Excel ឬ CSV របស់អ្នកឡើងវិញ។');
        return;
      }

      let updatedCount = 0;
      let addedCount = 0;
      const seenStudentIds = new Map<string, string>();
      students.forEach((s) => {
        if (s.studentId) {
          seenStudentIds.set(s.studentId.toLowerCase(), s.id);
        }
      });

      const ops: Promise<any>[] = [];
      for (const studentData of imported) {
        const key = studentData.studentId ? studentData.studentId.toLowerCase() : '';
        const existingDocId = key ? seenStudentIds.get(key) : undefined;
        if (existingDocId) {
          ops.push(studentService.update(existingDocId, studentData));
          updatedCount++;
        } else {
          ops.push(
            studentService.add(studentData).then((newId) => {
              if (key && newId) seenStudentIds.set(key, newId);
            })
          );
          addedCount++;
        }
      }

      await Promise.all(ops);
      alert(`បាននាំចូលជោគជ័យ! បន្ថែមថ្មី ${addedCount} នាក់ និងកែប្រែទិន្នន័យចាស់ដែលមានស្រាប់ ${updatedCount} នាក់។`);
    } catch (err) {
      console.error('Import error:', err);
      alert('មានបញ្ហាក្នុងការអានឯកសារ! សូមពិនិត្យទម្រង់ឯកសារ Excel (.xlsx) ឬ CSV របស់អ្នក។');
    }
  };

  const getFirstLetter = (name: string) => {
    if (!name) return 'ស';
    const parts = name.trim().split(' ');
    const lastPart = parts[parts.length - 1];
    return lastPart.charAt(0);
  };

  const formatDOBToYear = (dateStr: string) => {
    if (!dateStr) return '';
    const parts = dateStr.includes('-') ? dateStr.split('-') : dateStr.split('/');
    const year = parts.find(p => p.length === 4);
    return year || dateStr;
  };

  const formatLastModified = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return isoString;
      return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return isoString;
    }
  };

  const formatEnrollToDay = (dateStr: string) => {
    return formatDateToDMY(dateStr);
  };

  const toSelectOptions = (opts: string[], currentVal?: string) =>
    Array.from(new Set(currentVal ? [...opts, currentVal] : opts)).map((opt) => ({ value: opt, label: opt }));

  // Dynamic Class Options based on current students
  const classOptions = Array.from(new Set(augmentedStudents.flatMap(s => (s.className || '').split(',').map((c: string) => c.trim())).filter(Boolean)));

  // Selection Checkbox Logic
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedStudentIds(filteredAndSortedStudents.map(s => s.id));
    } else {
      setSelectedStudentIds([]);
    }
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedStudentIds(prev => [...prev, id]);
    } else {
      setSelectedStudentIds(prev => prev.filter(item => item !== id));
    }
  };

  // Filter & Sort Logic
  const filteredStudentsBeforeMissing = augmentedStudents
    .filter(s => {
      const matchesSearch = 
        s.fullName.toLowerCase().includes(studentSearch.toLowerCase()) || 
        s.englishName.toLowerCase().includes(studentSearch.toLowerCase()) || 
        s.studentId.includes(studentSearch);
      const studentClassList = (s.className || '').split(',').map((c: string) => c.trim()).filter(Boolean);
      const matchesClass = studentClassFilter.length === 0 || studentClassFilter.some(f => s.className === f || studentClassList.includes(f));
      const matchesLevel = studentLevelFilter.length === 0 || studentLevelFilter.includes(s.level);
      const matchesShift = studentShiftFilter.length === 0 || studentShiftFilter.includes(s.shift);
      const matchesStatus = studentStatusFilter.length === 0 || studentStatusFilter.includes(s.status);
      return matchesSearch && matchesClass && matchesLevel && matchesShift && matchesStatus;
    });

  const missingStudentsInFilterCount = filteredStudentsBeforeMissing.filter(
    (s) => getStudentMissingInfo(s).count > 0
  ).length;

  const filteredStudentsBase = onlyMissingStudents
    ? filteredStudentsBeforeMissing.filter((s) => getStudentMissingInfo(s).count > 0)
    : filteredStudentsBeforeMissing;

  const studentColExtractors: Record<string, (s: any) => unknown> = {};
  for (const col of AVAILABLE_COLUMNS) {
    if (col.id === 'photo') continue;
    studentColExtractors[col.id] = (s: any) => {
      if (col.id === 'enrollDate' || col.id === 'dob') {
        return s[col.id] ? formatDateToDMY(s[col.id]) : '';
      }
      if (col.id === 'className') {
        const list = String(s.className || '')
          .split(',')
          .map((c: string) => c.trim())
          .filter(Boolean);
        return list.length > 0 ? list : '';
      }
      return s[col.id] ?? '';
    };
  }
  const studentColLabels: Record<string, string> = {};
  for (const col of AVAILABLE_COLUMNS) {
    studentColLabels[col.id] = col.label;
  }

  const filteredStudentsOnly = applyColumnFilters(
    filteredStudentsBase,
    studentColFilters,
    studentColExtractors
  );

  const filteredAndSortedStudents = sortListByRules(
    filteredStudentsOnly,
    studentSortRules,
    (s, field) => {
      if (field === 'fee') {
        const num = Number(s.fee);
        return s.fee !== '' && s.fee !== undefined && !isNaN(num) ? num : '';
      }
      if (field === 'enrollDate' || field === 'dob' || field === 'updatedAt') {
        return parseDateTimestampForSort(s[field]);
      }
      return s[field] ?? '';
    }
  );

    const duplicateStudentIds = useMemo(() => {
    const idCounts: Record<string, number> = {};
    students.forEach(s => {
      if (s.studentId) {
        const id = s.studentId.toLowerCase();
        idCounts[id] = (idCounts[id] || 0) + 1;
      }
    });
    return new Set(Object.keys(idCounts).filter(id => idCounts[id] > 1));
  }, [students]);

  const totalInFilter = filteredAndSortedStudents.length;
  const femaleCount = filteredAndSortedStudents.filter(s => s.gender === 'ស្រី').length;
  const maleCount = filteredAndSortedStudents.filter(s => s.gender === 'ប្រុស').length;
  
  const activeStudentsCount = students.filter(s => s.status === 'កំពុងសិក្សា').length;

  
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
  
  if (role !== 'admin' && role !== 'teacher') return null;

  return (
    <>
      <div className="page-container animate-fade-in">
      
      {/* Header Bar: Title and Stats */}
      <div className="flex-between" style={{ marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h1 style={{ fontSize: '1.5rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--accent-primary)' }}><path d="M22 10v6M2 10l10-5 10 5-10 5z"></path><path d="M6 12v5c3 3 9 3 12 0v-5"></path></svg>
            ព័ត៌មានសិស្ស
          </h1>
          {/* Stats Badges (Custom CSS Badges instead of Emojis) */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ color: '#8b5cf6', background: 'rgba(139, 92, 246, 0.1)', border: '1px solid rgba(139, 92, 246, 0.2)', padding: '0.3rem 0.75rem', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}>
              {totalInFilter === students.length ? `សរុប ${activeStudentsCount} នាក់ (កំពុងសិក្សា)` : `បង្ហាញ ${totalInFilter} / សរុប ${activeStudentsCount} នាក់ (កំពុងសិក្សា)`}
            </span>
            <span style={{ color: '#ec4899', background: 'rgba(236, 72, 153, 0.1)', border: '1px solid rgba(236, 72, 153, 0.2)', padding: '0.3rem 0.75rem', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}>
              ស្រី {femaleCount}
            </span>
            <span style={{ color: '#3b82f6', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)', padding: '0.3rem 0.75rem', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}>
              ប្រុស {maleCount}
            </span>
            {missingStudentsInFilterCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyMissingStudents((prev) => !prev)}
                title="ចុចដើម្បីច្រោះមើលតែសិស្សដែលខ្វះព័ត៌មាន (មិនរាប់ Google Maps)"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  color: onlyMissingStudents ? '#ffffff' : MISSING_INFO_COLOR,
                  background: onlyMissingStudents
                    ? MISSING_INFO_COLOR
                    : 'rgba(220, 38, 38, 0.1)',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                  borderColor: 'rgba(220, 38, 38, 0.28)',
                  padding: '0.3rem 0.78rem',
                  borderRadius: '20px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <AppIcon name="alert-triangle" size={13} />
                <span>ខ្វះព័ត៌មាន {missingStudentsInFilterCount}</span>
              </button>
            )}
          </div>
        </div>

        {/* Filters and Action Buttons Row */}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          
          {/* Level Filter */}
          <MultiSelectDropdown
            options={levelOptions}
            selectedValues={studentLevelFilter}
            onChange={setStudentLevelFilter}
            allLabel="គ្រប់កម្រិត"
            title="កម្រិតសិក្សា"
            multiLabel="កម្រិត"
            searchPlaceholder="ស្វែងរកកម្រិត..."
          />

          {/* Shift Filter */}
          <MultiSelectDropdown
            options={shiftOptions}
            selectedValues={studentShiftFilter}
            onChange={setStudentShiftFilter}
            allLabel="គ្រប់វេន"
            title="វេនសិក្សា"
            multiLabel="វេន"
            searchPlaceholder="ស្វែងរកវេន..."
          />

          {/* Class Filter */}
          <MultiSelectDropdown
            options={classOptions}
            selectedValues={studentClassFilter}
            onChange={setStudentClassFilter}
            allLabel="គ្រប់ថ្នាក់"
            title="ថ្នាក់រៀន"
            multiLabel="ថ្នាក់"
            searchable
            searchPlaceholder="ស្វែងរកថ្នាក់..."
          />

          {/* Status Filter */}
          <MultiSelectDropdown
            options={['កំពុងសិក្សា', 'ព្យួរការសិក្សា', 'ឈប់រៀន']}
            selectedValues={studentStatusFilter}
            onChange={setStudentStatusFilter}
            allLabel="គ្រប់ស្ថានភាព"
            title="ស្ថានភាពសិស្ស"
            multiLabel="ស្ថានភាព"
            searchable={false}
          />

          {/* Search Box */}
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <input 
              type="text" 
              className="input-field" 
              placeholder="ស្វែងរក..." 
              value={studentSearch} 
              onChange={e => setStudentSearch(e.target.value)}
              style={{ width: '175px', padding: '0.4rem 1.85rem 0.4rem 0.75rem', background: 'var(--main-bg)', fontSize: '0.9rem' }} 
            />
            <SearchClearButton
              visible={Boolean(studentSearch)}
              onClear={() => setStudentSearch('')}
              title="សម្អាតការស្វែងរក"
            />
          </div>

          {/* Column Visibility Toggle */}
          <div style={{ position: 'relative' }}>
            <button className="btn" onClick={() => setIsColumnMenuOpen(!isColumnMenuOpen)} style={{ background: 'var(--main-bg)', padding: '0.45rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem', border: '1px solid var(--border-color)', height: '100%' }} title="លាក់/បង្ហាញ ជួរឈរ">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
            </button>
            {isColumnMenuOpen && (
        <div onClick={() => setIsColumnMenuOpen(false)}  style={{ position: 'absolute', top: '100%', right: 0, marginTop: '0.5rem', background: 'var(--main-bg)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem', zIndex: 50, width: '250px', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', maxHeight: '400px', overflowY: 'auto' }}>
          <div onClick={(e) => e.stopPropagation()}  style={{ fontWeight: 600, marginBottom: '0.75rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-color)' }}>បង្ហាញ/លាក់ ជួរឈរ</div>
                {AVAILABLE_COLUMNS.map(col => (
                  <label key={col.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0', cursor: 'pointer' }}>
                    <input type="checkbox" checked={visibleColumns.includes(col.id)} onChange={() => toggleColumn(col.id)} />
                    {col.label}
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Sync Actions */}
          {role === 'admin' && (
            <>
              <button 
                onClick={async () => {
                  if (isSyncingSheets) return;
                  
                  const dataToSync = filteredAndSortedStudents;
                  
                  if (dataToSync.length === 0) {
                    alert('មិនមានទិន្នន័យសិស្សសម្រាប់ Sync ទេ!');
                    return;
                  }

                  let sheetUrl = syncSettings.googleSheetUrl || localStorage.getItem('studentGoogleSheetUrl');
                  if (!sheetUrl) {
                    alert('សូមជួយចូលទៅកាន់ប៉ូតុង "ការកំណត់" (Settings) នៅខាងលើ ដើម្បីបញ្ចូល Link ឯកសារ Google Sheets របស់អ្នកជាមុនសិន!');
                    return;
                  }

                  // Auto-save to database if not yet saved correctly
                  try {
                    await settingsService.add({ googleSheetUrl: sheetUrl, id: 'studentSettings' }, 'studentSettings');
                  } catch (e) {
                    console.warn('Failed to auto-save sheet URL to DB:', e);
                  }

                  let spreadsheetId = '';
                  try {
                    const match = sheetUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
                    if (match && match[1]) {
                      spreadsheetId = match[1];
                    } else if (sheetUrl.length > 20 && !sheetUrl.includes('/')) {
                      spreadsheetId = sheetUrl;
                    } else {
                      throw new Error();
                    }
                  } catch (e) {
                    alert('Link ឯកសារ Google Sheets មិនត្រឹមត្រូវទេ។ សូមពិនិត្យមើលម្តងទៀត!');
                    return;
                  }

                  setIsSyncingSheets(true);
                  try {
                    const res = await fetch('/api/sync-students', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        spreadsheetId,
                        studentsData: dataToSync,
                        paymentsData: payments
                      })
                    });

                    const result = await res.json();
                    if (res.ok) {
                      alert('Sync ទិន្នន័យសិស្សទៅកាន់ Google Sheets រួចរាល់!');
                    } else {
                      alert(`បរាជ័យ: ${result.error}`);
                    }
                  } catch (e: any) {
                    alert(`មានបញ្ហា: ${e.message}`);
                  } finally {
                    setIsSyncingSheets(false);
                  }
                }}
                className="btn btn-outline"
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.45rem 0.75rem', borderColor: '#10b981', color: '#10b981', whiteSpace: 'nowrap' }}
                title="Sync ទៅកាន់ Google Sheet"
              >
                {isSyncingSheets ? (
                  <span className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px', borderColor: '#10b981', borderTopColor: 'transparent' }}></span>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path><path d="m16 4 3 3-3 3"></path><path d="M19 7H9"></path></svg>
                )}
                {isSyncingSheets ? 'កំពុង...' : 'Sync'}
              </button>

              <button 
                onClick={() => setIsSyncSettingsModalOpen(true)}
                className="btn btn-outline"
                style={{ padding: '0.45rem 0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                title="ការកំណត់ Google Sheet"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
              </button>
            </>
          )}

          {/* Action SVGs (Stop using Emojis) */}
          <button onClick={handleOpenAddStudent} className="btn btn-primary" disabled={isStudentTableLocked} style={{ padding: '0.45rem 0.75rem', display: 'flex', alignItems: 'center', opacity: isStudentTableLocked ? 0.6 : 1 }} title="បន្ថែមសិស្ស">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>

          <button
            type="button"
            onClick={() => setIsCardPrintModalOpen(true)}
            className="btn"
            style={{
              padding: '0.45rem 0.78rem',
              background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.14), rgba(14, 165, 233, 0.16))',
              border: '1px solid rgba(37, 99, 235, 0.35)',
              color: 'var(--input-value-color, #2563eb)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.38rem',
              fontSize: '0.84rem',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
            title="រៀបចំ និងព្រីនកាតសិស្ស (56×87mm លើកាតស្រាប់ ឬ ឌីហ្សាញថ្មី មុខ-ក្រោយ)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <circle cx="8" cy="10" r="2.2" />
              <path d="M5.5 16c.6-1.4 4.4-1.4 5 0" />
              <line x1="14" y1="9" x2="19" y2="9" />
              <line x1="14" y1="13" x2="19" y2="13" />
            </svg>
            <span>ព្រីនកាតសិស្ស</span>
            {selectedStudentIds.length > 0 && (
              <span
                style={{
                  background: '#1d4ed8',
                  color: '#ffffff',
                  borderRadius: '999px',
                  padding: '0.05rem 0.42rem',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  lineHeight: 1.35,
                }}
              >
                {selectedStudentIds.length}
              </span>
            )}
          </button>
          
          {selectedStudentIds.length > 0 && (
            <button 
              onClick={handleBulkDelete} 
              className="btn animate-fade-in" 
              disabled={isStudentTableLocked} 
              style={{ 
                padding: '0.45rem 0.75rem', 
                background: 'rgba(239, 68, 68, 0.15)', 
                color: 'var(--danger)',
                border: 'none', 
                display: 'flex', 
                alignItems: 'center',
                opacity: isStudentTableLocked ? 0.5 : 1
              }} 
              title="លុបសិស្សដែលបានជ្រើសរើស"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          )}

          <MultiSortDropdown
            options={[
              { value: 'studentId', label: 'អត្តលេខ' },
              { value: 'fullName', label: 'ឈ្មោះ' },
              { value: 'englishName', label: 'ឈ្មោះឡាតាំង' },
              { value: 'gender', label: 'ភេទ' },
              { value: 'level', label: 'កម្រិតសិក្សា' },
              { value: 'shift', label: 'វេន' },
              { value: 'enrollDate', label: 'ថ្ងៃខែចុះឈ្មោះ' },
              { value: 'fee', label: 'តម្លៃសិក្សា' },
              { value: 'status', label: 'ស្ថានភាពសិក្សា' },
              { value: 'className', label: 'ថ្នាក់រៀន' },
              { value: 'teacherName', label: 'គ្រូបង្រៀន' },
              { value: 'dob', label: 'ថ្ងៃខែឆ្នាំកំណើត' },
              { value: 'updatedAt', label: 'កែប្រែចុងក្រោយ' }
            ]}
            rules={studentSortRules}
            defaultRules={[{ field: 'studentId', order: 'asc' }]}
            onChange={setStudentSortRules}
          />
          
          <button onClick={() => { setStudentSearch(''); setStudentClassFilter([]); setStudentLevelFilter([]); setStudentShiftFilter([]); setStudentStatusFilter(['កំពុងសិក្សា']); setSelectedStudentIds([]); }} className="btn" style={{ padding: '0.45rem 0.75rem', background: 'var(--main-bg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center' }} title="Refresh">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path></svg>
          </button>

          <button onClick={exportToExcel} className="btn" style={{ padding: '0.45rem 0.75rem', background: 'var(--main-bg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.85rem' }} title="Export Excel (3 Sheets: កំពុងសិក្សា, ឈប់រៀន, ព្យួរការសិក្សា)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            Excel
          </button>
          
          <button onClick={() => !isStudentTableLocked && fileInputRef.current?.click()} className="btn" disabled={isStudentTableLocked} style={{ padding: '0.45rem 0.75rem', background: 'var(--main-bg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center' , opacity: isStudentTableLocked ? 0.6 : 1 }} title="Import Excel (.xlsx) ឬ CSV">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          </button>
          
          <button onClick={downloadSampleExcel} className="btn" style={{ padding: '0.45rem 0.75rem', background: 'var(--main-bg)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.85rem' }} title="ទាញយកគំរូ Excel (ប្រើសិស្សពិតជាឧទាហរណ៍)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            គំរូ Excel
          </button>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={importFromFile} style={{ display: 'none' }} />

          {/* Lock Toggle SVG Button */}
          <button 
            onClick={() => {
              const nextLocked = !isStudentTableLocked;
              if (nextLocked) setEditingCell(null);
              setIsStudentTableLocked(nextLocked);
            }} 
            className="btn" 
            style={{ 
              padding: '0.45rem 0.75rem', 
              background: isStudentTableLocked ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)', 
              color: isStudentTableLocked ? '#d97706' : '#10b981', 
              border: 'none', 
              display: 'flex',
              alignItems: 'center'
            }}
            title={isStudentTableLocked ? "ដោះសោដើម្បីកែប្រែក្នុងតារាង" : "ចាក់សោការកែប្រែក្នុងតារាង"}
          >
            {isStudentTableLocked ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>
            )}
          </button>
        </div>
      </div>

      {/* Lock Warning Banner */}
      {isStudentTableLocked && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.15)', padding: '0.75rem 1rem', borderRadius: '8px', color: '#d97706', marginBottom: '1.25rem', fontWeight: 500, fontSize: '0.9rem' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: '0.25rem', flexShrink: 0 }}><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          តារាងត្រូវបានចាក់សោ (បិទការកែប្រែផ្ទាល់ក្នុងតារាង) — លោកអ្នកនៅតែអាចចូលកែតាម Pop-up សិស្សបាន ឬចុចរូបសោ <AppIcon name="lock" size={14} /> ដើម្បីដោះសោ។
        </div>
      )}

      <ActiveColumnFiltersBar
        filters={studentColFilters}
        labels={studentColLabels}
        onRemoveKey={(key) => setStudentColFilters((prev) => setColumnFilterValues(prev, key, []))}
        onClearAll={() => setStudentColFilters({})}
      />

      {/* Table Container (Horizontal Scrollable + Below-Header Synced Scrollbar) */}
      <TopSyncedScrollTable
        cardClassName="glass-panel"
        cardStyle={{ overflow: 'hidden', border: '1px solid var(--border-color)' }}
      >
        <table className="compact-student-table">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.025)' }}>
                <th style={{ width: '32px', textAlign: 'center' }}>
                  <input 
                    type="checkbox" 
                    checked={filteredAndSortedStudents.length > 0 && selectedStudentIds.length === filteredAndSortedStudents.length} 
                    onChange={handleSelectAll} 
                  />
                </th>
                <th style={{ width: '38px', textAlign: 'center' }}>ល.រ</th>
                {AVAILABLE_COLUMNS.map(col => {
                  if (!visibleColumns.includes(col.id)) return null;
                  const isPhotoCol = col.id === 'photo';
                  const isStudentIdCol = col.id === 'studentId';
                  const isFullNameCol = col.id === 'fullName';
                  const isSticky = isPhotoCol || isFullNameCol;
                  const isLastSticky = isFullNameCol || (isPhotoCol && !visibleColumns.includes('fullName'));
                  const stickyLeft = isPhotoCol ? '0px' : (visibleColumns.includes('photo') ? 'var(--student-photo-col-w)' : '0px');
                  const sortType: 'text' | 'number' | 'date' =
                    col.id === 'fee'
                      ? 'number'
                      : col.id === 'enrollDate' || col.id === 'dob' || col.id === 'updatedAt'
                        ? 'date'
                        : 'text';
                  return (
                    <th
                      key={col.id}
                      className={isFullNameCol ? 'student-fullname-col' : undefined}
                      style={{
                        ...(isPhotoCol ? { width: 'var(--student-photo-col-w)', minWidth: 'var(--student-photo-col-w)', maxWidth: 'var(--student-photo-col-w)', boxSizing: 'border-box', textAlign: 'center' } : {}),
                        ...(isStudentIdCol ? { width: 'var(--student-id-col-w)', minWidth: 'var(--student-id-col-w)', boxSizing: 'border-box' } : {}),
                        ...(isSticky ? {
                          position: 'sticky',
                          left: stickyLeft,
                          zIndex: isPhotoCol ? 12 : 11,
                          background: 'var(--main-bg)',
                          borderRight: isLastSticky ? '1px solid var(--border-color)' : undefined,
                          boxShadow: isLastSticky ? '4px 0 8px -2px rgba(0, 0, 0, 0.08)' : undefined,
                        } : {})
                      }}
                    >
                      {isPhotoCol ? (
                        col.label
                      ) : (
                        <ColumnHeaderControl
                          label={col.label}
                          sortField={col.id}
                          sortRules={studentSortRules}
                          onSortRulesChange={setStudentSortRules}
                          sortType={sortType}
                          filterOptions={extractCascadingColumnOptions(
                            filteredStudentsBase,
                            studentColFilters,
                            col.id,
                            studentColExtractors
                          )}
                          selectedValues={studentColFilters[col.id] || []}
                          onFilterChange={(vals) =>
                            setStudentColFilters((prev) => setColumnFilterValues(prev, col.id, vals))
                          }
                        />
                      )}
                    </th>
                  );
                })}
                <th style={{ textAlign: 'right', width: '74px' }}>ជម្រើស</th>
              </tr>
            </thead>
            <tbody>
              {filteredAndSortedStudents.map((student, index) => {
                const isDuplicate = !!(student.studentId && duplicateStudentIds.has(student.studentId.toLowerCase()));
                const stickyRowBg = isDuplicate
                  ? 'color-mix(in srgb, #ef4444 15%, var(--modal-bg))'
                  : (index % 2 === 0
                      ? 'var(--modal-bg)'
                      : 'color-mix(in srgb, var(--text-primary) 2.5%, var(--modal-bg))');
                const fullNameLeft = visibleColumns.includes('photo') ? 'var(--student-photo-col-w)' : '0px';
                const isPhotoLastSticky = !visibleColumns.includes('fullName');
                return (
                <tr 
                  key={student.id} 
                  onDoubleClick={() => handleOpenEditStudent(student)}
                  style={{ 
                    borderBottom: '1px solid var(--border-color)', 
                    background: isDuplicate ? 'rgba(239, 68, 68, 0.15)' : (index % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.015)'),
                    borderLeft: isDuplicate ? '4px solid #ef4444' : 'none',
                    cursor: 'pointer',
                    transition: 'background 0.15s'
                  }}
                  className="hover:bg-black/5"
                >
                  <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                    <input 
                      type="checkbox" 
                      checked={selectedStudentIds.includes(student.id)} 
                      onChange={(e) => handleSelectOne(student.id, e.target.checked)} 
                    />
                  </td>
                  <td style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>{index + 1}</td>
                  
                  {visibleColumns.includes('photo') && <td style={{
                    position: 'sticky',
                    left: 0,
                    zIndex: 5,
                    width: 'var(--student-photo-col-w)',
                    minWidth: 'var(--student-photo-col-w)',
                    maxWidth: 'var(--student-photo-col-w)',
                    boxSizing: 'border-box',
                    background: stickyRowBg,
                    borderRight: isPhotoLastSticky ? '1px solid var(--border-color)' : undefined,
                    boxShadow: isPhotoLastSticky ? '4px 0 8px -2px rgba(0, 0, 0, 0.08)' : undefined,
                    textAlign: 'center',
                  }} onMouseEnter={() => handleMouseEnterPhoto(student.id)} onMouseLeave={handleMouseLeavePhoto}>
                    {student.photo && String(student.photo).trim() !== '' && !String(student.photo).includes('1SvTDHG3zdMHxOkER5Tii3Ac0alK3EqHi') ? (
                      <img src={convertDriveImageLink(student.photo)} alt={student.fullName} className="student-row-avatar" style={{ objectFit: 'cover', cursor: 'pointer', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', display: 'block', margin: '0 auto' }} />
                    ) : (
                      <div className="student-row-avatar" style={{ 
                        background: student.gender === 'ស្រី' ? 'linear-gradient(135deg, #ec4899, #f43f5e)' : 'linear-gradient(135deg, #3b82f6, #6366f1)',
                        color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', margin: '0 auto'
                      }}>
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                      </div>
                    )}
                  {/* Hover Profile Popup (Centered on Screen using Portal) */}
                  {hoveredPhotoId === student.id && typeof window !== 'undefined' && (() => {
                    const profileMissing = getStudentMissingInfo(student);
                    const renderPopupVal = (val: unknown) =>
                      !isBlankStudentValue(val) ? (
                        <strong style={{ color: 'var(--text-primary)' }}>{String(val)}</strong>
                      ) : (
                        <strong style={{ color: MISSING_INFO_COLOR, fontWeight: 700 }}>{MISSING_INFO_TEXT}</strong>
                      );
                    const enrollDayVal = !isBlankStudentValue(student.enrollDate)
                      ? formatEnrollToDay(student.enrollDate)
                      : '';
                    return createPortal(
                    <div style={{
                      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      zIndex: 99999, pointerEvents: 'none'
                    }}>
                      <div style={{
                        background: 'var(--main-bg)', border: '1px solid var(--border-color)', borderRadius: '24px',
                        padding: '2rem', width: '90%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto', 
                        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', pointerEvents: 'auto',
                        display: 'flex', flexDirection: 'column', gap: '1.5rem', cursor: 'default',
                        backdropFilter: 'blur(10px)'
                      }} 
                      onMouseEnter={() => handleMouseEnterPhoto(student.id)} 
                      onMouseLeave={handleMouseLeavePhoto}
                      onClick={e => e.stopPropagation()}>
                      {/* Header Section */}
                      <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center', borderBottom: '1px solid rgba(0,0,0,0.05)', paddingBottom: '1.5rem' }}>
                        {hasRealStudentPhoto(student.photo) ? (
                          <img src={convertDriveImageLink(student.photo)} alt={student.fullName} onClick={() => setFullScreenPhoto(convertDriveImageLink(student.photo))} style={{ cursor: 'pointer',  width: '100px', height: '100px', borderRadius: '24px', objectFit: 'cover', border: '3px solid var(--accent-primary)', boxShadow: '0 8px 16px rgba(0,0,0,0.1)' }} />
                        ) : (
                          <div style={{ width: '100px', height: '100px', borderRadius: '24px', background: student.gender === 'ស្រី' ? 'linear-gradient(135deg, #ec4899, #f43f5e)' : 'linear-gradient(135deg, #3b82f6, #6366f1)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '3rem', border: '3px solid var(--accent-primary)', boxShadow: '0 8px 16px rgba(0,0,0,0.1)' }}>
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                          </div>
                        )}
                        <div style={{ flex: 1 }}>
                          <h2 style={{ margin: '0 0 0.25rem 0', fontSize: '1.8rem', fontWeight: 800, color: 'var(--accent-primary)' }}>{student.fullName}</h2>
                          <p style={{ margin: 0, fontSize: '1.1rem', color: !isBlankStudentValue(student.englishName) ? 'var(--text-secondary)' : MISSING_INFO_COLOR, fontWeight: !isBlankStudentValue(student.englishName) ? 500 : 700 }}>
                            {!isBlankStudentValue(student.englishName) ? student.englishName : MISSING_INFO_TEXT}
                          </p>
                          <div style={{ display: 'flex', gap: '0.55rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.85rem', padding: '0.3rem 0.8rem', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', fontWeight: 700 }}>
                              ID: {!isBlankStudentValue(student.studentId) ? student.studentId : MISSING_INFO_TEXT}
                            </span>
                            <span style={{ fontSize: '0.85rem', padding: '0.3rem 0.8rem', borderRadius: '8px', background: student.status === 'កំពុងសិក្សា' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)', color: student.status === 'កំពុងសិក្សា' ? '#10b981' : '#ef4444', fontWeight: 700 }}>{student.status || 'កំពុងសិក្សា'}</span>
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
                      
                      {/* Detailed Info Sections */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                        
                        {/* Academic Info */}
                        <div style={{ background: 'rgba(139, 92, 246, 0.04)', borderRadius: '16px', padding: '1.25rem', border: '1px solid rgba(139, 92, 246, 0.1)' }}>
                          <h4 style={{ margin: '0 0 1rem 0', color: '#8b5cf6', fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"></path><path d="M6 12v5c3 3 9 3 12 0v-5"></path></svg>
                            ព័ត៌មានសិក្សា
                          </h4>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.9rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ថ្នាក់៖</span> {renderPopupVal(student.className)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>កម្រិត៖</span> {renderPopupVal(student.level)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>វេន៖</span> {renderPopupVal(student.shift)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>គ្រូបន្ទុកថ្នាក់៖</span> {renderPopupVal(student.teacherName)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ថ្ងៃចូលរៀន៖</span> {renderPopupVal(enrollDayVal)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ថ្លៃសិក្សា៖</span> {student.fee !== undefined && student.fee !== null && String(student.fee).trim() !== '' ? <strong style={{ color: '#10b981' }}>{`${student.fee} ពាន់រៀល`}</strong> : <strong style={{ color: MISSING_INFO_COLOR, fontWeight: 700 }}>{MISSING_INFO_TEXT}</strong>}</div>
                          </div>
                        </div>

                        {/* Personal & Contact Info */}
                        <div style={{ background: 'rgba(236, 72, 153, 0.04)', borderRadius: '16px', padding: '1.25rem', border: '1px solid rgba(236, 72, 153, 0.1)' }}>
                          <h4 style={{ margin: '0 0 1rem 0', color: '#ec4899', fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                            ជីវប្រវត្តិ & ទំនាក់ទំនង
                          </h4>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.9rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ភេទ៖</span> {renderPopupVal(student.gender)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ថ្ងៃកំណើត៖</span> {renderPopupVal(student.dob)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ឪពុក៖</span> {renderPopupVal(student.father)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>ម្តាយ៖</span> {renderPopupVal(student.mother)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>លេខទូរស័ព្ទ៖</span> {renderPopupVal(student.phoneNum)}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-secondary)' }}>មធ្យោបាយ៖</span> {renderPopupVal(student.transport)}</div>
                          </div>
                        </div>

                        {/* Extra Details spanning full width */}
                        <div style={{ gridColumn: '1 / -1', background: 'rgba(59, 130, 246, 0.04)', borderRadius: '16px', padding: '1.25rem', border: '1px solid rgba(59, 130, 246, 0.1)' }}>
                           <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.9rem' }}>
                             <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}><span style={{ color: 'var(--text-secondary)', minWidth: '90px' }}>អាសយដ្ឋាន៖</span> <span style={{ lineHeight: 1.5 }}>{renderPopupVal(student.address)}</span></div>
                             <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}><span style={{ color: 'var(--text-secondary)', minWidth: '90px' }}>បណ្តាញសង្គម (Facebook, Telegram, TikTok)៖</span> 
                               {!isBlankStudentValue(student.contact) ? (String(student.contact).startsWith('http') ? <a href={student.contact} target="_blank" style={{ color: '#3b82f6', fontWeight: 600, textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>ចុចទីនេះ <AppIcon name="external-link" size={13} /></a> : <strong style={{ color: 'var(--text-primary)' }}>{student.contact}</strong>) : <strong style={{ color: MISSING_INFO_COLOR, fontWeight: 700 }}>{MISSING_INFO_TEXT}</strong>}
                             </div>
                             <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}><span style={{ color: 'var(--text-secondary)', minWidth: '90px' }}>ទីតាំងផ្ទះ៖</span> 
                               {!isBlankStudentValue(student.location) ? (String(student.location).startsWith('http') ? <a href={student.location} target="_blank" style={{ color: '#10b981', fontWeight: 600, textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>ផែនទី <AppIcon name="map-pin" size={13} /></a> : <strong style={{ color: 'var(--text-primary)' }}>{student.location}</strong>) : <span style={{ color: 'var(--text-secondary)' }}>មិនបានកំណត់</span>}
                             </div>
                           </div>
                        </div>
                      </div>

                      <button onClick={() => { setHoveredPhotoId(null); handleOpenEditStudent(student); }} className="btn btn-primary" style={{ width: '100%', padding: '0.85rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', borderRadius: '14px', border: 'none', fontSize: '1.05rem', fontWeight: 700, marginTop: '0.5rem', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)' }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                        កែប្រែព័ត៌មានលម្អិតសិស្ស
                      </button>
                    </div>
                  </div>,
                  document.body
                  );
                  })()}
                </td>}
                
                {visibleColumns.includes('photoLink') && <td style={{ whiteSpace: 'nowrap' }}>
                  {renderCell(student, 'photo', student.photo ? (
                    <a href={convertDriveImageLink(student.photo)} target="_blank" rel="noopener noreferrer" style={{ color: '#ec4899', textDecoration: 'underline', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }} onClick={e => e.stopPropagation()}>Link <AppIcon name="external-link" size={12} /></a>
                  ) : <span style={{ color: 'var(--text-secondary)' }}>គ្មាន</span>)}
                </td>}

                {visibleColumns.includes('studentId') && <td style={{
                  width: 'var(--student-id-col-w)',
                  minWidth: 'var(--student-id-col-w)',
                  boxSizing: 'border-box',
                  whiteSpace: 'nowrap',
                }}>{renderCell(student, 'studentId', <code style={{ fontSize: '0.79rem', fontWeight: 700 }}>{student.studentId}</code>)}</td>}
                {visibleColumns.includes('fullName') && (() => {
                  const rowMissing = getStudentMissingInfo(student);
                  return (
                  <td className="student-name-text student-fullname-col" style={{
                    position: 'sticky',
                    left: fullNameLeft,
                    zIndex: 4,
                    background: stickyRowBg,
                    borderRight: '1px solid var(--border-color)',
                    boxShadow: '4px 0 8px -2px rgba(0, 0, 0, 0.08)',
                    whiteSpace: 'nowrap',
                  }}>
                    {renderCell(
                      student,
                      'fullName',
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}>
                        <span className="student-name-text">{student.fullName}</span>
                        {rowMissing.count > 0 && (
                          <span
                            title={rowMissing.tooltipText}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.16rem',
                              padding: '0.05rem 0.34rem',
                              borderRadius: '999px',
                              fontSize: '0.64rem',
                              fontWeight: 700,
                              background: 'rgba(220, 38, 38, 0.12)',
                              color: MISSING_INFO_COLOR,
                              borderWidth: '1px',
                              borderStyle: 'solid',
                              borderColor: 'rgba(220, 38, 38, 0.28)',
                            }}
                          >
                            <AppIcon name="alert-triangle" size={10} />
                            <span>ខ្វះ {rowMissing.count}</span>
                          </span>
                        )}
                      </span>
                    )}
                  </td>
                  );
                })()}
                {visibleColumns.includes('englishName') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'englishName', student.englishName)}</td>}
                
                {visibleColumns.includes('gender') && <td style={{ whiteSpace: 'nowrap' }}>
                  {renderCell(student, 'gender', <span style={{ 
                    fontSize: '0.73rem', padding: '0.12rem 0.42rem', borderRadius: '20px', fontWeight: 600, whiteSpace: 'nowrap',
                    background: student.gender === 'ស្រី' ? 'rgba(236, 72, 153, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                    color: student.gender === 'ស្រី' ? '#ec4899' : '#3b82f6'
                  }}>
                    {student.gender}
                  </span>)}
                </td>}
                
                {visibleColumns.includes('level') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'level', student.level)}</td>}
                {visibleColumns.includes('shift') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'shift', student.shift)}</td>}
                {visibleColumns.includes('enrollDate') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'enrollDate', formatEnrollToDay(student.enrollDate))}</td>}
                
                {visibleColumns.includes('fee') && <td style={{ fontWeight: 600, color: 'var(--accent-secondary)', whiteSpace: 'nowrap' }}>
                  {renderCell(student, 'fee', student.fee)}
                </td>}

                {visibleColumns.includes('status') && <td style={{ whiteSpace: 'nowrap' }}>
                  {renderCell(student, 'status', <span style={{ 
                    fontSize: '0.73rem', padding: '0.12rem 0.42rem', borderRadius: '20px', fontWeight: 600, whiteSpace: 'nowrap',
                    background: student.status === 'កំពុងសិក្សា' ? 'rgba(16, 185, 129, 0.1)' : student.status === 'ព្យួរការសិក្សា' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                    color: student.status === 'កំពុងសិក្សា' ? '#10b981' : student.status === 'ព្យួរការសិក្សា' ? '#f59e0b' : '#ef4444'
                  }}>
                    {student.status || 'កំពុងសិក្សា'}
                  </span>)}
                </td>}
                
                {visibleColumns.includes('className') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'className', student.className)}</td>}
                {visibleColumns.includes('teacherName') && <td style={{ cursor: 'default', whiteSpace: 'nowrap' }}>{student.teacherName}</td>}
                {visibleColumns.includes('dob') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'dob', formatDOBToYear(student.dob))}</td>}
                {visibleColumns.includes('address') && <td style={{ minWidth: '110px', maxWidth: '200px' }}>{renderCell(student, 'address', student.address)}</td>}
                
                {visibleColumns.includes('location') && <td style={{ whiteSpace: 'nowrap' }}>
                  {renderCell(student, 'location', student.location && (student.location.startsWith('http://') || student.location.startsWith('https://')) ? (
                    <a href={student.location} target="_blank" rel="noopener noreferrer" style={{ color: '#3b82f6', textDecoration: 'underline', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }} onClick={e => e.stopPropagation()}>
                      Link <AppIcon name="map-pin" size={12} />
                    </a>
                  ) : student.location)}
                </td>}
                
                {visibleColumns.includes('transport') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'transport', student.transport)}</td>}
                
                {visibleColumns.includes('contact') && <td style={{ whiteSpace: 'nowrap' }}>
                  {renderCell(student, 'contact', student.contact ? (
                    student.contact.startsWith('http://') || student.contact.startsWith('https://') ? (
                      <a href={student.contact} target="_blank" rel="noopener noreferrer" style={{ color: '#8b5cf6', textDecoration: 'underline', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }} onClick={e => e.stopPropagation()}>
                        Link <AppIcon name="external-link" size={12} />
                      </a>
                    ) : student.contact
                  ) : '')}
                </td>}
                
                {visibleColumns.includes('father') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'father', student.father)}</td>}
                {visibleColumns.includes('mother') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'mother', student.mother)}</td>}
                {visibleColumns.includes('phoneNum') && <td style={{ whiteSpace: 'nowrap' }}>{renderCell(student, 'phoneNum', student.phoneNum)}</td>}
                
                {visibleColumns.includes('updatedAt') && <td style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                  {formatLastModified(student.updatedAt)}
                </td>}
                
                {/* Actions */}
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <div style={{ display: 'flex', gap: '0.28rem', justifyContent: 'flex-end' }}>
                    {role === 'admin' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHistoryModalStudent(student);
                        }}
                        className="btn"
                        style={{ padding: '0.28rem', background: 'rgba(124, 58, 237, 0.1)', color: '#7c3aed', border: 'none', cursor: 'pointer' }}
                        title="ប្រវត្តិកែប្រែ & បង់ប្រាក់"
                      >
                        <AppIcon name="clock" size={13} />
                      </button>
                    )}
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleOpenEditStudent(student); }} 
                      className="btn" 
                      style={{ padding: '0.28rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', border: 'none', cursor: 'pointer' }} 
                      title="កែប្រែតាម Pop-up"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleDeleteStudent(student.id); }} 
                      className="btn" 
                      disabled={isStudentTableLocked}
                      style={{ padding: '0.28rem', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', border: 'none', opacity: isStudentTableLocked ? 0.4 : 1 }} 
                      title="លុប"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                  </div>
                </td>
              </tr>
            );
            })}
            {filteredAndSortedStudents.length === 0 && (
              <tr>
                <td colSpan={22} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  មិនមានទិន្នន័យសិស្សត្រូវគ្នានឹងការស្វែងរកទេ។
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TopSyncedScrollTable>

      </div>

      {/* STUDENT MODAL (Responsive Opaque Modals) */}
      {isStudentModalOpen && (
        <div 
          onClick={() => setIsStudentModalOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="glass-panel animate-fade-in post-read-modal" 
            style={{ display: 'flex', flexDirection: 'column', background: 'var(--modal-bg)', padding: '2rem', paddingBottom: '1.5rem', overflow: 'hidden' }}
          >
            <h2 style={{ margin: '0 0 1.5rem 0' }}>
              {studentEditId ? 'កែប្រែព័ត៌មានសិស្ស' : 'បន្ថែមសិស្សថ្មី'}
            </h2>
            
            {/* Part 1 Header Toggle */}
            <div style={{ flex: 1, overflowY: 'auto', paddingRight: '0.5rem', marginBottom: '1.5rem', display: 'flex', flexDirection: 'column' }}>
            <div 
              onClick={() => setShowPart1(!showPart1)} 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between', 
                background: 'rgba(99, 102, 241, 0.08)', 
                border: '1px solid rgba(99, 102, 241, 0.15)', 
                padding: '0.75rem 1.25rem', 
                borderRadius: '8px', 
                cursor: 'pointer', 
                marginBottom: '1rem',
                userSelect: 'none'
              }}
            >
              <span style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AppIcon name="graduation-cap" size={18} style={{ color: '#6366f1' }} /> ផ្នែកទី១៖ ព័ត៌មានសិក្សា (Student ID ដល់ Fee)
              </span>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <AppIcon name={showPart1 ? 'chevron-down' : 'chevron-right'} size={15} /> {showPart1 ? 'លាក់ (Hide)' : 'បង្ហាញ (Show)'}
              </span>
            </div>

            {showPart1 && (
              <div className="animate-fade-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>អត្តលេខ (Student ID) *</label>
                  <input type="text" className="input-field" value={studentIdField} onChange={e => setStudentIdField(e.target.value)} placeholder="ឧ. BS0001" />
                </div>
                
                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ឈ្មោះពេញ (Khmer Name) *</label>
                  <input type="text" className="input-field" value={studentFullNameField} onChange={e => setStudentFullNameField(e.target.value)} placeholder="ឧ. លី តិចស្រេង" />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ឈ្មោះឡាតាំង (English Name) *</label>
                  <input type="text" className="input-field" value={studentEnglishNameField} onChange={e => setStudentEnglishNameField(e.target.value)} placeholder="ឧ. Ly Tichsreng" />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ភេទ (Gender) *</label>
                  <CustomSelectDropdown
                    value={studentGenderField}
                    onChange={setStudentGenderField}
                    searchable={false}
                    placeholder="-- ជ្រើសរើសភេទ --"
                    options={toSelectOptions(genderOptions, studentGenderField)}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>កម្រិតសិក្សា (Level) *</label>
                  <CustomSelectDropdown
                    value={studentLevelField}
                    onChange={setStudentLevelField}
                    searchable={levelOptions.length > 6}
                    placeholder="-- ជ្រើសរើសកម្រិត --"
                    options={toSelectOptions(levelOptions, studentLevelField)}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>វេនសិក្សា (Shift) *</label>
                  <CustomSelectDropdown
                    value={studentShiftField}
                    onChange={setStudentShiftField}
                    searchable={shiftOptions.length > 6}
                    placeholder="-- ជ្រើសរើសវេន --"
                    options={toSelectOptions(shiftOptions, studentShiftField)}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ថ្ងៃចូលរៀន (Enroll Date) *</label>
                  <CustomDatePicker selected={studentEnrollDateField} onChange={(date) => setStudentEnrollDateField(date)} className="input-field" />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ថ្លៃសិក្សា (Fee) [1 = 1000៛] *</label>
                  <input type="number" className="input-field" value={studentFeeField} onChange={e => setStudentFeeField(e.target.value)} placeholder="ឧ. 120 (120,000៛)" />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ថ្នាក់រៀន (Class)</label>
                  <CustomSelectDropdown
                    value={studentClassIdField}
                    onChange={(classId) => {
                      setStudentClassIdField(classId);
                      const cls = classesData.find((c: any) => c.id === classId);
                      if (cls) {
                        setStudentClassNameField(cls.classCode || cls.className || '');
                        setStudentTeacherField(cls.teacherName || '');
                      } else {
                        setStudentClassNameField('');
                        setStudentTeacherField('');
                      }
                    }}
                    placeholder="-- ជ្រើសរើសថ្នាក់រៀន --"
                    emptyOptionLabel="-- មិនទាន់កំណត់ថ្នាក់ --"
                    searchPlaceholder="ស្វែងរកលេខថ្នាក់ ឬ ឈ្មោះគ្រូ..."
                    options={classesData.map((c: any) => {
                      const code = c.classCode || c.className || 'គ្មានលេខថ្នាក់';
                      const nameSuffix = c.classCode && c.className && c.classCode !== c.className ? ` (${c.className})` : '';
                      return {
                        value: c.id,
                        label: `${code}${nameSuffix}`,
                        sublabel: `គ្រូ៖ ${c.teacherName || 'មិនទាន់កំណត់'}`,
                      };
                    })}
                  />
                </div>
              </div>
            )}

            {/* Part 2 Header Toggle */}
            <div 
              onClick={() => setShowPart2(!showPart2)} 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between', 
                background: 'rgba(139, 92, 246, 0.08)', 
                border: '1px solid rgba(139, 92, 246, 0.15)', 
                padding: '0.75rem 1.25rem', 
                borderRadius: '8px', 
                cursor: 'pointer', 
                marginBottom: '1rem',
                userSelect: 'none'
              }}
            >
              <span style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AppIcon name="home" size={18} style={{ color: '#8b5cf6' }} /> ផ្នែកទី២៖ ព័ត៌មានផ្ទាល់ខ្លួន និងទំនាក់ទំនង (DOB ដល់ Phone Num)
              </span>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <AppIcon name={showPart2 ? 'chevron-down' : 'chevron-right'} size={15} /> {showPart2 ? 'លាក់ (Hide)' : 'បង្ហាញ (Show)'}
              </span>
            </div>

            {showPart2 && (
              <div className="animate-fade-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ថ្ងៃខែឆ្នាំកំណើត (DOB)</label>
                  <CustomDatePicker selected={studentDobField} onChange={(date) => setStudentDobField(date)} className="input-field" />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>អាសយដ្ឋាន (Address)</label>
                  <CustomSelectDropdown
                    value={studentAddressField}
                    onChange={setStudentAddressField}
                    searchable={addressOptions.length > 6}
                    placeholder="-- ជ្រើសរើសអាសយដ្ឋាន --"
                    options={toSelectOptions(addressOptions, studentAddressField)}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ទីតាំង (Google Maps Link)</label>
                  <input type="text" className="input-field" value={studentLocationField} onChange={e => setStudentLocationField(e.target.value)} placeholder="https://maps.google.com/..." />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>មធ្យោបាយធ្វើដំណើរ (Transport)</label>
                  <CustomSelectDropdown
                    value={studentTransportField}
                    onChange={setStudentTransportField}
                    searchable={transportOptions.length > 6}
                    placeholder="-- ជ្រើសរើសមធ្យោបាយ --"
                    options={toSelectOptions(transportOptions, studentTransportField)}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>រូបថតសិស្ស (Photo URL)</label>
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                    <ImageUploadBox
                      onFileSelect={handlePhotoUpload}
                      currentImage={studentPhotoField ? convertDriveImageLink(studentPhotoField) : undefined}
                      isUploading={isUploadingPhoto}
                      isUploadSuccess={isUploadSuccess}
                      shape="rect"
                      width="80px"
                      height="60px"
                      isActiveModal={isStudentModalOpen}
                    />
                    <input type="text" className="input-field" value={studentPhotoField} onChange={e => setStudentPhotoField(e.target.value)} placeholder="បញ្ចូល Link ឬ Upload រូបថត" style={{ flex: 1 }} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ស្ថានភាពសិក្សា (Status)</label>
                  <CustomSelectDropdown
                    value={studentStatusField}
                    onChange={setStudentStatusField}
                    searchable={false}
                    placeholder="-- ជ្រើសរើសស្ថានភាព --"
                    options={toSelectOptions(statusOptions, studentStatusField)}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>បណ្តាញសង្គម (Facebook, Telegram, TikTok)</label>
                  <input type="text" className="input-field" value={studentContactField} onChange={e => setStudentContactField(e.target.value)} placeholder="Facebook, Telegram, TikTok ឬ Link ផ្សេងៗ" />
                </div>
                
                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ឈ្មោះឪពុក (Father Name)</label>
                  <input type="text" className="input-field" value={studentFatherField} onChange={e => setStudentFatherField(e.target.value)} placeholder="ឧ. លី សុវណ្ណ" />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>ឈ្មោះម្តាយ (Mother Name)</label>
                  <input type="text" className="input-field" value={studentMotherField} onChange={e => setStudentMotherField(e.target.value)} placeholder="ឧ. មាស សុខ" />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500 }}>លេខទូរស័ព្ទ (Phone Num)</label>
                  <input type="text" className="input-field" value={studentPhoneNumField} onChange={e => setStudentPhoneNumField(e.target.value)} placeholder="ឧ. 012345678" />
                </div>
              </div>
            )}

            </div>
            {studentEditId && (
              <div style={{ marginBottom: '0.85rem' }}>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  មូលហេតុនៃការកែប្រែ (ស្រេចចិត្ត - សម្រាប់ Audit Log)
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={studentEditReason}
                  onChange={(e) => setStudentEditReason(e.target.value)}
                  placeholder="ឧ. កែថ្លៃសិក្សាតាមការព្រមព្រៀង ឬ ប្តូរវេនសិក្សា..."
                />
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
              <button className="btn" style={{ background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }} onClick={() => setIsStudentModalOpen(false)}>បោះបង់</button>
              <button className="btn btn-primary" onClick={handleSaveStudent} style={{ padding: '0.75rem 2rem' }}>រក្សាទុក</button>
            </div>
          </div>
        </div>
      )}

      {isSyncSettingsModalOpen && (
        <div 
          className="animate-fade-in" 
          onClick={() => setIsSyncSettingsModalOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
        >
          <div 
            className="glass-panel animate-slide-up post-read-modal" 
            onClick={e => e.stopPropagation()} 
            style={{ maxWidth: '600px', width: '90%', background: 'var(--modal-bg)', padding: '2rem', borderRadius: '12px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)' }}>ការកំណត់ Google Sheets (សិស្ស)</h2>
              <button className="btn" onClick={() => setIsSyncSettingsModalOpen(false)} style={{ padding: '0.5rem', background: 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><AppIcon name="x" size={18} /></button>
            </div>
            
            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>
                Google Sheet Link ឬ Spreadsheet ID
              </label>
              <input 
                type="text" 
                className="input-field" 
                value={syncSettings?.googleSheetUrl || ''}
                onChange={e => setSyncSettings({...syncSettings, googleSheetUrl: e.target.value})}
                placeholder="https://docs.google.com/spreadsheets/d/1xxxx/edit"
                style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--main-bg)', color: 'var(--text-primary)' }}
              />
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.5rem', lineHeight: 1.5 }}>
                បញ្ចូលតំណភ្ជាប់ (Link) ទៅកាន់ឯកសារ Google Sheets របស់អ្នក។<br/>
                <b>ចំណាំ:</b> កុំភ្លេច Share ឯកសារទៅកាន់ Email នេះ: <br/>
                <code style={{ background: 'var(--main-bg)', padding: '2px 5px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>bsis-936@high-magpie-503702-t0.iam.gserviceaccount.com</code> និងកំណត់សិទ្ធិជា <b>Editor</b>!
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
              <button 
                className="btn" 
                onClick={() => setIsSyncSettingsModalOpen(false)}
                style={{ background: 'var(--main-bg)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}
              >
                បិទ
              </button>
              <button 
                className="btn btn-primary"
                onClick={async () => {
                  try {
                    await settingsService.add({ ...syncSettings, id: 'studentSettings' }, 'studentSettings');
                    localStorage.setItem('studentGoogleSheetUrl', syncSettings.googleSheetUrl);
                    setIsSyncSettingsModalOpen(false);
                  } catch(e) {
                    alert('មានបញ្ហាក្នុងការរក្សាទុក!');
                  }
                }}
              >
                រក្សាទុក
              </button>
            </div>
          </div>
        </div>
      )}
    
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

      <EntityAuditHistoryModal
        isOpen={Boolean(historyModalStudent)}
        onClose={() => setHistoryModalStudent(null)}
        title={`ប្រវត្តិកែប្រែ៖ ${historyModalStudent?.fullName || ''}`}
        subtitle={`អត្តលេខ៖ ${historyModalStudent?.studentId || '-'} | ថ្នាក់៖ ${historyModalStudent?.className || '-'}`}
        entityId={historyModalStudent?.id}
        studentId={historyModalStudent?.id}
        canRestore={role === 'admin'}
      />

      <StudentIdCardPrintModal
        isOpen={isCardPrintModalOpen}
        onClose={() => setIsCardPrintModalOpen(false)}
        allStudents={students}
        classesData={classesData}
        initialSelectedIds={selectedStudentIds}
      />
  
</>
  );
}
