'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { Loader2, Mail, ShieldAlert, ShieldCheck, UserPlus } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { useFieldErrors, serverErrorField, isBlank, isEmail, type FieldErrors } from '@/lib/formErrors';
import {
  Badge, Button, Card, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, FieldError, FormAlert, Input, Label,
} from '@/app/components/ui';
import { cn } from '@/lib/cn';
import { useAdminAccess } from '../AdminAccessContext';
import { STAFF_ROLES, incompatiblePair, sortRoles, type StaffMember, type StaffRole } from '@/lib/staff';

type Field = 'firstName' | 'lastName' | 'email' | 'roles' | 'reason';
const FIELDS = ['firstName', 'lastName', 'email', 'roles', 'reason'] as const;
const EMAIL_LOCALES = ['fr', 'en', 'sw', 'rn'] as const;

interface FormState {
  mode: 'add' | 'edit';
  member: StaffMember | null;
}

/**
 * Équipe et accès : qui a quels rôles. Un changement de rôles est une demande, appliquée seulement
 * quand une autre personne qui gère les accès l'approuve (page « À approuver »).
 * Ajouter une personne = l'inviter : un compte dédié est préparé, et après l'approbation elle reçoit
 * un lien pour choisir elle-même son mot de passe (personne d'autre ne le connaît).
 */
