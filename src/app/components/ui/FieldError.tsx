import React from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { errorIdFor } from '@/lib/formErrors';

/** Message d'erreur affiché sous un champ (relié au champ par son id : `${fieldId}-error`). */
export function FieldError({ fieldId, message, className }: { fieldId: string; message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <p id={errorIdFor(fieldId)} data-field-error="" role="alert" className={cn('mt-1.5 flex items-start gap-1.5 text-small text-destructive', className)}>
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

/** Erreur qui ne concerne aucun champ précis : à placer juste au-dessus du bouton d'envoi. */
export function FormAlert({ message, className }: { message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <div data-form-alert="" role="alert" className={cn('flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-small text-destructive', className)}>
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export default FieldError;
