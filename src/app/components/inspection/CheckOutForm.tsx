// src/app/components/inspection/CheckOutForm.tsx
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useGeolocationSupported } from '@/hooks/useIsClient';
import { useTranslations } from 'next-intl';
import { Fuel, Gauge, Image as ImageIcon, FileText, Send, Loader2, MapPin } from 'lucide-react';
import ImageUploader from './ImageUploader';
import { apiClient } from '@/lib/apiClient';
import type { CheckOutData, FuelLevel } from '@/types/inspection';
import { useFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { FieldError, FormAlert } from '@/app/components/ui';
import { cn } from '@/lib/cn';

interface CheckOutFormProps {
  bookingId: number;
  onCheckOutSuccess: (record: unknown) => void;
  // Optionnel: Passer le kilométrage de départ pour validation
  mileageStart?: number;
}

const fuelLevels: FuelLevel[] = ["FULL", "3/4", "1/2", "1/4", "EMPTY"];
const INPUT_CLASS = 'w-full px-4 py-2 border border-border bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-primary';

type Field = 'mileageEnd' | 'fuelLevelEnd' | 'photos' | 'gps';

const CheckOutForm: React.FC<CheckOutFormProps> = ({ bookingId, onCheckOutSuccess, mileageStart }) => {
  const t = useTranslations('inspection.checkOut');
  const tf = useTranslations('forms.errors');
  const [mileageEnd, setMileageEnd] = useState<number | null>(null);
  const [fuelLevelEnd, setFuelLevelEnd] = useState<FuelLevel>("");
  const [photoUrlsEnd, setPhotoUrlsEnd] = useState<string[]>([]);
  const [notesEnd, setNotesEnd] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<Field>();
  // Fonction stable : ImageUploader la rappelle dans un useEffect qui en dépend ; une
  // fonction recréée à chaque rendu relançait l'effet sans fin (boucle de rendus).
  const handlePhotosChange = useCallback((urls: string[]) => {
    setPhotoUrlsEnd(urls);
    if (urls.length > 0) clearError('photos');
  }, [clearError]);

  // ✅ NOUVEAU : États pour la géolocalisation GPS
  const [latitudeEnd, setLatitudeEnd] = useState<number | null>(null);
  const [longitudeEnd, setLongitudeEnd] = useState<number | null>(null);
  const geolocationSupported = useGeolocationSupported();
  const [gpsStatus, setLocationStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const locationStatus = geolocationSupported ? gpsStatus : 'error';

  // ✅ Récupération automatique de la position GPS au chargement du composant
  useEffect(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLatitudeEnd(position.coords.latitude);
          setLongitudeEnd(position.coords.longitude);
          setLocationStatus('success');
          clearError('gps');
        },
        (error) => {
          console.error("❌ Erreur GPS:", error);
          setLocationStatus('error');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    }
  }, [clearError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetErrors();

    // Chaque élément manquant est signalé sous lui-même (avant : une phrase dans un message
    // flottant qui disparaissait au bout de 5 secondes).
    const found: FieldErrors<Field> = {};
    if (mileageEnd === null) found.mileageEnd = tf('required');
    else if (mileageStart !== undefined && mileageEnd < mileageStart) found.mileageEnd = t('mileageBelowStart', { min: mileageStart });
    if (fuelLevelEnd === '') found.fuelLevelEnd = tf('choiceRequired');
    if (photoUrlsEnd.length === 0) found.photos = tf('photoRequired');
    if (latitudeEnd === null || longitudeEnd === null) found.gps = tf('gpsRequired');
    if (Object.keys(found).length > 0 || mileageEnd === null || latitudeEnd === null || longitudeEnd === null) {
      showErrors(found);
      return;
    }

    setIsLoading(true);

    // ✅ NOUVEAU : On ajoute les coordonnées GPS dans l'objet final
    const checkOutData: CheckOutData = {
      mileageEnd,
      fuelLevelEnd,
      photoUrlsEnd,
      notesEnd: notesEnd || undefined,
      latitudeEnd,
      longitudeEnd,
    };

    try {
      const result = await apiClient.performCheckOut(bookingId, checkOutData);
      onCheckOutSuccess(result);
    } catch (err: unknown) {
      console.error("Check-out error:", err);
      showFormError(err instanceof Error ? err.message : t('genericError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Kilométrage au retour */}
      <div>
        <label htmlFor="mileageEnd" className="block text-sm font-medium text-foreground mb-1">
          <Gauge className="inline-block w-4 h-4 mr-1 mb-0.5" />
          {t('mileageLabel')}
        </label>
        <input
          id="mileageEnd"
          type="number"
          value={mileageEnd ?? ''}
          onChange={(e) => { setMileageEnd(e.target.value === '' ? null : parseInt(e.target.value, 10)); clearError('mileageEnd'); }}
          placeholder={t('mileagePlaceholderPrefix', { min: mileageStart ?? 0 })}
          min={mileageStart ?? 0}
          required
          {...fieldProps('mileageEnd')}
          className={cn(INPUT_CLASS, errors.mileageEnd && 'border-destructive focus:ring-destructive')}
        />
        {errors.mileageEnd
          ? <FieldError fieldId="mileageEnd" message={errors.mileageEnd} />
          : mileageStart !== undefined && mileageEnd !== null && mileageEnd < mileageStart && (
            <p className="text-xs text-red-500 mt-1">{t('mileageBelowStart', { min: mileageStart })}</p>
          )}
      </div>

      {/* Niveau de carburant au retour */}
      <div>
        <label htmlFor="fuelLevelEnd" className="block text-sm font-medium text-foreground mb-1">
          <Fuel className="inline-block w-4 h-4 mr-1 mb-0.5" />
          {t('fuelLabel')}
        </label>
        <select
          id="fuelLevelEnd"
          value={fuelLevelEnd}
          onChange={(e) => { setFuelLevelEnd(e.target.value as FuelLevel); clearError('fuelLevelEnd'); }}
          required
          {...fieldProps('fuelLevelEnd')}
          className={cn(INPUT_CLASS, 'appearance-none', errors.fuelLevelEnd && 'border-destructive focus:ring-destructive')}
        >
          <option value="" disabled>{t('fuelPlaceholder')}</option>
          {fuelLevels.map(level => (
            <option key={level} value={level}>{level}</option>
          ))}
        </select>
        <FieldError fieldId="fuelLevelEnd" message={errors.fuelLevelEnd} />
      </div>

      {/* Photos du véhicule */}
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
          ? <FieldError fieldId="checkout-photos" message={errors.photos} />
          : photoUrlsEnd.length === 0 && (
            <p className="text-xs text-muted-foreground mt-1">{t('photosHint')}</p>
          )}
      </div>

      {/* Notes sur les dommages */}
      <div>
        <label htmlFor="notesEnd" className="block text-sm font-medium text-foreground mb-1">
          <FileText className="inline-block w-4 h-4 mr-1 mb-0.5" />
          {t('notesLabel')}
        </label>
        <textarea
          id="notesEnd"
          rows={3}
          value={notesEnd}
          onChange={(e) => setNotesEnd(e.target.value)}
          placeholder={t('notesPlaceholder')}
          className={cn(INPUT_CLASS, 'resize-none')}
        />
      </div>

      {/* Statut GPS - Indicateur visuel pour rassurer l'utilisateur */}
      <div className={`p-4 rounded-lg flex items-start border ${
        locationStatus === 'success'
          ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-700 text-green-700 dark:text-green-300'
          : locationStatus === 'loading'
          ? 'bg-muted border-border text-muted-foreground'
          : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-700 text-red-700 dark:text-red-300'
      }`}>
        <MapPin className={`w-5 h-5 mr-3 mt-0.5 flex-shrink-0 ${locationStatus === 'loading' && 'animate-pulse'}`} />
        <div>
          <h4 className="text-sm font-medium">{t('locationTitle')}</h4>
          <p className="text-xs mt-1">
            {locationStatus === 'success'
              ? `✅ ${t('locationSuccess')}`
              : locationStatus === 'loading'
              ? `⏳ ${t('locationLoading')}`
              : `❌ ${t('locationError')}`}
          </p>
        </div>
      </div>
      <FieldError fieldId="checkout-gps" message={errors.gps} />

      <FormAlert message={formError} />

      {/* Bouton de soumission : il reste attendu tant que la position GPS est en cours de lecture. */}
      <button
        type="submit"
        disabled={isLoading || locationStatus === 'loading'}
        className="w-full flex items-center justify-center py-3 px-4 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            {t('submitting')}
          </>
        ) : locationStatus === 'loading' ? (
          <>
            <MapPin className="w-5 h-5 mr-2" />
            {t('waitingLocation')}
          </>
        ) : (
          <>
            <Send className="w-5 h-5 mr-2" />
            {t('submitButton')}
          </>
        )}
      </button>
    </form>
  );
};

export default CheckOutForm;
