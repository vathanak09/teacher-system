"use client";
import React, { useState } from 'react';
import { AppIcon } from '@/components/AppIcons';
import { useBackClose } from '@/utils/useBackClose';
import {
  DEFAULT_TEACHER_GUIDE_CONFIG,
  GuideChecklistItem,
  GuideOnboardingStep,
  TEACHER_GUIDE_THEMES,
  TeacherGuideChecklistFreq,
  TeacherGuideThemeKey,
  TeacherGuideWeek5Mode,
  TeacherMonthlyGuideConfig,
} from './teacherGuideModel';

type EditorTab = 'general' | 'duties' | 'onboarding' | 'notes';

interface TeacherGuideEditorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  config: TeacherMonthlyGuideConfig;
  onChange: (next: TeacherMonthlyGuideConfig) => void;
  onSave: (cfg: TeacherMonthlyGuideConfig) => Promise<void>;
  saving: boolean;
  saveFeedback: 'idle' | 'saved' | 'error';
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.46rem 0.65rem',
  borderRadius: '9px',
  border: '1px solid var(--border-color)',
  background: 'var(--bg-secondary)',
  color: 'var(--text-primary)',
  fontSize: '0.82rem',
  outline: 'none',
  fontFamily: 'inherit',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: 700,
  color: 'var(--text-secondary)',
  marginBottom: '0.24rem',
};

