'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { Badge, Button } from '@/app/components/ui';
import ReadOnlyNotice from '../ReadOnlyNotice';
import { useAdminAccess } from '../AdminAccessContext';

interface AdminReport {
  id: number;
  targetType: 'VEHICLE' | 'USER' | 'CONVERSATION';
  targetId: number;
  targetLabel: string;
  reason: string;
  details: string | null;
  status: 'OPEN' | 'ACTION_TAKEN' | 'DISMISSED';
  createdAt: string;
  reporterName: string;
  handledAt: string | null;
  resolutionNote: string | null;
  openReportsOnTarget: number;
}

const FILTERS = ['OPEN', 'ACTION_TAKEN', 'DISMISSED'] as const;

/** Signalements des utilisateurs, traités par la modération (décision inscrite au journal). */
export default function AdminReportsPage() {
  const t = useTranslations('admin.reports');
  const tReport = useTranslations('report');
  const tToast = useTranslations('toast.errors');
  const locale = useLocale();
  const { can } = useAdminAccess();
  const canHandle = can('USERS_SUSPEND');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('OPEN');
  const [items, setItems] = useState<AdminReport[] | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await apiClient.get(`/api/admin/reports?status=${filter}`)) as AdminReport[]);
    } catch (error) {
      setItems([]);
      toast.error(apiErrorText(error, tToast, t('loadError')));
    }
  }, [filter, t, tToast]);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  const decide = async (id: number, status: 'ACTION_TAKEN' | 'DISMISSED') => {
    setBusy(id);
    try {
      await apiClient.put(`/api/admin/reports/${id}`, { status, note: notes[id]?.trim() || undefined });
      toast.success(t('saved'));
      await load();
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('error')));
    } finally {
      setBusy(null);
    }
  };

  const date = new Intl.DateTimeFormat(locale === 'rn' ? 'fr' : locale, { dateStyle: 'medium', timeStyle: 'short' });
  const targetHref = (r: AdminReport) =>
    r.targetType === 'VEHICLE' ? `/vehicles/${r.targetId}` : r.targetType === 'USER' ? `/admin/users?highlight=${r.targetId}` : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t('title')}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t('description')}</p>
      </div>
      <ReadOnlyNotice permissions={['USERS_SUSPEND']} />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('title')}>
        {FILTERS.map((f) => (
          <Button key={f} size="sm" variant={filter === f ? 'primary' : 'outline'} role="tab" aria-selected={filter === f}
            onClick={() => { setItems(null); setFilter(f); }}>
            {t(`status.${f}`)}
          </Button>
        ))}
      </div>

      {items === null ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.id} className="bg-card border border-border rounded-xl p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="warning">{tReport(`reasons.${r.reason}`)}</Badge>
                <span className="text-xs text-muted-foreground">{t(`target.${r.targetType}`)}</span>
                {targetHref(r) ? (
                  <a href={targetHref(r)!} className="text-sm font-semibold text-primary hover:underline">{r.targetLabel}</a>
                ) : (
                  <span className="text-sm font-semibold text-foreground">{r.targetLabel}</span>
                )}
                {r.openReportsOnTarget > 1 && <Badge variant="destructive">{t('openOnTarget', { count: r.openReportsOnTarget })}</Badge>}
              </div>
              {r.details && <p className="mt-2 text-sm text-foreground whitespace-pre-wrap">{r.details}</p>}
              <p className="mt-2 text-xs text-muted-foreground">{t('by', { name: r.reporterName, date: date.format(new Date(r.createdAt)) })}</p>
              {r.status === 'OPEN' && canHandle && (
                <div className="mt-3 flex flex-col sm:flex-row gap-2">
                  <input value={notes[r.id] ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                    placeholder={t('notePlaceholder')} aria-label={t('notePlaceholder')}
                    className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm" />
                  <Button size="sm" variant="destructive" disabled={busy === r.id} onClick={() => decide(r.id, 'ACTION_TAKEN')}>{t('actionTaken')}</Button>
                  <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => decide(r.id, 'DISMISSED')}>{t('dismiss')}</Button>
                </div>
              )}
              {r.status !== 'OPEN' && r.resolutionNote && <p className="mt-2 text-sm text-muted-foreground">{r.resolutionNote}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
