// src/app/components/incident/IncidentReportForm.tsx
'use client';

import React, { useState, useCallback } from 'react';
import { useFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { FieldError, FormAlert } from '@/app/components/ui';
import { cn } from '@/lib/cn';
import { useTranslations } from 'next-intl';
import { Calendar, FileText, MapPin, Image as ImageIcon, Send, Loader2 } from 'lucide-react';
import ImageUploader from '@/app/components/inspection/ImageUploader';
import { apiClient } from '@/lib/apiClient';
import type { CreateIncidentData, IncidentReportDetails } from '@/types/incident';

interface IncidentReportFormProps {
  bookingId: number;
  onReportSuccess: (report: IncidentReportDetails) => void;
}

const IncidentReportForm: React.FC<IncidentReportFormProps> = ({ bookingId, onReportSuccess }) => {
  const t = useTranslations('incident.form');
  const [incidentTimestamp, setIncidentTimestamp] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const tf = useTranslations('forms.errors');
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } =
    useFieldErrors<'incidentTimestamp' | 'location' | 'description' | 'photos'>();
  // Fonction stable : ImageUploader la rappelle dans un useEffect qui en dépend ; une
  // fonction recréée à chaque rendu relançait l'effet sans fin (boucle de rendus).
  const handlePhotosChange = useCallback((urls: string[]) => {
    setPhotoUrls(urls);
    if (urls.length > 0) clearError('photos');
  }, [clearError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetErrors();

    // Chaque champ manquant est signalé sous lui-même (avant : une phrase dans un message flottant
    // qui disparaissait au bout de 5 secondes).
    const found: FieldErrors<'incidentTimestamp' | 'location' | 'description' | 'photos'> = {};
    if (!incidentTimestamp) found.incidentTimestamp = tf('required');
    else if (new Date(incidentTimestamp) > new Date()) found.incidentTimestamp = tf('dateFuture');
    if (!location.trim()) found.location = tf('required');
    if (!description.trim()) found.description = tf('required');
    if (photoUrls.length === 0) found.photos = tf('photoRequired');
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }

    setIsLoading(true);

    const reportData: CreateIncidentData = {
      incidentTimestamp: new Date(incidentTimestamp).toISOString(),
      description,
      location,
      photoUrls,
    };

    try {
      const result = await apiClient.createIncidentReport(bookingId, reportData);
      onReportSuccess(result);
    } catch (err: unknown) {
      console.error("Incident report error:", err);
      showFormError(err instanceof Error ? err.message : t('genericError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
        <div>
          <label htmlFor="incidentTimestamp" className="block text-sm font-medium text-foreground mb-1">
            <Calendar className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('dateLabel')}
          </label>
          <input
            id="incidentTimestamp"
            type="datetime-local"
            value={incidentTimestamp}
            onChange={(e) => { setIncidentTimestamp(e.target.value); clearError('incidentTimestamp'); }}
            required
            max={new Date().toISOString().slice(0, 16)}
            {...fieldProps('incidentTimestamp')}
            className={cn('w-full px-4 py-2 border border-border bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-primary', errors.incidentTimestamp && 'border-destructive focus:ring-destructive')}
          />
          <FieldError fieldId="incidentTimestamp" message={errors.incidentTimestamp} />
        </div>

        <div>
          <label htmlFor="location" className="block text-sm font-medium text-foreground mb-1">
            <MapPin className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('locationLabel')}
          </label>
          <input
            id="location"
            type="text"
            value={location}
            onChange={(e) => { setLocation(e.target.value); clearError('location'); }}
            placeholder={t('locationPlaceholder')}
            required
            {...fieldProps('location')}
            className={cn('w-full px-4 py-2 border border-border bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-primary', errors.location && 'border-destructive focus:ring-destructive')}
          />
          <FieldError fieldId="location" message={errors.location} />
        </div>

        <div>
          <label htmlFor="description" className="block text-sm font-medium text-foreground mb-1">
            <FileText className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('descriptionLabel')}
          </label>
          <textarea
            id="description"
            rows={4}
            value={description}
            onChange={(e) => { setDescription(e.target.value); clearError('description'); }}
            placeholder={t('descriptionPlaceholder')}
            required
            {...fieldProps('description')}
            className={cn('w-full px-4 py-2 border border-border bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-primary resize-none', errors.description && 'border-destructive focus:ring-destructive')}
          />
          <FieldError fieldId="description" message={errors.description} />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-2">
            <ImageIcon className="inline-block w-4 h-4 mr-1 mb-0.5" />
            {t('photosLabel')}
          </label>
          <ImageUploader
            maxImages={10}
            onImageUrlsChange={handlePhotosChange}
          />
          {errors.photos
            ? <FieldError fieldId="incident-photos" message={errors.photos} />
            : photoUrls.length === 0 && <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">{t('photosRequired')}</p>}
        </div>

        <FormAlert message={formError} />

        {/* Le bouton n'est plus bloqué par isFormValid, il affiche les erreurs en Toast */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full flex items-center justify-center py-3 px-4 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 dark:hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              {t('submitting')}
            </>
          ) : (
            <>
              <Send className="w-5 h-5 mr-2" />
              {t('submitButton')}
            </>
          )}
        </button>
      </form>

    </>
  );
};

export default IncidentReportForm;