export default function TeacherGuideEditorDrawer({
  isOpen,
  onClose,
  config,
  onChange,
  onSave,
  saving,
  saveFeedback,
}: TeacherGuideEditorDrawerProps) {
  const [tab, setTab] = useState<EditorTab>('general');
  useBackClose(isOpen, onClose, 'teacher-guide:editor');

  if (!isOpen) return null;

  const updateField = <K extends keyof TeacherMonthlyGuideConfig>(
    key: K,
    value: TeacherMonthlyGuideConfig[K]
  ) => {
    onChange({ ...config, [key]: value });
  };

  const updateDaily = (idx: number, patch: Partial<TeacherMonthlyGuideConfig['dailyDuties'][number]>) => {
    const next = config.dailyDuties.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    updateField('dailyDuties', next);
  };

  const updatePillar = (idx: number, patch: Partial<TeacherMonthlyGuideConfig['weeklyPillars'][number]>) => {
    const next = config.weeklyPillars.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    updateField('weeklyPillars', next);
  };

  const updateOnboarding = (idx: number, patch: Partial<GuideOnboardingStep>) => {
    const next = config.onboardingSteps.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    updateField('onboardingSteps', next);
  };

  const addOnboardingStep = () => {
    if (config.onboardingSteps.length >= 8) return;
    const nextIdx = config.onboardingSteps.length + 1;
    updateField('onboardingSteps', [
      ...config.onboardingSteps,
      {
        id: `onb-${Date.now()}`,
        stepNum: String(nextIdx),
        title: 'ជំហានថ្មី',
        desc: 'ពន្យល់ខ្លីៗអ្វីដែលគ្រូថ្មីត្រូវធ្វើ។',
        menuPath: 'ទំព័រដើម',
        icon: 'check-circle',
        color: '#0f766e',
      },
    ]);
  };

  const removeOnboardingStep = (idx: number) => {
    if (config.onboardingSteps.length <= 1) return;
    updateField(
      'onboardingSteps',
      config.onboardingSteps.filter((_, i) => i !== idx)
    );
  };

  const updateChecklist = (idx: number, patch: Partial<GuideChecklistItem>) => {
    const next = config.checklistItems.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    updateField('checklistItems', next);
  };

  const addChecklistRow = () => {
    if (config.checklistItems.length >= 12) return;
    updateField('checklistItems', [
      ...config.checklistItems,
      {
        id: `chk-${Date.now()}`,
        label: 'កិច្ចការបន្ថែមថ្មី',
        detail: '',
        freq: 'custom',
      },
    ]);
  };

  const removeChecklistRow = (idx: number) => {
    if (config.checklistItems.length <= 1) return;
    updateField(
      'checklistItems',
      config.checklistItems.filter((_, i) => i !== idx)
    );
  };

  const tabs: { id: EditorTab; label: string; icon: 'sliders' | 'layers' | 'users' | 'pin' }[] = [
    { id: 'general', label: 'ទូទៅ & ពណ៌', icon: 'sliders' },
    { id: 'duties', label: 'កិច្ចការប្រចាំខែ', icon: 'layers' },
    { id: 'onboarding', label: 'គ្រូថ្មី & Checklist', icon: 'users' },
    { id: 'notes', label: 'កំណត់សម្គាល់', icon: 'pin' },
  ];

  return (
    <div
      className="no-print"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        display: 'flex',
        justifyContent: 'flex-end',
        background: 'rgba(15, 23, 42, 0.35)',
        backdropFilter: 'blur(2px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        style={{
          width: 'min(460px, 100vw)',
          height: '100%',
          background: 'var(--modal-bg, #ffffff)',
          borderLeft: '1px solid var(--border-color)',
          boxShadow: '-12px 0 36px rgba(15, 23, 42, 0.18)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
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
            <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              កែប្រែខ្លឹមសារមគ្គុទ្ទេសក៍ (Admin)
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
              មើលលទ្ធផល Live លើក្រដាស A4 ភ្លាមៗ រួចចុច «រក្សាទុក»
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="បិទ"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '0.25rem',
            padding: '0.5rem 0.7rem',
            borderBottom: '1px solid var(--border-color)',
            background: 'var(--bg-secondary)',
          }}
        >
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                style={{
                  padding: '0.42rem 0.25rem',
                  borderRadius: '8px',
                  border: active ? '1px solid var(--primary-color)' : '1px solid transparent',
                  background: active ? 'var(--modal-bg, #fff)' : 'transparent',
                  color: active ? 'var(--primary-color)' : 'var(--text-secondary)',
                  fontSize: '0.71rem',
                  fontWeight: 700,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                  cursor: 'pointer',
                }}
              >
                <AppIcon name={t.icon} size={14} />
                <span style={{ whiteSpace: 'nowrap' }}>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '0.9rem 1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
          }}
        >
          {tab === 'general' && (
            <>
              <div>
                <label style={labelStyle}>ចំណងជើងធំ (ទំព័រ ១)</label>
                <input
                  style={inputStyle}
                  value={config.title}
                  onChange={(e) => updateField('title', e.target.value)}
                />
              </div>
              <div>
                <label style={labelStyle}>ចំណងជើងរង</label>
                <textarea
                  style={{ ...inputStyle, minHeight: '56px', resize: 'vertical' }}
                  value={config.subtitle}
                  onChange={(e) => updateField('subtitle', e.target.value)}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                <div>
                  <label style={labelStyle}>ឈ្មោះការិយាល័យ</label>
                  <input
                    style={inputStyle}
                    value={config.officeName}
                    onChange={(e) => updateField('officeName', e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>អ្នកបញ្ជាក់ (ហត្ថលេខា)</label>
                  <input
                    style={inputStyle}
                    value={config.issuerName}
                    onChange={(e) => updateField('issuerName', e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label style={labelStyle}>ពាក្យស្លោកខ្លី (Badge)</label>
                <input
                  style={inputStyle}
                  value={config.mottoBadge}
                  onChange={(e) => updateField('mottoBadge', e.target.value)}
                />
              </div>

              {/* Theme Color Picker */}
              <div>
                <label style={labelStyle}>ពណ៌រចនាបទ A4 (សន្សំទឹកថ្នាំ)</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.45rem' }}>
                  {(Object.keys(TEACHER_GUIDE_THEMES) as TeacherGuideThemeKey[]).map((key) => {
                    const th = TEACHER_GUIDE_THEMES[key];
                    const selected = config.themeColor === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => updateField('themeColor', key)}
                        style={{
                          padding: '0.45rem 0.6rem',
                          borderRadius: '10px',
                          border: selected ? `2px solid ${th.primary}` : '1px solid var(--border-color)',
                          background: selected ? th.primarySoft : 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          cursor: 'pointer',
                        }}
                      >
                        <span
                          style={{
                            width: '16px',
                            height: '16px',
                            borderRadius: '50%',
                            background: th.primary,
                            flexShrink: 0,
                          }}
                        />
                        <span>{th.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Display Toggles */}
              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  padding: '0.7rem 0.8rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.55rem',
                  background: 'var(--bg-secondary)',
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={config.showPage2}
                    onChange={(e) => updateField('showPage2', e.target.checked)}
                  />
                  បង្ហាញទំព័រទី ២ (មគ្គុទ្ទេសក៍គ្រូថ្មី & Checklist)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={config.showExamDates}
                    onChange={(e) => updateField('showExamDates', e.target.checked)}
                  />
                  ទាញថ្ងៃប្រឡងផ្ទាល់ពីតារាងតាមដានប្រចាំខែ
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={config.showSignatureBox}
                    onChange={(e) => updateField('showSignatureBox', e.target.checked)}
                  />
                  បង្ហាញប្រអប់ហត្ថលេខានៅទំព័រទី ២
                </label>
                <div>
                  <label style={{ ...labelStyle, marginTop: '0.2rem' }}>ការបង្ហាញសប្តាហ៍ទី ៥ (W5)</label>
                  <select
                    style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                    value={config.week5Mode}
                    onChange={(e) => updateField('week5Mode', e.target.value as TeacherGuideWeek5Mode)}
                  >
                    <option value="auto">ស្វ័យប្រវត្តិ (បង្ហាញពេលខែនោះបើក W5)</option>
                    <option value="show">បង្ហាញ W5 ជានិច្ច</option>
                    <option value="hide">លាក់ W5 (តែ W1–W4)</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {tab === 'duties' && (
            <>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                កិច្ចការប្រចាំថ្ងៃ (ទំព័រ ១)
              </div>
              {config.dailyDuties.map((item, idx) => (
                <div
                  key={item.id}
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    padding: '0.6rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                    background: 'var(--bg-secondary)',
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '0.4rem' }}>
                    <input
                      style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                      value={item.title}
                      placeholder="ចំណងជើង"
                      onChange={(e) => updateDaily(idx, { title: e.target.value })}
                    />
                    <input
                      style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                      value={item.routeHint}
                      placeholder="ឈ្មោះ Menu"
                      onChange={(e) => updateDaily(idx, { routeHint: e.target.value })}
                    />
                  </div>
                  <input
                    style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                    value={item.desc}
                    placeholder="ពន្យល់ខ្លី"
                    onChange={(e) => updateDaily(idx, { desc: e.target.value })}
                  />
                </div>
              ))}

              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
                សសរស្តម្ភប្រចាំសប្តាហ៍ (ទំព័រ ១)
              </div>
              {config.weeklyPillars.map((item, idx) => (
                <div
                  key={item.id}
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    padding: '0.6rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                    background: 'var(--bg-secondary)',
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '0.4rem' }}>
                    <input
                      style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                      value={item.title}
                      placeholder="ចំណងជើង"
                      onChange={(e) => updatePillar(idx, { title: e.target.value })}
                    />
                    <input
                      style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                      value={item.freqLabel}
                      placeholder="កម្រិតធ្វើ"
                      onChange={(e) => updatePillar(idx, { freqLabel: e.target.value })}
                    />
                  </div>
                  <textarea
                    style={{ ...inputStyle, background: 'var(--modal-bg, #fff)', minHeight: '48px', resize: 'vertical' }}
                    value={item.desc}
                    placeholder="សេចក្តីពន្យល់"
                    onChange={(e) => updatePillar(idx, { desc: e.target.value })}
                  />
                  <input
                    style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                    value={item.tip}
                    placeholder="គន្លឹះខ្លី"
                    onChange={(e) => updatePillar(idx, { tip: e.target.value })}
                  />
                </div>
              ))}

              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
                វិញ្ញាសាប្រឡង ៣ ដំណាក់កាល & វិន័យ
              </div>
              <input
                style={inputStyle}
                value={config.examPrepareTitle}
                placeholder="ចំណងជើងថ្ងៃទី ២០"
                onChange={(e) => updateField('examPrepareTitle', e.target.value)}
              />
              <textarea
                style={{ ...inputStyle, minHeight: '44px' }}
                value={config.examStageNotes.s1}
                placeholder="① ប្រគល់វិញ្ញាសា"
                onChange={(e) =>
                  updateField('examStageNotes', { ...config.examStageNotes, s1: e.target.value })
                }
              />
              <textarea
                style={{ ...inputStyle, minHeight: '44px' }}
                value={config.examStageNotes.s2}
                placeholder="② បានបញ្ចូលពិន្ទុ"
                onChange={(e) =>
                  updateField('examStageNotes', { ...config.examStageNotes, s2: e.target.value })
                }
              />
              <textarea
                style={{ ...inputStyle, minHeight: '44px' }}
                value={config.examStageNotes.s3}
                placeholder="③ ចេញលទ្ធផលរួច"
                onChange={(e) =>
                  updateField('examStageNotes', { ...config.examStageNotes, s3: e.target.value })
                }
              />
              <input
                style={inputStyle}
                value={config.disciplineTitle}
                placeholder="ចំណងជើងវិន័យ"
                onChange={(e) => updateField('disciplineTitle', e.target.value)}
              />
              <textarea
                style={{ ...inputStyle, minHeight: '56px' }}
                value={config.disciplineNote}
                placeholder="សេចក្តីពន្យល់អវត្តមាន & មកយឺត"
                onChange={(e) => updateField('disciplineNote', e.target.value)}
              />
            </>
          )}

          {tab === 'onboarding' && (
            <>
              <div>
                <label style={labelStyle}>ចំណងជើងផ្នែកគ្រូថ្មី</label>
                <input
                  style={inputStyle}
                  value={config.onboardingTitle}
                  onChange={(e) => updateField('onboardingTitle', e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  ជំហានគ្រូថ្មី ({config.onboardingSteps.length}/8)
                </span>
                <button
                  type="button"
                  onClick={addOnboardingStep}
                  disabled={config.onboardingSteps.length >= 8}
                  style={{
                    padding: '0.28rem 0.6rem',
                    borderRadius: '8px',
                    border: '1px solid var(--primary-color)',
                    background: 'transparent',
                    color: 'var(--primary-color)',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + បន្ថែមជំហាន
                </button>
              </div>
              {config.onboardingSteps.map((step, idx) => (
                <div
                  key={step.id}
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    padding: '0.58rem',
                    background: 'var(--bg-secondary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                    <input
                      style={{ ...inputStyle, width: '56px', textAlign: 'center', background: 'var(--modal-bg, #fff)' }}
                      value={step.stepNum}
                      onChange={(e) => updateOnboarding(idx, { stepNum: e.target.value })}
                    />
                    <input
                      style={{ ...inputStyle, flex: 1, background: 'var(--modal-bg, #fff)' }}
                      value={step.title}
                      onChange={(e) => updateOnboarding(idx, { title: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => removeOnboardingStep(idx)}
                      disabled={config.onboardingSteps.length <= 1}
                      style={{
                        border: 'none',
                        background: 'rgba(239,68,68,0.12)',
                        color: '#dc2626',
                        borderRadius: '7px',
                        padding: '0.38rem',
                        cursor: 'pointer',
                      }}
                    >
                      <AppIcon name="trash" size={13} />
                    </button>
                  </div>
                  <input
                    style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                    value={step.desc}
                    placeholder="ពន្យល់ខ្លី"
                    onChange={(e) => updateOnboarding(idx, { desc: e.target.value })}
                  />
                  <input
                    style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                    value={step.menuPath}
                    placeholder="ផ្លូវចូល Menu"
                    onChange={(e) => updateOnboarding(idx, { menuPath: e.target.value })}
                  />
                </div>
              ))}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.3rem' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  តារាង Checklist ធីកដៃ ({config.checklistItems.length}/12)
                </span>
                <button
                  type="button"
                  onClick={addChecklistRow}
                  disabled={config.checklistItems.length >= 12}
                  style={{
                    padding: '0.28rem 0.6rem',
                    borderRadius: '8px',
                    border: '1px solid var(--primary-color)',
                    background: 'transparent',
                    color: 'var(--primary-color)',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + បន្ថែមជួរ
                </button>
              </div>
              {config.checklistItems.map((row, idx) => (
                <div
                  key={row.id}
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    padding: '0.52rem',
                    background: 'var(--bg-secondary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.32rem',
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                    <input
                      style={{ ...inputStyle, flex: 1, background: 'var(--modal-bg, #fff)' }}
                      value={row.label}
                      onChange={(e) => updateChecklist(idx, { label: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => removeChecklistRow(idx)}
                      disabled={config.checklistItems.length <= 1}
                      style={{
                        border: 'none',
                        background: 'rgba(239,68,68,0.12)',
                        color: '#dc2626',
                        borderRadius: '7px',
                        padding: '0.38rem',
                        cursor: 'pointer',
                      }}
                    >
                      <AppIcon name="trash" size={13} />
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '0.35rem' }}>
                    <input
                      style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                      value={row.detail}
                      placeholder="សេចក្តីលម្អិតខ្លី"
                      onChange={(e) => updateChecklist(idx, { detail: e.target.value })}
                    />
                    <select
                      style={{ ...inputStyle, background: 'var(--modal-bg, #fff)' }}
                      value={row.freq}
                      onChange={(e) =>
                        updateChecklist(idx, { freq: e.target.value as TeacherGuideChecklistFreq })
                      }
                    >
                      <option value="daily">ប្រចាំថ្ងៃ</option>
                      <option value="weekly">ប្រចាំសប្តាហ៍</option>
                      <option value="w4">សប្តាហ៍ទី ៤</option>
                      <option value="custom">បន្ថែម</option>
                    </select>
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === 'notes' && (
            <>
              <div>
                <label style={labelStyle}>ចំណងជើងប្រអប់ចំណាំពិសេស (ទំព័រ ១)</label>
                <input
                  style={inputStyle}
                  value={config.extraNoteTitle}
                  onChange={(e) => updateField('extraNoteTitle', e.target.value)}
                />
              </div>
              <div>
                <label style={labelStyle}>ខ្លឹមសារចំណាំពិសេស (ទុកទទេដើម្បីលាក់ប្រអប់)</label>
                <textarea
                  style={{ ...inputStyle, minHeight: '90px', resize: 'vertical' }}
                  value={config.extraNoteBody}
                  onChange={(e) => updateField('extraNoteBody', e.target.value)}
                />
              </div>
              <div>
                <label style={labelStyle}>ព័ត៌មានទំនាក់ទំនង (បាតទំព័រ)</label>
                <input
                  style={inputStyle}
                  value={config.contactLine}
                  onChange={(e) => updateField('contactLine', e.target.value)}
                />
              </div>
              <div>
                <label style={labelStyle}>តំណភ្ជាប់ / អាសយដ្ឋានប្រព័ន្ធ (បាតទំព័រ — Optional)</label>
                <input
                  style={inputStyle}
                  placeholder="ឧ. school.bsis.edu.kh"
                  value={config.portalUrlLabel}
                  onChange={(e) => updateField('portalUrlLabel', e.target.value)}
                />
              </div>
              <div
                style={{
                  marginTop: '0.5rem',
                  border: '1px dashed #f59e0b',
                  background: 'rgba(245, 158, 11, 0.08)',
                  borderRadius: '10px',
                  padding: '0.7rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                }}
              >
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  ស្តារអត្ថបទទាំងអស់ទៅគម្រូដើមប្រព័ន្ធ
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ ...DEFAULT_TEACHER_GUIDE_CONFIG })}
                  style={{
                    padding: '0.35rem 0.7rem',
                    borderRadius: '8px',
                    border: '1px solid #d97706',
                    background: '#fff',
                    color: '#b45309',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  កំណត់ឡើងវិញ
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer Save Bar */}
        <div
          style={{
            padding: '0.75rem 1rem',
            borderTop: '1px solid var(--border-color)',
            background: 'var(--modal-bg, #fff)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
          }}
        >
          <span
            style={{
              fontSize: '0.76rem',
              fontWeight: 700,
              color:
                saveFeedback === 'saved'
                  ? '#059669'
                  : saveFeedback === 'error'
                    ? '#dc2626'
                    : 'var(--text-secondary)',
            }}
          >
            {saveFeedback === 'saved'
              ? 'បានរក្សាទុកក្នុង DB ✓'
              : saveFeedback === 'error'
                ? 'រក្សាទុកបរាជ័យ!'
                : 'កែរួចចុចរក្សាទុក'}
          </span>
          <div style={{ display: 'flex', gap: '0.45rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.46rem 0.85rem',
                borderRadius: '9px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              បិទ
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave(config)}
              style={{
                padding: '0.46rem 1.05rem',
                borderRadius: '9px',
                border: 'none',
                background: 'linear-gradient(135deg, #0f766e, #0284c7)',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.8rem',
                cursor: saving ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <AppIcon name="check" size={14} />
              <span>{saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
