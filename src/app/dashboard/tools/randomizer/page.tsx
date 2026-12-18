"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function RandomizerMovedRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard/classes');
  }, [router]);

  return (
    <div
      className="page-container animate-fade-in"
      style={{
        minHeight: '60vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: '1rem',
        padding: '2rem',
      }}
    >
      <h1 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-primary)' }}>
        ហៅឈ្មោះសិស្ស និងចែកក្រុម ត្រូវបានផ្លាស់ទីទៅទំព័រថ្នាក់រៀន
      </h1>
      <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: '460px' }}>
        សូមចូលទៅកាន់ទំព័រថ្នាក់រៀន ដើម្បីប្រើប្រាស់កង់រង្វិល ក្រឡុកឈ្មោះ ប្រណាំង និងចែកក្រុមតាមថ្នាក់នីមួយៗ។
      </p>
      <Link
        href="/dashboard/classes"
        className="btn btn-primary"
        style={{ padding: '0.75rem 1.5rem', borderRadius: '12px', textDecoration: 'none', fontWeight: 700 }}
      >
        ទៅកាន់ទំព័រថ្នាក់រៀន
      </Link>
    </div>
  );
}
