"use client";

import React from 'react';
import { AppIcon, AppIconName } from '@/components/AppIcons';

export interface DashboardSectionProps {
  title: string;
  subtitle?: string;
  icon: AppIconName;
  accentColor: string;
  badge?: string;
  actions?: React.ReactNode;
  noBodyPadding?: boolean;
  children: React.ReactNode;
}

export default function DashboardSection({
  title,
  subtitle,
  icon,
  accentColor,
  badge,
  actions,
  noBodyPadding = false,
  children,
}: DashboardSectionProps) {
  return (
    <section
      className="dashboard-section"
      style={
        {
          '--section-accent': accentColor,
        } as React.CSSProperties
      }
    >
      <div className="dashboard-section-header">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.7rem',
            minWidth: 0,
            flex: '1 1 220px',
          }}
        >
          <div className="dashboard-section-icon">
            <AppIcon name={icon} size={18} strokeWidth={2.2} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                flexWrap: 'wrap',
              }}
            >
              <h2 className="dashboard-section-title">{title}</h2>
              {badge && <span className="dashboard-section-badge">{badge}</span>}
            </div>
            {subtitle && <p className="dashboard-section-subtitle">{subtitle}</p>}
          </div>
        </div>

        {actions && <div className="dashboard-section-actions">{actions}</div>}
      </div>

      <div
        className={
          noBodyPadding
            ? 'dashboard-section-body dashboard-section-body-flush'
            : 'dashboard-section-body'
        }
      >
        {children}
      </div>
    </section>
  );
}
