// src/app/components/inspection/CheckInForm.tsx
// 🔒 SÉCURITÉ : Ce formulaire doit être affiché UNIQUEMENT au propriétaire du véhicule.
// Le locataire voit son code PIN et attend que le propriétaire le saisisse ici.
// Voir la logique d'affichage conditionnel dans la page parente (inspection/page.tsx).
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useGeolocationSupported } from '@/hooks/useIsClient';
import { useTranslations } from 'next-intl';
import { Fuel, Gauge, Image as ImageIcon, FileText, Send, Loader2, MapPin, Lock } from 'lucide-react';
import ImageUploader from './ImageUploader';
import { useFieldErrors, serverErrorField, type FieldErrors } from '@/lib/formErrors';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { FieldError, FormAlert } from '@/app/components/ui';
import { cn } from '@/lib/cn';

import { apiClient } from '@/lib/apiClient';
import type { CheckInData, FuelLevel } from '@/types/inspection';

interface CheckInFormProps {
  bookingId: number;
  onCheckInSuccess: (record: unknown) => void;
}

const fuelLevels: FuelLevel[] = ["FULL", "3/4", "1/2", "1/4", "EMPTY"];

const CheckInForm: React.FC<CheckInFormProps> = ({ bookingId, onCheckInSuccess }) => {
  const t = useTranslations('inspection.checkIn');
  const [mileageStart, setMileageStart] = useState<number | null>(null);
  const [fuelLevelStart, setFuelLevelStart] = useState<FuelLevel>("");
  const [photoUrlsStart, setPhotoUrlsStart] = useState<string[]>([]);
  const [notesStart, setNotesStart] = useState('');

  const [latitudeStart, setLatitudeStart] = useState<number | null>(null);
  const [longitudeStart, setLongitudeStart] = useState<number | null>(null);
  const geolocationSupported = useGeolocationSupported();
  const [isWaitingForGps, setIsLocating] = useState(true);
  const [gpsError, setLocationError] = useState<string | null>(null);
  const isLocating = geolocationSupported && isWaitingForGps;
  const locationError = geolocationSupported ? gpsError : t('gpsUnsupported');
  const [validationCode, setValidationCode] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const tf = useTranslations('forms.errors');
  const tToast = useTranslations('toast.errors');
  type Field = 'gps' | 'mileageStart' | 'fuelLevelStart' | 'photos' | 'validationCode';
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<Field>();
  // Fonction stable : ImageUploader la rappelle dans un useEffect qui en dépend ; une
  // fonction recréée à chaque rendu relançait l'effet sans fin (boucle de rendus).
  const handlePhotosChange = useCallback((urls: string[]) => {
    setPhotoUrlsStart(urls);
    if (urls.length > 0) clearError('photos');
  }, [clearError]);

  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLatitudeStart(position.coords.latitude);
          setLongitudeStart(position.coords.longitude);
          setIsLocating(false);
        },
        (err) => {
          console.error("GPS Error:", err);
          setLocationError(t('gpsError'));
          setIsLocating(false);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  }, [t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetErrors();
    // Chaque élément manquant est signalé sous lui-même (avant : bouton grisé sans explication).
    const found: FieldErrors<Field> = {};
    if (latitudeStart === null || longitudeStart === null) found.gps = locationError ?? tf('gpsRequired');
    if (mileageStart === null) found.mileageStart = tf('required');
    else if (mileageStart < 0) found.mileageStart = tf('notNegative');
    if (fuelLevelStart === '') found.fuelLevelStart = tf('choiceRequired');
    if (photoUrlsStart.length === 0) found.photos = tf('photoRequired');
    if (validationCode.trim().length !== 4) found.validationCode = tf('pinLength', { length: 4 });
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setIsLoading(true);

    const checkInData: CheckInData = {
      mileageStart: mileageStart as number,
      fuelLevelStart,
      photoUrlsStart,
      notesStart: notesStart || undefined,
      latitudeStart: latitudeStart as number,
      longitudeStart: longitudeStart as number,
      validationCode: validationCode.trim(),
    };

    try {
      const result = await apiClient.performCheckIn(bookingId, checkInData);

      // Le toast de succès est géré par le parent — on appelle directement le callback
      onCheckInSuccess(result);
    } catch (err: unknown) {
      console.error("Check-in error:", err);
      // Code de remise faux : sous le champ du code ; autre refus : près du bouton.
      if (serverErrorField(err, ['validationCode'] as const, { INVALID_VALIDATION_CODE: 'validationCode' })) {
        showErrors({ validationCode: apiErrorText(err, tToast, t('genericError')) });
      } else {
        showFormError(err instanceof Error ? err.message : t('genericError'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Indicateur GPS */}
        <div className={`p-4 rounded-lg border flex items-start ${latitudeStart ? 'bg-green-50 border-green-200 text-green-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
          <MapPin className={`w-5 h-5 mr-3 mt-0.5 flex-shrink-0 ${latitudeStart ? 'text-green-600' : 'text-amber-600'}`} />
          <div>
            <h4 className="font-semibold text-sm">{t('locationProofTitle')}</h4>
            {isLocating ? (
              <p className="text-sm flex items-center mt-1"><Loader2 className="w-4 h-4 mr-2 animate-spin" /> {t('locatingGps')}</p>
            ) : locationError ? (
              <p className="text-sm text-red-600 mt-1">{locationError}</p>
            ) : (
              <p className="text-sm mt-1">{t('coordinatesSecured', { lat: latitudeStart?.toFixed(4) ?? '', lng: longitudeStart?.toFixed(4) ?? '' })}</p>
            )}
          </div>
        </div>
        <FieldError fieldId="checkin-gps" message={errors.gps} />

        {/* Kilométrage */}
        <div>
          <label htmlFor="mileageStart" className="block text-sm font-medium text-foreground mb-1">
            <Gauge className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('mileageLabel')}
          </label>
          <input
            id="mileageStart"
            type="number"
            value={mileageStart ?? ''}
            onChange={(e) => { setMileageStart(e.target.value === '' ? null : parseInt(e.target.value, 10)); clearError('mileageStart'); }}
            placeholder={t('mileagePlaceholder')}
            min="0"
            required
            {...fieldProps('mileageStart')}
            className={cn('w-full px-4 py-2 border border-border bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-primary', errors.mileageStart && 'border-destructive focus:ring-destructive')}
          />
          <FieldError fieldId="mileageStart" message={errors.mileageStart} />
        </div>

        {/* Niveau Carburant */}
        <div>
          <label htmlFor="fuelLevelStart" className="block text-sm font-medium text-foreground mb-1">
            <Fuel className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('fuelLabel')}
          </label>
          <select
            id="fuelLevelStart"
            value={fuelLevelStart}
            onChange={(e) => { setFuelLevelStart(e.target.value as FuelLevel); clearError('fuelLevelStart'); }}
            required
            {...fieldProps('fuelLevelStart')}
            className={cn('w-full px-4 py-2 border border-border bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-primary appearance-none', errors.fuelLevelStart && 'border-destructive focus:ring-destructive')}
          >
            <option value="" disabled>{t('fuelPlaceholder')}</option>
            {fuelLevels.map(level => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
          <FieldError fieldId="fuelLevelStart" message={errors.fuelLevelStart} />
        </div>

        {/* Photos */}
        <div>
          <label className="block text-sm font-medium text-foreground mb-2">
            <ImageIcon className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('photosLabel')}
          </label>
          <ImageUploader
            maxImages={6}
            onImageUrlsChange={handlePhotosChange}
          />
          {errors.photos
            ? <FieldError fieldId="checkin-photos" message={errors.photos} />
            : photoUrlsStart.length === 0 && <p className="text-xs text-red-500 mt-1">{t('photosRequired')}</p>}
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="notesStart" className="block text-sm font-medium text-foreground mb-1">
            <FileText className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('notesLabel')}
          </label>
          <textarea
            id="notesStart"
            rows={3}
            value={notesStart}
            onChange={(e) => setNotesStart(e.target.value)}
            placeholder={t('notesPlaceholder')}
            className="w-full px-4 py-2 border border-border bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-primary resize-none"
          />
        </div>

        {/* Code de validation (Handshake) */}
        <div className="bg-primary/5 border border-primary/20 p-5 rounded-xl">
          <label htmlFor="validationCode" className="block text-sm font-bold text-primary mb-2">
            <Lock className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('validationCodeTitle')}
          </label>
          <p className="text-xs text-muted-foreground mb-3">
            {t('validationCodeDesc')}
          </p>
          <input
            id="validationCode"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={validationCode}
            onChange={(e) => { setValidationCode(e.target.value.replace(/[^0-9]/g, '')); clearError('validationCode'); }}
            placeholder="1234"
            required
            {...fieldProps('validationCode')}
            className={cn('w-full text-center tracking-widest text-2xl font-mono px-4 py-3 border border-primary/30 bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-primary', errors.validationCode && 'border-destructive focus:ring-destructive')}
          />
          <FieldError fieldId="validationCode" message={errors.validationCode} />
        </div>

        <FormAlert message={formError} />

        {/* Soumission */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full flex items-center justify-center py-4 px-4 bg-primary text-primary-foreground rounded-lg font-bold text-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading ? (
            <Loader2 className="w-6 h-6 mr-2 animate-spin" />
          ) : (
            <Send className="w-6 h-6 mr-2" />
          )}
          {t('submitButton')}
        </button>
      </form>

    </>
  );
};

export default CheckInForm;