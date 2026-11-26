'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './apiClient';

/**
 * Erreurs de formulaire, partout de la même façon :
 *  - chaque erreur s'affiche SOUS le champ concerné (composant <FieldError>), dans la langue active ;
 *  - à l'envoi, la page défile jusqu'au PREMIER champ en erreur (ordre de l'écran) et y met le curseur ;
 *  - une erreur qui ne concerne aucun champ précis s'affiche juste au-dessus du bouton d'envoi
 *    (composant <FormAlert>), et la page y défile aussi.
 * Avant, ces erreurs apparaissaient dans un bandeau en haut du formulaire, hors de l'écran quand on
 * venait de cliquer sur le bouton en bas, sans dire quel champ corriger.
 */

export type FieldErrors<F extends string> = Partial<Record<F, string>>;

/** Identifiant du message d'erreur d'un champ (relié au champ par aria-describedby). */
export const errorIdFor = (fieldId: string) => `${fieldId}-error`;

/** Sélecteur des éléments vers lesquels ramener l'utilisateur, dans l'ordre de la page. */
const ERROR_TARGETS = '[aria-invalid="true"], [data-field-error], [data-form-alert]';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Fait défiler jusqu'au premier élément en erreur dans `root` et y met le curseur. */
export function focusFirstError(root?: ParentNode | null): void {
  const scope: ParentNode = root ?? document;
  // Premier élément VISIBLE : un champ masqué (ex. sélecteur de fichier caché derrière un bouton)
  // ne peut ni défiler ni recevoir le curseur ; on passe alors à son message d'erreur.
  const target = Array.from(scope.querySelectorAll<HTMLElement>(ERROR_TARGETS))
    .find((element) => element.getClientRects().length > 0);
  if (!target) return;
  target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
  // Un champ reçoit le curseur ; un message (contrôle sans champ texte, erreur générale) reçoit le
  // focus pour être lu par les lecteurs d'écran.
  if (typeof target.focus === 'function') {
    if (!target.matches('input, select, textarea, button, [tabindex]')) {
      target.setAttribute('tabindex', '-1');
    }
    target.focus({ preventScroll: true });
  }
}

export function useFieldErrors<F extends string>() {
  const [errors, setErrors] = useState<FieldErrors<F>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const formRef = useRef<HTMLFormElement | null>(null);

  /**
   * Affiche ces erreurs (remplace les précédentes) et ramène au premier champ concerné.
   * `focus: false` pour une vérification automatique (ex. disponibilité pendant la saisie) :
   * l'erreur s'affiche sans déplacer le curseur de l'utilisateur.
   */
  const showErrors = useCallback((next: FieldErrors<F>, options?: { focus?: boolean }) => {
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0 && options?.focus !== false) setFocusRequest((n) => n + 1);
  }, []);

  /** Erreur qui ne concerne aucun champ précis : affichée près du bouton d'envoi. */
  const showFormError = useCallback((message: string, options?: { focus?: boolean }) => {
    setFormError(message);
    if (options?.focus !== false) setFocusRequest((n) => n + 1);
  }, []);

  /** À appeler quand l'utilisateur modifie un champ : son erreur disparaît. */
  const clearError = useCallback((field: F) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const resetErrors = useCallback(() => {
    setErrors({});
    setFormError(null);
  }, []);

  useEffect(() => {
    if (focusRequest > 0) focusFirstError(formRef.current);
  }, [focusRequest]);

  /** Attributs d'accessibilité à étaler sur le champ : <input {...fieldProps('email')} />. */
  const fieldProps = useCallback(
    (field: F, fieldId?: string) => ({
      'aria-invalid': errors[field] ? (true as const) : undefined,
      'aria-describedby': errors[field] ? errorIdFor(fieldId ?? field) : undefined,
    }),
    [errors],
  );

  return { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps };
}

/**
 * Champ du formulaire auquel rattacher une erreur du serveur : d'abord par code connu
 * (ex. EMAIL_ALREADY_EXISTS → email), sinon par le nom de champ renvoyé par la validation.
 */
export function serverErrorField<F extends string>(
  error: unknown,
  fields: readonly F[],
  codeToField: Partial<Record<string, F>> = {},
): F | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code && codeToField[error.code]) return codeToField[error.code] as F;
  if (error.field && (fields as readonly string[]).includes(error.field)) return error.field as F;
  return null;
}

// --- Règles (les mêmes que celles du serveur) ---

export const isBlank = (value: string | null | undefined): boolean => !value || value.trim().length === 0;

export const isEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());

/** Téléphone : 8 à 15 chiffres, « + » au début permis, espaces, points, tirets et parenthèses ignorés. */
export const isPhone = (value: string): boolean => /^\+?[0-9]{8,15}$/.test(value.replace(/[\s.\-()]/g, ''));