export default function AdminTeamPage() {
  const t = useTranslations('admin.staff.team');
  const tRoles = useTranslations('admin.staff.roles');
  const tHints = useTranslations('admin.staff.roleHints');
  const tf = useTranslations('forms.errors');
  const tToast = useTranslations('toast.errors');
  const { access, can, reload } = useAdminAccess();
  const uiLocale = useLocale();
  const canManage = can('STAFF_MANAGE');

  const [members, setMembers] = useState<StaffMember[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [emailLocale, setEmailLocale] = useState<string>('fr');
  const [resending, setResending] = useState<number | null>(null);
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [reason, setReason] = useState('');
  const [isSending, setIsSending] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<Field>();

  const load = useCallback(async () => {
    try {
      setMembers(await apiClient.get('/api/admin/staff'));
      setLoadError(null);
    } catch (error) {
      setLoadError(apiErrorText(error, tToast, t('loadError')));
    }
  }, [t, tToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial de l'équipe
    load();
  }, [load]);

  const open = (mode: 'add' | 'edit', member: StaffMember | null) => {
    setForm({ mode, member });
    setEmail(member?.person.email ?? '');
    setFirstName('');
    setLastName('');
    setEmailLocale((EMAIL_LOCALES as readonly string[]).includes(uiLocale) ? uiLocale : 'fr');
    setRoles(member ? sortRoles(member.roles) : []);
    setReason('');
    resetErrors();
  };

  // Téléphone perdu : la personne devra réactiver la double authentification (jamais pour soi-même).
  const resetMfa = async (member: StaffMember) => {
    if (!window.confirm(t('resetMfaConfirm', { name: member.person.name }))) return;
    try {
      await apiClient.post(`/api/admin/staff/${member.person.id}/mfa/reset`, {});
      toast.success(t('resetMfaDone'));
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('loadError')));
    }
  };

  // Lien perdu, expiré ou e-mail en panne : un nouveau lien remplace l'ancien.
  const resendInvitation = async (member: StaffMember) => {
    setResending(member.person.id);
    try {
      await apiClient.post(`/api/admin/staff/${member.person.id}/invitation/resend`, {});
      toast.success(t('invitationResent'));
      await load();
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('loadError')));
    } finally {
      setResending(null);
    }
  };

  const formatDate = (value: string) =>
    new Date(value).toLocaleString(uiLocale, { dateStyle: 'medium', timeStyle: 'short' });

  const invitationBadge = (member: StaffMember) => {
    if (!member.invitationPending) return null;
    if (!member.invitationSentAt) return <Badge variant="destructive">{t('invitationNotSent')}</Badge>;
    if (member.invitationExpiresAt && new Date(member.invitationExpiresAt) < new Date()) {
      return <Badge variant="warning">{t('invitationExpired')}</Badge>;
    }
    return <Badge variant="neutral"><Mail className="h-3 w-3" aria-hidden="true" /> {t('invitationSent')}</Badge>;
  };

  const toggleRole = (role: StaffRole) => {
    setRoles((current) => (current.includes(role) ? current.filter((r) => r !== role) : sortRoles([...current, role])));
    clearError('roles');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    resetErrors();
    const found: FieldErrors<Field> = {};
    const adding = form?.mode === 'add';
    if (adding && isBlank(firstName)) found.firstName = tf('required');
    if (adding && isBlank(lastName)) found.lastName = tf('required');
    if (isBlank(email)) found.email = tf('required');
    else if (!isEmail(email)) found.email = tf('email');
    if (adding && roles.length === 0) found.roles = t('rolesRequired');
    else if (incompatiblePair(roles)) found.roles = t('incompatible');
    if (reason.trim().length < 5) found.reason = isBlank(reason) ? tf('required') : tf('minLength', { min: 5 });
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setIsSending(true);
    try {
      if (adding) {
        await apiClient.post('/api/admin/staff/invitations', {
          email: email.trim(), firstName: firstName.trim(), lastName: lastName.trim(), locale: emailLocale,
          roles, reason: reason.trim(),
        });
        toast.success(t('invitationRequested'));
      } else {
        await apiClient.post('/api/admin/staff/requests', { email: email.trim(), roles, reason: reason.trim() });
        toast.success(t('sent'));
      }
      setForm(null);
      await load();
      reload();
    } catch (error) {
      const field = serverErrorField(error, FIELDS, {
        STAFF_USER_NOT_FOUND: 'email', STAFF_ACCOUNT_MUST_BE_DEDICATED: 'email', INCOMPATIBLE_ROLES: 'roles',
        STAFF_NO_CHANGE: 'roles', LAST_ACCESS_MANAGER: 'roles', STAFF_REASON_REQUIRED: 'reason',
        STAFF_EMAIL_INVALID: 'email', STAFF_INVITATION_ALREADY_SENT: 'email', STAFF_REQUEST_ALREADY_PENDING: 'email',
        STAFF_ROLES_REQUIRED: 'roles', FIRST_NAME_REQUIRED: 'firstName', LAST_NAME_REQUIRED: 'lastName',
      });
      const message = apiErrorText(error, tToast, t('loadError'));
      if (field) showErrors({ [field]: message });
      else showFormError(message);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        {canManage && (
          <Button onClick={() => open('add', null)}>
            <UserPlus className="h-4 w-4" /> {t('addMember')}
          </Button>
        )}
      </div>

      <Card className="p-4 sm:p-5">
        <h2 className="mb-2 flex items-center gap-2 font-semibold text-foreground">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" /> {t('rulesTitle')}
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>{t('rule1')}</li>
          <li>{t('rule2')}</li>
          <li>{t('rule3')}</li>
          <li>{t('rule4')}</li>
        </ul>
        {!canManage && <p className="mt-3 text-sm text-muted-foreground">{t('readOnly')}</p>}
      </Card>

      {loadError && <FormAlert message={loadError} />}
      {!members && !loadError && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {members?.map((member) => {
          const isMe = member.person.id === access?.person.id;
          return (
            <Card key={member.person.id} className="flex flex-col gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">
                  {member.person.name}
                  {isMe && <span className="font-normal text-muted-foreground"> ({t('you')})</span>}
                </p>
                <p className="truncate text-sm text-muted-foreground">{member.person.email}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {member.roles.length === 0 && <Badge variant="neutral">{t('noRoles')}</Badge>}
                {sortRoles(member.roles).map((role) => (
                  <Badge key={role} variant="primary">{tRoles(role)}</Badge>
                ))}
                {member.conflicts.length > 0 && (
                  <Badge variant="destructive"><ShieldAlert className="h-3 w-3" aria-hidden="true" /> {t('conflict')}</Badge>
                )}
                {member.pendingRequest && <Badge variant="warning">{t('pending')}</Badge>}
                {invitationBadge(member)}
              </div>
              {member.invitationPending && (
                <p className="text-xs text-muted-foreground">
                  {member.invitationSentAt && member.invitationExpiresAt && new Date(member.invitationExpiresAt) >= new Date()
                    ? t('invitationValidUntil', { date: formatDate(member.invitationExpiresAt) })
                    : t('invitationResendHint')}
                </p>
              )}
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  {!member.pendingRequest && (
                    <Button size="sm" variant="outline" onClick={() => open('edit', member)}>{t('editRoles')}</Button>
                  )}
                  {member.invitationPending && (
                    <Button size="sm" variant="outline" onClick={() => resendInvitation(member)} disabled={resending === member.person.id}>
                      {resending === member.person.id && <Loader2 className="h-4 w-4 animate-spin" />} {t('resendInvitation')}
                    </Button>
                  )}
                  {!isMe && !member.invitationPending && (
                    <Button size="sm" variant="ghost" onClick={() => resetMfa(member)}>{t('resetMfa')}</Button>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Dialog open={form !== null} onClose={() => !isSending && setForm(null)} size="md">
        <DialogHeader onClose={() => !isSending && setForm(null)}>
          <DialogTitle>
            {form?.mode === 'edit' && form.member ? t('formTitleEdit', { name: form.member.person.name }) : t('formTitleAdd')}
          </DialogTitle>
        </DialogHeader>
        <form ref={formRef} onSubmit={submit} noValidate>
          <DialogBody className="space-y-5">
            {form?.mode === 'add' && (
              <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">{t('inviteIntro')}</p>
            )}
            {form?.mode === 'add' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="staff-first-name">{t('firstName')}</Label>
                  <Input
                    id="staff-first-name"
                    value={firstName}
                    autoComplete="off"
                    onChange={(e) => { setFirstName(e.target.value); clearError('firstName'); }}
                    invalid={!!errors.firstName}
                    {...fieldProps('firstName', 'staff-first-name')}
                  />
                  <FieldError fieldId="staff-first-name" message={errors.firstName} />
                </div>
                <div>
                  <Label htmlFor="staff-last-name">{t('lastName')}</Label>
                  <Input
                    id="staff-last-name"
                    value={lastName}
                    autoComplete="off"
                    onChange={(e) => { setLastName(e.target.value); clearError('lastName'); }}
                    invalid={!!errors.lastName}
                    {...fieldProps('lastName', 'staff-last-name')}
                  />
                  <FieldError fieldId="staff-last-name" message={errors.lastName} />
                </div>
              </div>
            )}
            {form?.mode === 'add' && (
              <div>
                <Label htmlFor="staff-email">{t('email')}</Label>
                <Input
                  id="staff-email"
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); clearError('email'); }}
                  invalid={!!errors.email}
                  {...fieldProps('email', 'staff-email')}
                />
                <p className="mt-1 text-xs text-muted-foreground">{t('emailHint')}</p>
                <FieldError fieldId="staff-email" message={errors.email} />
              </div>
            )}
            {form?.mode === 'add' && (
              <div>
                <Label htmlFor="staff-locale">{t('emailLanguage')}</Label>
                <select
                  id="staff-locale"
                  value={emailLocale}
                  onChange={(e) => setEmailLocale(e.target.value)}
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                >
                  {EMAIL_LOCALES.map((code) => (
                    <option key={code} value={code}>{t(`languages.${code}`)}</option>
                  ))}
                </select>
              </div>
            )}

            <fieldset
              id="staff-roles"
              aria-invalid={errors.roles ? true : undefined}
              aria-describedby={errors.roles ? 'staff-roles-error' : undefined}
              tabIndex={-1}
            >
              <legend className="mb-2 text-sm font-medium text-foreground">{t('rolesLabel')}</legend>
              <div className="space-y-2">
                {STAFF_ROLES.map((role) => (
                  <label
                    key={role}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                      roles.includes(role) ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted',
                      errors.roles && 'border-destructive',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 accent-[rgb(var(--primary))]"
                      checked={roles.includes(role)}
                      onChange={() => toggleRole(role)}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">{tRoles(role)}</span>
                      <span className="block text-xs text-muted-foreground">{tHints(role)}</span>
                    </span>
                  </label>
                ))}
              </div>
              {roles.length === 0 && form?.mode === 'edit' && <p className="mt-2 text-xs text-muted-foreground">{t('noRoleHint')}</p>}
              <FieldError fieldId="staff-roles" message={errors.roles} />
            </fieldset>

            <div>
              <Label htmlFor="staff-reason">{t('reason')}</Label>
              <textarea
                id="staff-reason"
                rows={3}
                maxLength={1000}
                value={reason}
                onChange={(e) => { setReason(e.target.value); clearError('reason'); }}
                placeholder={t('reasonPlaceholder')}
                {...fieldProps('reason', 'staff-reason')}
                className={cn('w-full rounded-md border border-border bg-background px-3 py-2 text-sm', errors.reason && 'border-destructive')}
              />
              <FieldError fieldId="staff-reason" message={errors.reason} />
            </div>
            <FormAlert message={formError} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setForm(null)} disabled={isSending}>{t('cancel')}</Button>
            <Button type="submit" disabled={isSending}>
              {isSending && <Loader2 className="h-4 w-4 animate-spin" />} {form?.mode === 'add' ? t('submitInvite') : t('submit')}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
