"use client";

import React, { useState } from 'react';
import { AppIcon, AppIconName } from '@/components/AppIcons';
import {
  PostAttachedFile,
  PostAttachedFileKind,
  formatPostFileSize,
  getPostFileTypeMeta,
  resolvePostAttachmentUrls,
} from '@/utils/postAttachments';

export interface PostAttachedFilesViewerProps {
  files: PostAttachedFile[];
}

function getKindIconName(kind: PostAttachedFileKind): AppIconName {
  switch (kind) {
    case 'image':
      return 'image';
    case 'audio':
      return 'volume';
    case 'video':
      return 'disc';
    case 'archive':
      return 'package';
    case 'link':
      return 'external-link';
    default:
      return 'file-text';
  }
}

export default function PostAttachedFilesViewer({ files }: PostAttachedFilesViewerProps) {
  const [previewId, setPreviewId] = useState<string | null>(null);

  if (!files || files.length === 0) return null;

  return (
    <div
      className="glass-panel"
      style={{
        marginBottom: '1.25rem',
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid var(--border-color)',
        background: 'var(--card-bg)',
      }}
    >
      <div
        style={{
          padding: '0.65rem 0.9rem',
          background: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: 'rgba(13, 148, 136, 0.14)',
              color: '#0f766e',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AppIcon name="folder" size={15} />
          </div>
          <span style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
            ឯកសារភ្ជាប់ ({files.length})
          </span>
        </div>
      </div>

      <div style={{ padding: '0.7rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {files.map((item) => {
          const meta = getPostFileTypeMeta(item);
          const resolved = resolvePostAttachmentUrls(item);
          const isPreviewing = previewId === item.id;
          const sizeLabel = formatPostFileSize(item.sizeBytes);

          return (
            <div
              key={item.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                padding: '0.55rem 0.7rem',
                borderRadius: '10px',
                background: 'var(--main-bg)',
                border: '1px solid var(--border-color)',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: meta.bg,
                    color: meta.color,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <AppIcon name={getKindIconName(item.kind)} size={16} />
                </div>

                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '0.86rem',
                      color: 'var(--text-primary)',
                      wordBreak: 'break-word',
                    }}
                  >
                    {item.name}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: '0.35rem',
                      marginTop: '0.15rem',
                      fontSize: '0.72rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <span
                      style={{
                        padding: '0.04rem 0.36rem',
                        borderRadius: '4px',
                        background: meta.bg,
                        color: meta.color,
                        fontWeight: 800,
                        fontSize: '0.65rem',
                      }}
                    >
                      {meta.badge}
                    </span>
                    {sizeLabel && <span>{sizeLabel}</span>}
                    {item.note && <span>· {item.note}</span>}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {resolved.canInlinePreview && resolved.previewUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewId((cur) => (cur === item.id ? null : item.id))}
                      style={{
                        padding: '0.32rem 0.62rem',
                        borderRadius: '7px',
                        border: 'none',
                        background: isPreviewing ? '#0d9488' : 'rgba(13, 148, 136, 0.12)',
                        color: isPreviewing ? '#ffffff' : '#0f766e',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <AppIcon name="eye" size={13} />
                      <span>{isPreviewing ? 'បិទ' : 'មើល'}</span>
                    </button>
                  )}

                  <a
                    href={resolved.openUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      padding: '0.32rem 0.62rem',
                      borderRadius: '7px',
                      background: 'rgba(79, 70, 229, 0.12)',
                      color: '#4338ca',
                      border: '1px solid rgba(79, 70, 229, 0.28)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                    }}
                  >
                    <AppIcon name="external-link" size={13} />
                    <span>បើក</span>
                  </a>

                  <a
                    href={resolved.downloadUrl}
                    download={item.name}
                    style={{
                      padding: '0.32rem 0.62rem',
                      borderRadius: '7px',
                      background: '#0d9488',
                      color: '#ffffff',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                    }}
                  >
                    <AppIcon name="download" size={13} />
                    <span>ទាញយក</span>
                  </a>
                </div>
              </div>

              {isPreviewing && resolved.previewUrl && (
                <div
                  style={{
                    marginTop: '0.2rem',
                    padding: '0.45rem',
                    borderRadius: '8px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  {item.kind === 'image' && !item.driveFileId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolved.previewUrl}
                      alt={item.name}
                      style={{
                        maxWidth: '100%',
                        maxHeight: '520px',
                        display: 'block',
                        margin: '0 auto',
                        borderRadius: '6px',
                        objectFit: 'contain',
                      }}
                    />
                  ) : item.kind === 'audio' && !item.driveFileId ? (
                    <audio controls src={resolved.previewUrl} style={{ width: '100%' }} />
                  ) : item.kind === 'video' && !item.driveFileId ? (
                    <video
                      controls
                      src={resolved.previewUrl}
                      style={{ width: '100%', maxHeight: '520px', borderRadius: '6px' }}
                    />
                  ) : (
                    <iframe
                      src={resolved.previewUrl}
                      title={item.name}
                      style={{
                        width: '100%',
                        height: '560px',
                        border: 'none',
                        borderRadius: '6px',
                        background: '#ffffff',
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
