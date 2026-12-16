'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { ArrowRight, Check, Loader2, X } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { Badge, Button, Card, FormAlert, Label, type BadgeVariant } from '@/app/components/ui';
import { useAdminAccess } from '../AdminAccessContext';
import { sortRoles, type ChangeRequest, type ChangeRequestStatus, type StaffRole } from '@/lib/staff';
import { SETTING_TYPES, formatSettingValue } from '@/lib/settings';
import { invalidateSiteConfig } from '@/lib/siteConfig';

const STATUS_BADGE: Record<ChangeRequestStatus, BadgeVariant> = {
  PENDING: 'warning',
  APPLIED: 'success',
  REJECTED: 'destructive',
  CANCELLED: 'neutral',
};

/**
 * Demandes de changement de rôles à approuver (double validation). La personne qui a fait une
 * demande ne peut pas l'approuver, sauf si elle est seule à gérer les accès, et après un délai.
 */
export default function AdminApprovalsPage() {
  const t = useTranslations('admin.staff.approvals');
  const tRoles = useTranslations('admin.staff.roles');
  const tSet = useTranslations('admin.settings');
  const settingLabels = { on: tSet('on'), off: tSet('off'), notSet: tSet('notSet') };
  const tToast = useTranslations('toast.errors');
  const locale = useLocale();
  const { reload } = useAdminAccess();
  const [pending, setPending] = useState<ChangeRequest[] | null>(null);
  const [history, setHistory] = useState<ChangeRequest[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const formatDate = (value: string | null) =>
    value ? new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : '';

  const load = useCallback(async () => {
    try {
      const [open, done] = await Promise.all([
        apiClient.get('/api/admin/change-requests?pending=true') as Promise<ChangeRequest[]>,
        apiClient.get('/api/admin/change-requests?pending=false') as Promise<ChangeRequest[]>,
      ]);
      setPending(open);
      setHistory(done);
      setLoadError(null);
    } catch (error) {
      setLoadError(apiErrorText(error, tToast, t('loadError')));
    }
  }, [t, tToast]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (request: ChangeRequest, decision: 'approve' | 'reject' | 'cancel') => {
    setBusy(request.id);
    setErrors((current) => ({ ...current, [request.id]: '' }));
    try {
      const note = notes[request.id]?.trim();
      await apiClient.post(`/api/admin/change-requests/${request.id}/${decision}`, decision === 'cancel' ? {} : { note: note || null });
      toast.success(decision === 'approve' ? t('approved') : decision === 'reject' ? t('rejected') : t('cancelled'));
      if (request.type === 'SETTING') invalidateSiteConfig();
      await load();
      reload();
    } catch (error) {
      setErrors((current) => ({ ...current, [request.id]: apiErrorText(error, tToast, t('loadError')) }));
    } finally {
      setBusy(null);
    }
  };

  const settingValue = (request: ChangeRequest, value: string | null) =>
    formatSettingValue(SETTING_TYPES[request.settingKey ?? ''], value, settingLabels);

  /** Ce que vise la demande : une personne (rôles) ou un réglage. */
  const subject = (request: ChangeRequest) =>
    request.type === 'SETTING' ? (
      <>
        <p className="truncate font-semibold text-foreground">{tSet(`labels.${request.settingKey}`)}</p>
        <p className="truncate text-sm text-muted-foreground">{tSet('requestKind')}</p>
      </>
    ) : (
      <>
        <p className="truncate font-semibold text-foreground">{request.target?.name}</p>
        <p className="truncate text-sm text-muted-foreground">{request.target?.email}</p>
        {request.invitation && <Badge variant="warning" className="mt-1">{t('invitation')}</Badge>}
      </>
    );

  const change = (request: ChangeRequest, withLabels: boolean) => (
    <div className="flex flex-wrap items-center gap-2">
      {withLabels && <span className="text-xs font-medium uppercase text-muted-foreground">{t('before')}</span>}
      {request.type === 'SETTING'
        ? <span className="text-sm text-foreground">{settingValue(request, request.previousValue)}</span>
        : roleList(request.previousRoles)}
      <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      {withLabels && <span className="text-xs font-medium uppercase text-muted-foreground">{t('after')}</span>}
      {request.type === 'SETTING'
        ? <span className="text-sm font-semibold text-foreground">{settingValue(request, request.requestedValue)}</span>
        : roleList(request.requestedRoles)}
    </div>
  );

  const roleList = (roles: StaffRole[]) =>
    roles.length === 0
      ? <span className="text-sm text-muted-foreground">{t('none')}</span>
      : sortRoles(roles).map((role) => <Badge key={role} variant="primary">{tRoles(role)}</Badge>);

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6 md:p-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      {loadError && <FormAlert message={loadError} />}
      {!pending && !loadError && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />}
      {pending && pending.length === 0 && <Card className="p-4 text-sm text-muted-foreground">{t('empty')}</Card>}

      <div className="space-y-4">
        {pending?.map((request) => (
          <Card key={request.id} className="space-y-4 p-4 sm:p-5">
            <div className="min-w-0">{subject(request)}</div>
            {change(request, true)}
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">{t('reason')}</p>
              <p className="whitespace-pre-wrap break-words text-sm text-foreground">{request.reason}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('requestedBy', { name: request.requestedBy?.name ?? '—', date: formatDate(request.requestedAt) })}
            </p>

            {request.canApprove && (
              <div className="space-y-3">
                <div>
                  <Label htmlFor={`note-${request.id}`}>{t('note')}</Label>
                  <input
                    id={`note-${request.id}`}
                    value={notes[request.id] ?? ''}
                    onChange={(e) => setNotes((current) => ({ ...current, [request.id]: e.target.value }))}
                    maxLength={1000}
                    className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => decide(request, 'approve')} disabled={busy === request.id}>
                    {busy === request.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {t('approve')}
                  </Button>
                  <Button variant="outline" onClick={() => decide(request, 'reject')} disabled={busy === request.id}>
                    <X className="h-4 w-4" /> {t('reject')}
                  </Button>
                </div>
              </div>
            )}
            {!request.canApprove && (
              <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                {request.soloApprovalAvailableAt
                  ? t('soloAt', { date: formatDate(request.soloApprovalAvailableAt) })
                  : t('waitingOther')}
              </p>
            )}
            {request.canCancel && (
              <Button variant="ghost" size="sm" onClick={() => decide(request, 'cancel')} disabled={busy === request.id}>
                {t('cancelRequest')}
              </Button>
            )}
            <FormAlert message={errors[request.id] || null} />
          </Card>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">{t('history')}</h2>
        {history.length === 0 && <p className="text-sm text-muted-foreground">{t('historyEmpty')}</p>}
        {history.map((request) => (
          <Card key={request.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 truncate font-medium text-foreground">
                {request.type === 'SETTING' ? tSet(`labels.${request.settingKey}`) : request.target?.name ?? request.target?.email}
              </p>
              <Badge variant={STATUS_BADGE[request.status]}>{t(`status.${request.status}`)}</Badge>
            </div>
            {change(request, false)}
            <p className="text-xs text-muted-foreground">
              {t('decidedBy', {
                status: t(`status.${request.status}`),
                name: request.decidedBy?.name ?? '—',
                date: formatDate(request.decidedAt),
              })}
              {request.approvedAlone && ` · ${t('alone')}`}
              {request.type === 'SETTING' && request.settingKey?.startsWith('FEATURE_') && request.requestedValue === 'false'
                && request.status === 'APPLIED' && ` · ${tSet('emergencyCutoff')}`}
            </p>
            {request.decisionNote && <p className="text-sm text-foreground">{request.decisionNote}</p>}
          </Card>
        ))}
      </section>
    </div>
  );
}
