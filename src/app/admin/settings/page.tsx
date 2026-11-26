'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { Loader2, Power, Settings2 } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { useFieldErrors, serverErrorField, isBlank, type FieldErrors } from '@/lib/formErrors';
import { invalidateSiteConfig } from '@/lib/siteConfig';
import { formatSettingValue, type PlatformSettingDto, type SettingGroup } from '@/lib/settings';
import {
  Badge, Button, Card, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, FieldError, FormAlert, Input, Label,
} from '@/app/components/ui';
import { cn } from '@/lib/cn';
import { useAdminAccess } from '../AdminAccessContext';
import ReadOnlyNotice from '../ReadOnlyNotice';

const GROUPS: SettingGroup[] = ['PRICING', 'RULES', 'FEATURES', 'CONTACT'];
type Field = 'value' | 'reason';
const FIELDS = ['value', 'reason'] as const;

/**
 * Réglages de la plateforme (façon WordPress, mais avec séparation des tâches) : chaque changement
 * est une demande approuvée par une autre personne au rôle Réglages ; couper une fonctionnalité est
 * immédiat (urgence), la rallumer passe par la double validation.
 */
export default function AdminSettingsPage() {
  const t = useTranslations('admin.settings');
  const tf = useTranslations('forms.errors');
  const tToast = useTranslations('toast.errors');
  const { can, reload } = useAdminAccess();
  const canManage = can('SETTINGS_MANAGE');

  const [settings, setSettings] = useState<PlatformSettingDto[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<PlatformSettingDto | null>(null);
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [isSending, setIsSending] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<Field>();

  const labels = { on: t('on'), off: t('off'), notSet: t('notSet') };

  const load = useCallback(async () => {
    try {
      setSettings(await apiClient.get('/api/admin/settings'));
      setLoadError(null);
    } catch (error) {
      setLoadError(apiErrorText(error, tToast, t('loadError')));
    }
  }, [t, tToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial des réglages
    load();
  }, [load]);

  const open = (setting: PlatformSettingDto) => {
    setEditing(setting);
    // Interrupteur : la nouvelle valeur est l'inverse de l'actuelle.
    setValue(setting.type === 'BOOLEAN' ? String(setting.value !== 'true') : setting.value);
    setReason('');
    resetErrors();
  };

  const turningOff = editing?.type === 'BOOLEAN' && value === 'false';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    resetErrors();
    const found: FieldErrors<Field> = {};
    if (editing.type !== 'BOOLEAN' && editing.type !== 'PHONE' && editing.type !== 'EMAIL' && isBlank(value)) found.value = tf('required');
    if (reason.trim().length < 5) found.reason = isBlank(reason) ? tf('required') : tf('minLength', { min: 5 });
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setIsSending(true);
    try {
      const result = await apiClient.post('/api/admin/settings/requests', { key: editing.key, value, reason: reason.trim() });
      toast.success(result.status === 'APPLIED' ? t('applied') : t('sent'));
      setEditing(null);
      invalidateSiteConfig();
      await load();
      reload();
    } catch (error) {
      const field = serverErrorField(error, FIELDS, { SETTING_INVALID_VALUE: 'value', STAFF_NO_CHANGE: 'value', STAFF_REASON_REQUIRED: 'reason' });
      const message = apiErrorText(error, tToast, t('loadError'));
      if (field) showErrors({ [field]: message });
      else showFormError(message);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6 md:p-8">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground sm:text-3xl">
          <Settings2 className="h-7 w-7 text-primary" aria-hidden="true" /> {t('title')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>
      <ReadOnlyNotice permissions={['SETTINGS_MANAGE']} />
      {loadError && <FormAlert message={loadError} />}
      {!settings && !loadError && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />}

      {settings && GROUPS.map((group) => (
        <section key={group} className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{t(`groups.${group}`)}</h2>
            <p className="text-xs text-muted-foreground">{t(`groupNotes.${group}`)}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {settings.filter((s) => s.group === group).map((setting) => (
              <Card key={setting.key} className="flex flex-col gap-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{t(`labels.${setting.key}`)}</p>
                    <p className="text-xs text-muted-foreground">{t(`hints.${setting.key}`)}</p>
                  </div>
                  {setting.type === 'BOOLEAN' ? (
                    <Badge variant={setting.value === 'true' ? 'success' : 'destructive'}>{formatSettingValue('BOOLEAN', setting.value, labels)}</Badge>
                  ) : (
                    <span className="break-all text-sm font-semibold text-foreground">{formatSettingValue(setting.type, setting.value, labels)}</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {setting.changed && (
                    <span className="text-xs text-muted-foreground">
                      {t('defaultIs', { value: formatSettingValue(setting.type, setting.defaultValue, labels) })}
                    </span>
                  )}
                  {setting.pendingRequestId && <Badge variant="warning">{t('pending')}</Badge>}
                </div>
                {canManage && !setting.pendingRequestId && (
                  <div>
                    <Button size="sm" variant={setting.type === 'BOOLEAN' && setting.value === 'true' ? 'outline' : 'primary'} onClick={() => open(setting)}>
                      {setting.type === 'BOOLEAN' && <Power className="h-4 w-4" />}
                      {setting.type === 'BOOLEAN' ? (setting.value === 'true' ? t('turnOff') : t('turnOn')) : t('edit')}
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </section>
      ))}

      <Dialog open={editing !== null} onClose={() => !isSending && setEditing(null)} size="md">
        <DialogHeader onClose={() => !isSending && setEditing(null)}>
          <DialogTitle>{editing ? t('dialogTitle', { label: t(`labels.${editing.key}`) }) : ''}</DialogTitle>
        </DialogHeader>
        <form ref={formRef} onSubmit={submit} noValidate>
          <DialogBody className="space-y-4">
            {editing && (
              <p className="text-sm text-muted-foreground">
                {t('currentValue')} <strong className="text-foreground">{formatSettingValue(editing.type, editing.value, labels)}</strong>
              </p>
            )}
            {editing && editing.type !== 'BOOLEAN' && (
              <div>
                <Label htmlFor="setting-value">{t('newValue')}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="setting-value"
                    inputMode={editing.type === 'PHONE' ? 'tel' : editing.type === 'EMAIL' ? 'email' : 'decimal'}
                    value={value}
                    onChange={(e) => { setValue(e.target.value); clearError('value'); }}
                    invalid={!!errors.value}
                    {...fieldProps('value', 'setting-value')}
                  />
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {editing.type === 'PERCENT' ? '%' : editing.type === 'AMOUNT' ? 'FBu' : editing.type === 'HOURS' ? 'h' : ''}
                  </span>
                </div>
                {(editing.type === 'PHONE' || editing.type === 'EMAIL') && <p className="mt-1 text-xs text-muted-foreground">{t('emptyHides')}</p>}
                <FieldError fieldId="setting-value" message={errors.value} />
              </div>
            )}
            {editing?.type === 'BOOLEAN' && (
              <p className={cn('rounded-md px-3 py-2 text-sm', turningOff ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground')}>
                {turningOff ? t('offWarning') : t('onWarning')}
              </p>
            )}
            {editing && (editing.group === 'PRICING' || editing.group === 'RULES') && (
              <p className="text-xs text-muted-foreground">{t(`groupNotes.${editing.group}`)}</p>
            )}
            <div>
              <Label htmlFor="setting-reason">{t('reason')}</Label>
              <textarea
                id="setting-reason"
                rows={3}
                maxLength={1000}
                value={reason}
                onChange={(e) => { setReason(e.target.value); clearError('reason'); }}
                placeholder={t('reasonPlaceholder')}
                {...fieldProps('reason', 'setting-reason')}
                className={cn('w-full rounded-md border border-border bg-background px-3 py-2 text-sm', errors.reason && 'border-destructive')}
              />
              <FieldError fieldId="setting-reason" message={errors.reason} />
            </div>
            <FormAlert message={formError} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={isSending}>{t('cancel')}</Button>
            <Button type="submit" variant={turningOff ? 'destructive' : 'primary'} disabled={isSending}>
              {isSending && <Loader2 className="h-4 w-4 animate-spin" />} {turningOff ? t('submitOff') : t('submit')}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
