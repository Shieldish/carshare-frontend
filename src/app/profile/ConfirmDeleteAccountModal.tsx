// ConfirmDeleteAccountModal.tsx
import React, { useState } from 'react';
import { useOnChange } from '@/hooks/useOnChange';
import { useTranslations } from 'next-intl';
import { Trash2, Loader2 } from 'lucide-react';
import { Dialog, DialogBody, DialogFooter, Button, Input, FieldError } from '@/app/components/ui';
import { useFieldErrors } from '@/lib/formErrors';

interface ConfirmDeleteAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  userEmail: string;
  isLoading?: boolean;
  /** Refus du serveur (ex. argent encore en attente), affiché dans la fenêtre elle-même. */
  error?: string | null;
}

const ConfirmDeleteAccountModal: React.FC<ConfirmDeleteAccountModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  userEmail,
  isLoading = false,
  error = null,
}) => {
  const t = useTranslations('profile.deleteAccountModal');
  const tf = useTranslations('forms.errors');
  const [typedEmail, setTypedEmail] = useState('');
  const { errors, showErrors, clearError, resetErrors, fieldProps } = useFieldErrors<'email'>();

  useOnChange(isOpen, (open) => {
    if (!open) {
      setTypedEmail('');
      resetErrors();
    }
  });

  const canConfirm = typedEmail.trim().toLowerCase() === userEmail.trim().toLowerCase();

  // Avant : bouton grisé tant que l'adresse ne correspondait pas, sans dire pourquoi (une faute de
  // frappe laissait l'utilisateur bloqué). La suppression reste impossible sans l'adresse exacte.
  const handleConfirm = () => {
    if (!canConfirm) {
      showErrors({ email: typedEmail.trim() ? t('emailMismatch', { email: userEmail }) : tf('required') });
      return;
    }
    onConfirm();
  };

  return (
    <Dialog open={isOpen} onClose={onClose} size="sm" dismissible={!isLoading}>
      <DialogBody className="pt-6">
        <div className="flex items-center justify-center w-16 h-16 mx-auto mb-4 bg-destructive/10 rounded-full">
          <Trash2 className="w-8 h-8 text-destructive" />
        </div>

        <div className="text-center mb-6">
          <h2 className="text-xl font-bold text-foreground mb-2">{t('title')}</h2>
          <p className="text-muted-foreground text-sm">{t('description')}</p>
          <ul className="text-left text-sm text-muted-foreground mt-4 space-y-1.5 bg-muted/50 rounded-lg p-4">
            <li>• {t('point1')}</li>
            <li>• {t('point2')}</li>
            <li>• {t('point3')}</li>
            <li>• {t('point4')}</li>
          </ul>
          <p className="text-sm text-destructive mt-3 font-medium">{t('irreversible')}</p>
        </div>

        <div>
          <label htmlFor="delete-account-email" className="block text-sm font-medium text-foreground mb-2">
            {t('confirmPrompt', { email: userEmail })}
          </label>
          <Input
            id="delete-account-email"
            type="text"
            value={typedEmail}
            onChange={(e) => { setTypedEmail(e.target.value); clearError('email'); }}
            invalid={!!errors.email}
            {...fieldProps('email', 'delete-account-email')}
            disabled={isLoading}
            placeholder={userEmail}
            autoComplete="off"
            className="focus-visible:ring-destructive"
          />
          <FieldError fieldId="delete-account-email" message={errors.email} />
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-destructive">
            {error}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isLoading} className="flex-1">
          {t('cancel')}
        </Button>
        <Button variant="destructive" onClick={handleConfirm} disabled={isLoading} className="flex-1">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : t('confirm')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
};

export default ConfirmDeleteAccountModal;
