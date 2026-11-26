'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { Badge, Button, Card, FormAlert } from '@/app/components/ui';
import { cn } from '@/lib/cn';
import type { AuditEntry, AuditPage } from '@/lib/staff';

type Filter = 'ALL' | 'DONE' | 'DENIED';
const PAGE_SIZE = 50;

/** Détails enregistrés avec l'action (JSON) en paires « clé : valeur » lisibles. */
function detailPairs(details: string | null): [string, string][] {
  if (!details) return [];
  try {
    const parsed = JSON.parse(details) as Record<string, unknown>;
    return Object.entries(parsed).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]);
  } catch {
    return [['', details]];
  }
}

/** Journal des actions de l'administration (réservé à la gestion des accès). Lecture seule. */
export default function AdminAuditPage() {
  const t = useTranslations('admin.staff.audit');
  const tToast = useTranslations('toast.errors');
  const locale = useLocale();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<AuditPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const outcome = filter === 'ALL' ? '' : `&outcome=${filter}`;
      setData(await apiClient.get(`/api/admin/audit-log?page=${page}&size=${PAGE_SIZE}${outcome}`));
      setError(null);
    } catch (err) {
      setError(apiErrorText(err, tToast, t('loadError')));
    } finally {
      setIsLoading(false);
    }
  }, [filter, page, t, tToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement du journal (filtre, page)
    load();
  }, [load]);

  const actionLabel = (entry: AuditEntry) => (t.has(`actions.${entry.action}`) ? t(`actions.${entry.action}`) : entry.action);
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6 md:p-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="flex flex-wrap gap-2" role="group">
        {(['ALL', 'DONE', 'DENIED'] as Filter[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => { setFilter(value); setPage(0); }}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
              filter === value ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:bg-muted/70',
            )}
          >
            {value === 'ALL' ? t('filterAll') : value === 'DONE' ? t('filterDone') : t('filterDenied')}
          </button>
        ))}
      </div>

      {error && <FormAlert message={error} />}
      {isLoading && !data && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />}
      {data && data.items.length === 0 && <Card className="p-4 text-sm text-muted-foreground">{t('empty')}</Card>}

      <ol className="space-y-2">
        {data?.items.map((entry) => (
          <li key={entry.id}>
            <Card className="p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{actionLabel(entry)}</p>
                  <p className="break-all text-xs text-muted-foreground">
                    {new Date(entry.occurredAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'medium' })}
                    {' · '}
                    {entry.actorEmail ?? t('system')}
                    {entry.targetType && ` · ${entry.targetType}${entry.targetId ? ` #${entry.targetId}` : ''}`}
                  </p>
                </div>
                <Badge variant={entry.outcome === 'DONE' ? 'success' : 'destructive'}>{t(`outcome.${entry.outcome}`)}</Badge>
              </div>
              {detailPairs(entry.details).length > 0 && (
                <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-0.5 text-xs sm:grid-cols-[auto_1fr]">
                  {detailPairs(entry.details).map(([key, value], index) => (
                    <div key={`${key}-${index}`} className="contents">
                      {key && <dt className="font-medium text-muted-foreground">{key}</dt>}
                      <dd className="break-words text-foreground">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Card>
          </li>
        ))}
      </ol>

      {data && data.total > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" size="sm" disabled={page === 0 || isLoading} onClick={() => setPage((p) => p - 1)}>
            {t('previous')}
          </Button>
          <span className="text-sm text-muted-foreground">{t('page', { page: page + 1, pages })}</span>
          <Button variant="outline" size="sm" disabled={page + 1 >= pages || isLoading} onClick={() => setPage((p) => p + 1)}>
            {t('next')}
          </Button>
        </div>
      )}
    </div>
  );
}
