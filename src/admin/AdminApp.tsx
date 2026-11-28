import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import type { AdminUser } from '../lib/types';
import { AdminShell } from './AdminShell';
import { LoginScreen } from './LoginScreen';
import { DashboardPage } from './DashboardPage';
import { ResourcePage } from './ResourcePage';
import { resourceConfigs } from './resourceConfigs';
import { UploadsPage } from './UploadsPage';
import { ImportReviewPage } from './ImportReviewPage';
import { PublicationPage } from './PublicationPage';
import { AuditPage } from './AuditPage';
import { SecurityPage } from './SecurityPage';
import { Notice } from '../components/Notice';

export function AdminApp() {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [path, setPath] = useState(window.location.pathname);
  const [reviewUploadId, setReviewUploadId] = useState<number | null>(null);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    apiFetch<{ admin: AdminUser }>('/api/admin/auth/me')
      .then((result) => setAdmin(result.admin))
      .catch(() => setAdmin(null))
      .finally(() => setChecking(false));
  }, []);

  const navigate = (page: string) => {
    window.history.pushState({}, '', `/admin/${page}`);
    setPath(`/admin/${page}`);
    setReviewUploadId(null);
  };

  const logout = async () => {
    await apiFetch('/api/admin/auth/logout', { method: 'POST' });
    window.history.replaceState({}, '', '/admin');
    setPath('/admin');
    setAdmin(null);
  };

  const openReview = useCallback((id: number) => setReviewUploadId(id), []);

  if (checking) {
    return <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-muted">Checking your session…</div>;
  }

  if (!admin) return <LoginScreen onLogin={setAdmin} />;

  const segment = reviewUploadId !== null ? 'review' : path.split('/').filter(Boolean)[1] || 'dashboard';
  const canManage = admin.role !== 'VIEWER';

  let page;
  if (reviewUploadId !== null) {
    page = <ImportReviewPage uploadId={reviewUploadId} onBack={() => setReviewUploadId(null)} />;
  } else if (segment === 'dashboard') {
    page = <DashboardPage onNavigate={navigate} />;
  } else if (resourceConfigs[segment]) {
    page = <ResourcePage config={resourceConfigs[segment]} canManage={canManage} />;
  } else if (segment === 'uploads' && canManage) {
    page = <UploadsPage onOpenReview={openReview} />;
  } else if (segment === 'publication') {
    page = <PublicationPage canManage={canManage} />;
  } else if (segment === 'audit' && canManage) {
    page = <AuditPage />;
  } else if (segment === 'security') {
    page = <SecurityPage />;
  } else {
    page = <Notice tone="error">This page is not available for your role.</Notice>;
  }

  return (
    <AdminShell admin={admin} current={segment} onNavigate={navigate} onLogout={() => void logout()}>
      {page}
    </AdminShell>
  );
}
