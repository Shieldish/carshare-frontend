'use client';

import Image from 'next/image';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { savePreferredMode } from '@/lib/mode';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { cn } from '@/lib/cn';
import { useFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { FieldError, FormAlert } from '@/app/components/ui';

const LocationPickerMap = dynamic(() => import('../LocationPickerMap'), {
  ssr: false,
  loading: () => (
    <div className="h-[350px] w-full bg-gray-100 dark:bg-gray-800 animate-pulse rounded-xl flex items-center justify-center text-gray-500">
      ...
    </div>
  )
});

interface Province { id: number; name: string; }
interface Commune { id: number; name: string; }

interface VehicleData {
  make: string; model: string; manufacturingYear: number; ratePerDay: number;
  provinceId: number | null; communeId: number | null; address?: string;
  description?: string; locationGps: string; mileage?: number; fuelType?: string;
  transmission?: string; type?: string; equipment?: string; seats?: number;
  ratePerWeek?: number; supportsDriver: boolean; instantBook?: boolean;
  insuranceDeclarationConfirmed: boolean;
  // ✅ NOUVEAU : On s'attend à recevoir les dates d'expiration
  insuranceExpiryDate: string;
  technicalControlExpiryDate: string;
}

const MAX_IMAGES = 6;
const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
// Pas de PDF : le backend n'accepte que des images pour les documents (voir VehicleController).
const ACCEPTED_DOC_TYPES = ['image/png', 'image/jpeg', 'image/jpg'];
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_EQUIPMENT_LENGTH = 150;
const MAX_DESCRIPTION_LENGTH = 1000;
const FUEL_TYPE_VALUES = ['Essence', 'Diesel', 'Hybride', 'Électrique', 'GPL'];
const TRANSMISSION_TYPE_VALUES = ['Manuelle', 'Automatique', 'Semi-automatique'];

type Field = 'make' | 'model' | 'manufacturingYear' | 'mileage' | 'seats' | 'ratePerDay' | 'ratePerWeek'
  | 'address' | 'locationGps' | 'registrationFile' | 'insuranceFile' | 'insuranceExpiryDate'
  | 'technicalControlFile' | 'technicalControlExpiryDate' | 'images' | 'insuranceConfirmed';

const VEHICLE_TYPE_VALUES = [
  'sedan', 'suv', 'suv_coupe', 'hatchback', 'minibus', 'pickup', 'van',
  'minivan', 'truck', 'motorcycle', 'tricycle', 'coupe', 'convertible', 'wagon', 'other',
] as const;

export default function AddVehicleForm() {
  const t = useTranslations('vehicles.form');
  const tFilters = useTranslations('filters.vehicleTypes');
  const tf = useTranslations('forms.errors');
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<Field>();
  // Classe d'un champ : bordure rouge quand il est en erreur.
  const fieldClass = (field: Field, base = 'w-full px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600') =>
    cn(base, errors[field] && 'border-destructive dark:border-destructive focus:ring-destructive');

  const [locationGps, setLocationGps] = useState<string>('');
  const [mapCenter, setMapCenter] = useState<[number, number]>([-3.3822, 29.3644]);
  const [addressText, setAddressText] = useState('');
  const [isSearchingMap, setIsSearchingMap] = useState(false);
  const [equipmentText, setEquipmentText] = useState('');
  const [descriptionText, setDescriptionText] = useState('');
  const mapRef = useRef<HTMLDivElement>(null);

  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);

  const [registrationFile, setRegistrationFile] = useState<File | null>(null);
  const [insuranceFile, setInsuranceFile] = useState<File | null>(null);
  const [technicalControlFile, setTechnicalControlFile] = useState<File | null>(null);

  const [insuranceConfirmed, setInsuranceConfirmed] = useState(false);

  // Le véhicule est créé avant l'envoi de ses photos et documents. Si l'une de ces étapes échoue,
  // un nouvel essai doit reprendre là où on en était : sans ça, chaque essai créait un doublon.
  const createdVehicleIdRef = useRef<number | null>(null);
  const uploadedImagesRef = useRef(new Set<File>());

  const [provinces, setProvinces] = useState<Province[]>([]);
  const [loadedCommunes, setCommunes] = useState<Commune[]>([]);
  const [selectedProvince, setSelectedProvince] = useState('');
  const communes = selectedProvince ? loadedCommunes : [];
  const [isLoadingProvinces, setIsLoadingProvinces] = useState(false);
  const [isLoadingCommunes, setIsLoadingCommunes] = useState(false);

  useEffect(() => {
    const fetchProvinces = async () => {
      setIsLoadingProvinces(true);
      try {
        const data = await apiClient.get('/api/locations/provinces');
        setProvinces(data || []);
      } catch (err) {
        console.error("Erreur lors de la récupération des provinces:", err);
        showFormError(t('errors.provincesLoadError'));
      } finally {
        setIsLoadingProvinces(false); 
      }
    };
    fetchProvinces();
  }, [t, showFormError]);

  useEffect(() => {
    if (selectedProvince) {
      const fetchCommunes = async () => {
        setIsLoadingCommunes(true);
        try {
          const data = await apiClient.get(`/api/locations/provinces/${selectedProvince}/communes`);
          setCommunes(data || []);
        } catch (err) {
          console.error("Erreur lors de la récupération des communes:", err);
          showFormError(t('errors.communesLoadError'));
        } finally {
          setIsLoadingCommunes(false); 
        }
      };
      fetchCommunes();
    }
  }, [selectedProvince, t, showFormError]);

  const handleSearchLocationOnMap = async () => {
    setIsSearchingMap(true);
    const provinceName = provinces.find(p => p.id.toString() === selectedProvince)?.name || '';
    const communeSelect = document.getElementById('communeId') as HTMLSelectElement;
    const communeName = communeSelect && communeSelect.value ? communes.find(c => c.id.toString() === communeSelect.value)?.name : '';
    const queryParts: string[] = [];
    if (addressText) queryParts.push(addressText);
    if (communeName) queryParts.push(communeName);
    if (provinceName) queryParts.push(provinceName);
    queryParts.push("Burundi");

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(queryParts.join(", "))}`);
      const data = await response.json();
      if (data && data.length > 0) {
        const lat = parseFloat(data[0].lat); const lon = parseFloat(data[0].lon);
        setMapCenter([lat, lon]); setLocationGps(`${lat}, ${lon}`); clearError('address'); clearError('locationGps');
        setTimeout(() => { mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 150);
      } else {
        showErrors({ ...errors, address: t('errors.addressNotFound') }, { focus: false });
      }
    } catch (err) {
      console.error("Erreur lors de la recherche sur la carte:", err);
    } finally { 
      setIsSearchingMap(false); 
    }
  };

  const validateImageFile = useCallback((file: File): string | null => {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return t('errors.invalidImageFormat');
    if (file.size > MAX_FILE_SIZE) return t('errors.imageTooLarge');
    return null;
  }, [t]);

  const handleImageChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const filesArray = Array.from(e.target.files);
      if (imageFiles.length + filesArray.length > MAX_IMAGES) {
        showErrors({ ...errors, images: t('errors.tooManyImages', { max: MAX_IMAGES }) }, { focus: false }); return;
      }
      for (const file of filesArray) {
        const validationError = validateImageFile(file);
        if (validationError) { showErrors({ ...errors, images: validationError }, { focus: false }); return; }
      }
      setImageFiles(prev => [...prev, ...filesArray]);
      setImagePreviews(prev => [...prev, ...filesArray.map(file => URL.createObjectURL(file))]);
      e.target.value = ''; clearError('images');
    }
  }, [imageFiles.length, validateImageFile, t, errors, showErrors, clearError]);

  // Le type est vérifié dès la sélection : l'attribut `accept` n'est qu'une indication, que
  // certains téléphones ne respectent pas.
  const handleDocChange = (field: Field, setFile: (file: File | null) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (file && !ACCEPTED_DOC_TYPES.includes(file.type)) {
      const message = t('errors.invalidDocType', { name: file.name });
      toast.error(message);
      showErrors({ ...errors, [field]: message }, { focus: false });
      e.target.value = '';
      setFile(null);
      return;
    }
    clearError(field);
    setFile(file);
  };

  const removeImage = useCallback((index: number) => {
    URL.revokeObjectURL(imagePreviews[index]);
    setImageFiles(prev => prev.filter((_, i) => i !== index));
    setImagePreviews(prev => prev.filter((_, i) => i !== index));
  }, [imagePreviews]);

  const handleProvinceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedProvince(e.target.value);
    const communeSelect = document.getElementById('communeId') as HTMLSelectElement;
    if (communeSelect) communeSelect.value = '';
  };

  // ✅ Utilitaire pour obtenir la date du jour (pour empêcher les dates passées)
  const todayDateStr = new Date().toISOString().split('T')[0];

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); resetErrors();

    const form = e.currentTarget;
    const formData = new FormData(form);
    const provinceIdValue = (form.elements.namedItem('provinceId') as HTMLSelectElement)?.value;
    const communeIdValue = (form.elements.namedItem('communeId') as HTMLSelectElement)?.value;
    const makeValue = (formData.get('make') as string || '').trim();
    const modelValue = (formData.get('model') as string || '').trim();
    const manufacturingYearValue = Number(formData.get('manufacturingYear'));
    const ratePerDayValue = Number(formData.get('ratePerDay'));
    const insuranceExpiryDateValue = formData.get('insuranceExpiryDate') as string;
    const technicalControlExpiryDateValue = formData.get('technicalControlExpiryDate') as string;

    // Le formulaire est long : toutes les erreurs sont signalées sous leur champ, et la page ramène
    // au premier champ à corriger (au lieu d'un seul message en haut de page, hors de vue du bouton).
    const mileageRaw = formData.get('mileage') as string;
    const seatsRaw = formData.get('seats') as string;
    const ratePerWeekRaw = formData.get('ratePerWeek') as string;
    const maxYear = new Date().getFullYear() + 1;
    const found: FieldErrors<Field> = {};
    if (!makeValue) found.make = t('errors.missingMake');
    if (!modelValue) found.model = t('errors.missingModel');
    if (!manufacturingYearValue || manufacturingYearValue < 1900 || manufacturingYearValue > maxYear) found.manufacturingYear = t('errors.invalidYear');
    if (mileageRaw && Number(mileageRaw) < 0) found.mileage = tf('notNegative');
    if (seatsRaw && (Number(seatsRaw) < 1 || Number(seatsRaw) > 50)) found.seats = tf('numberRange', { min: 1, max: 50 });
    if (!ratePerDayValue || ratePerDayValue <= 0) found.ratePerDay = t('errors.invalidPrice');
    if (ratePerWeekRaw && Number(ratePerWeekRaw) < 0) found.ratePerWeek = tf('notNegative');
    if (!locationGps) found.locationGps = t('errors.clickMap');
    if (!registrationFile) found.registrationFile = tf('fileRequired');
    if (!insuranceFile) found.insuranceFile = tf('fileRequired');
    if (!insuranceExpiryDateValue) found.insuranceExpiryDate = t('errors.missingInsuranceExpiryDate');
    else if (insuranceExpiryDateValue < todayDateStr) found.insuranceExpiryDate = tf('datePast');
    if (!technicalControlFile) found.technicalControlFile = tf('fileRequired');
    if (!technicalControlExpiryDateValue) found.technicalControlExpiryDate = t('errors.missingTechnicalControlExpiryDate');
    else if (technicalControlExpiryDateValue < todayDateStr) found.technicalControlExpiryDate = tf('datePast');
    if (!insuranceConfirmed) found.insuranceConfirmed = t('errors.missingInsuranceConfirmation');
    if (Object.keys(found).length > 0 || !registrationFile || !insuranceFile || !technicalControlFile) {
      showErrors(found);
      return;
    }
    setIsLoading(true);

    const vehicleData: VehicleData = {
      make: makeValue, model: modelValue,
      manufacturingYear: manufacturingYearValue, ratePerDay: ratePerDayValue,
      provinceId: provinceIdValue ? Number(provinceIdValue) : null, communeId: communeIdValue ? Number(communeIdValue) : null,
      address: formData.get('address') as string || undefined, description: descriptionText || undefined, locationGps: locationGps,
      mileage: formData.get('mileage') ? Number(formData.get('mileage')) : undefined, fuelType: formData.get('fuelType') as string || undefined,
      transmission: formData.get('transmission') as string || undefined, type: formData.get('type') as string || undefined,
      equipment: equipmentText || undefined, seats: formData.get('seats') ? Number(formData.get('seats')) : undefined,
      ratePerWeek: formData.get('ratePerWeek') ? Number(formData.get('ratePerWeek')) : undefined,
      supportsDriver: formData.get('supportsDriver') === 'on',
      instantBook: formData.get('instantBook') === 'on',
      insuranceDeclarationConfirmed: insuranceConfirmed,
      insuranceExpiryDate: insuranceExpiryDateValue,
      technicalControlExpiryDate: technicalControlExpiryDateValue,
    };

    try {
      let vehicleId = createdVehicleIdRef.current;
      if (vehicleId) {
        await apiClient.put(`/api/vehicles/${vehicleId}`, vehicleData);
      } else {
        const newVehicle = await apiClient.post('/api/vehicles', vehicleData);
        // Première voiture : le serveur fait de vous un propriétaire ; le site passe en mode
        // propriétaire (comme après « Mettre mon logement » chez Airbnb), sur le site comme dans l'app.
        if (!user?.isHost || user?.preferredMode !== 'HOST') {
          await savePreferredMode('HOST').catch(() => undefined);
          await refreshUser();
        }
        vehicleId = newVehicle?.id || newVehicle?.data?.id || newVehicle?.vehicleId;
        createdVehicleIdRef.current = vehicleId;
      }

      const pendingImages = imageFiles.filter(file => !uploadedImagesRef.current.has(file));
      if (pendingImages.length > 0) {
        const imageFormData = new FormData();
        pendingImages.forEach(file => imageFormData.append('images', file));
        await apiClient.upload(`/api/vehicles/${vehicleId}/images`, imageFormData);
        pendingImages.forEach(file => uploadedImagesRef.current.add(file));
      }

      const docsFormData = new FormData();
      docsFormData.append('registrationFile', registrationFile);
      docsFormData.append('insuranceFile', insuranceFile);
      docsFormData.append('technicalControlFile', technicalControlFile);
      await apiClient.upload(`/api/vehicles/${vehicleId}/documents`, docsFormData);

      imagePreviews.forEach(preview => URL.revokeObjectURL(preview));
      router.push('/vehicles'); router.refresh();
    } catch (err: unknown) {
      console.error("Erreur de soumission:", err);
      const message = err instanceof Error ? err.message : t('errors.genericSubmitError');
      toast.error(message);
      showFormError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6"
        onChange={(e) => { const name = (e.target as HTMLInputElement).name; if (name) clearError(name as Field); }}>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label htmlFor="vehicle-make" className="block text-sm font-medium mb-1">{t('makeLabel')}</label><input id="vehicle-make" type="text" name="make" required {...fieldProps('make', 'vehicle-make')} className={fieldClass('make')} /><FieldError fieldId="vehicle-make" message={errors.make} /></div>
          <div><label htmlFor="vehicle-model" className="block text-sm font-medium mb-1">{t('modelLabel')}</label><input id="vehicle-model" type="text" name="model" required {...fieldProps('model', 'vehicle-model')} className={fieldClass('model')} /><FieldError fieldId="vehicle-model" message={errors.model} /></div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label htmlFor="vehicle-year" className="block text-sm font-medium mb-1">{t('yearLabel')}</label><input id="vehicle-year" type="number" name="manufacturingYear" required min="1900" max={new Date().getFullYear() + 1} {...fieldProps('manufacturingYear', 'vehicle-year')} className={fieldClass('manufacturingYear')} /><FieldError fieldId="vehicle-year" message={errors.manufacturingYear} /></div>
          <div><label htmlFor="vehicle-mileage" className="block text-sm font-medium mb-1">{t('mileageLabel')}</label><input id="vehicle-mileage" type="number" name="mileage" min="0" {...fieldProps('mileage', 'vehicle-mileage')} className={fieldClass('mileage')} /><FieldError fieldId="vehicle-mileage" message={errors.mileage} /></div>
        </div>

        <div className="border-t pt-6">
          <h3 className="text-lg font-medium mb-4">{t('technicalSectionTitle')}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div><label className="block text-sm font-medium mb-1">{t('typeLabel')}</label><select name="type" className="w-full px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600"><option value="">{t('selectPlaceholder')}</option>{VEHICLE_TYPE_VALUES.map(v => <option key={v} value={v}>{tFilters(v)}</option>)}</select></div>
            <div><label className="block text-sm font-medium mb-1">{t('fuelLabel')}</label><select name="fuelType" className="w-full px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600"><option value="">{t('selectPlaceholder')}</option>{FUEL_TYPE_VALUES.map(f => <option key={f} value={f}>{t(`fuelTypes.${f}`)}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium mb-1">{t('transmissionLabel')}</label><select name="transmission" className="w-full px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600"><option value="">{t('selectPlaceholder')}</option>{TRANSMISSION_TYPE_VALUES.map(tr => <option key={tr} value={tr}>{t(`transmissionTypes.${tr}`)}</option>)}</select></div>
            <div><label htmlFor="vehicle-seats" className="block text-sm font-medium mb-1">{t('seatsLabel')}</label><input id="vehicle-seats" type="number" name="seats" min="1" max="50" {...fieldProps('seats', 'vehicle-seats')} className={fieldClass('seats')} /><FieldError fieldId="vehicle-seats" message={errors.seats} /></div>
          </div>
          <div className="mt-4">
            <label className="block text-sm font-medium mb-1">{t('equipmentLabel')}</label>
            <input type="text" name="equipment" value={equipmentText} onChange={(e) => setEquipmentText(e.target.value)} maxLength={MAX_EQUIPMENT_LENGTH} className="w-full px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600" placeholder={t('equipmentPlaceholder')} />
          </div>
        </div>

        <div className="border-t pt-6">
          <h3 className="text-lg font-medium mb-4">{t('pricingSectionTitle')}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label htmlFor="vehicle-rate-day" className="block text-sm font-medium mb-1">{t('ratePerDayLabel')}</label><input id="vehicle-rate-day" type="number" name="ratePerDay" required min="0" {...fieldProps('ratePerDay', 'vehicle-rate-day')} className={fieldClass('ratePerDay')} /><FieldError fieldId="vehicle-rate-day" message={errors.ratePerDay} /></div>
            <div><label htmlFor="vehicle-rate-week" className="block text-sm font-medium mb-1">{t('ratePerWeekLabel')}</label><input id="vehicle-rate-week" type="number" name="ratePerWeek" min="0" {...fieldProps('ratePerWeek', 'vehicle-rate-week')} className={fieldClass('ratePerWeek')} /><FieldError fieldId="vehicle-rate-week" message={errors.ratePerWeek} /></div>
          </div>
          <div className="mt-6 p-4 bg-primary/5 dark:bg-primary/20 rounded-lg border border-primary/10 dark:border-primary/30">
            <div className="flex items-start">
              <input id="supportsDriver" name="supportsDriver" type="checkbox" className="focus:ring-primary h-4 w-4 mt-1 text-primary border-gray-300 rounded cursor-pointer" />
              <div className="ml-3 text-sm"><label htmlFor="supportsDriver" className="font-medium cursor-pointer">{t('supportsDriverLabel')}</label><p className="text-gray-500">{t('supportsDriverHelp')}</p></div>
            </div>
          </div>
          <div className="mt-4 p-4 bg-primary/5 dark:bg-primary/20 rounded-lg border border-primary/10 dark:border-primary/30">
            <div className="flex items-start">
              <input id="instantBook" name="instantBook" type="checkbox" defaultChecked className="focus:ring-primary h-4 w-4 mt-1 text-primary border-gray-300 rounded cursor-pointer" />
              <div className="ml-3 text-sm"><label htmlFor="instantBook" className="font-medium cursor-pointer">{t('instantBookLabel')}</label><p className="text-gray-500">{t('instantBookHelp')}</p></div>
            </div>
          </div>
        </div>

        <div className="border-t pt-6">
          <h3 className="text-lg font-medium mb-4">{t('locationSectionTitle')}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium mb-1">{t('provinceLabel')}</label><select name="provinceId" value={selectedProvince} onChange={handleProvinceChange} disabled={isLoadingProvinces} className="w-full px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600"><option value="">{isLoadingProvinces ? t('loadingOption') : t('provinceNotSpecified')}</option>{provinces.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium mb-1">{t('communeLabel')}</label><select id="communeId" name="communeId" disabled={!selectedProvince} className="w-full px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600"><option value="">{isLoadingCommunes ? t('loadingOption') : t('provinceNotSpecified')}</option>{communes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          </div>
          <div className="mt-4 bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
            <label htmlFor="vehicle-address" className="block text-sm font-medium mb-1">{t('addressLabel')}</label>
            <div className="flex flex-col sm:flex-row gap-2"><input id="vehicle-address" type="text" name="address" value={addressText} onChange={(e) => setAddressText(e.target.value)} placeholder={t('addressPlaceholder')} {...fieldProps('address', 'vehicle-address')} className={fieldClass('address', 'flex-1 min-w-0 px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600')} /><button type="button" onClick={handleSearchLocationOnMap} disabled={isSearchingMap} className="bg-primary/10 text-primary px-4 py-2 rounded-md font-semibold whitespace-nowrap">{isSearchingMap ? t('centering') : t('centerButton')}</button></div>
            <FieldError fieldId="vehicle-address" message={errors.address} />
          </div>
          <div className="mt-6" ref={mapRef}><label className="block text-sm font-medium mb-1">{t('mapLabel')}</label><FieldError fieldId="vehicle-location" message={errors.locationGps} className="mb-2" /><div className={cn(errors.locationGps && 'rounded-xl ring-2 ring-destructive')}><LocationPickerMap onLocationSelect={(lat, lng) => { setLocationGps(`${lat}, ${lng}`); clearError('locationGps'); }} centerPosition={mapCenter} forceMarkerPosition={locationGps ? [parseFloat(locationGps.split(',')[0]), parseFloat(locationGps.split(',')[1])] : null} /></div><input type="hidden" name="locationGps" value={locationGps} /></div>
        </div>

        <div className="border-t pt-6">
          <label className="block text-sm font-medium mb-1">{t('descriptionLabel')}</label>
          <textarea name="description" rows={4} value={descriptionText} onChange={(e) => setDescriptionText(e.target.value)} maxLength={MAX_DESCRIPTION_LENGTH} className="w-full px-3 py-2 border rounded-md dark:bg-gray-700 dark:border-gray-600" placeholder={t('descriptionPlaceholder')} />
        </div>

        <div className="border-t pt-6">
          <h3 className="text-lg font-medium mb-4 flex items-center gap-2">{t('legalDocsTitle')} <span className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded-full">{t('legalDocsRequiredBadge')}</span></h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

            <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg border dark:border-gray-700">
              <label htmlFor="vehicle-registration" className="block text-sm font-medium mb-2">{t('registrationLabel')}</label>
              <input id="vehicle-registration" type="file" accept={ACCEPTED_DOC_TYPES.join(',')} required onChange={handleDocChange('registrationFile', setRegistrationFile)} {...fieldProps('registrationFile', 'vehicle-registration')} className={cn('w-full text-xs', errors.registrationFile && 'rounded ring-2 ring-destructive')} />
              {registrationFile && <p className="text-xs text-green-600 mt-2">✓ {registrationFile.name}</p>}
              <FieldError fieldId="vehicle-registration" message={errors.registrationFile} />
            </div>

            {/* ✅ NOUVEAU : Champ Date Assurance */}
            <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg border dark:border-gray-700">
              <label htmlFor="vehicle-insurance" className="block text-sm font-medium mb-2">{t('insuranceLabel')}</label>
              <input id="vehicle-insurance" type="file" accept={ACCEPTED_DOC_TYPES.join(',')} required onChange={handleDocChange('insuranceFile', setInsuranceFile)} {...fieldProps('insuranceFile', 'vehicle-insurance')} className={cn('w-full text-xs mb-3', errors.insuranceFile && 'rounded ring-2 ring-destructive')} />
              {insuranceFile && <p className="text-xs text-green-600 mb-2">✓ {insuranceFile.name}</p>}
              <FieldError fieldId="vehicle-insurance" message={errors.insuranceFile} className="mb-2" />
              <div className="border-t dark:border-gray-700 pt-2 mt-2">
                <label htmlFor="vehicle-insurance-expiry" className="block text-xs font-semibold text-primary mb-1">{t('expiryDateLabel')}</label>
                <input id="vehicle-insurance-expiry" type="date" name="insuranceExpiryDate" required min={todayDateStr} {...fieldProps('insuranceExpiryDate', 'vehicle-insurance-expiry')} className={fieldClass('insuranceExpiryDate', 'w-full px-2 py-1 text-sm border rounded-md dark:bg-gray-700 dark:border-gray-600')} />
                <FieldError fieldId="vehicle-insurance-expiry" message={errors.insuranceExpiryDate} />
              </div>
            </div>

            {/* ✅ NOUVEAU : Champ Date Contrôle Technique */}
            <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg border dark:border-gray-700">
              <label htmlFor="vehicle-technical" className="block text-sm font-medium mb-2">{t('technicalControlLabel')}</label>
              <input id="vehicle-technical" type="file" accept={ACCEPTED_DOC_TYPES.join(',')} required onChange={handleDocChange('technicalControlFile', setTechnicalControlFile)} {...fieldProps('technicalControlFile', 'vehicle-technical')} className={cn('w-full text-xs mb-3', errors.technicalControlFile && 'rounded ring-2 ring-destructive')} />
              {technicalControlFile && <p className="text-xs text-green-600 mb-2">✓ {technicalControlFile.name}</p>}
              <FieldError fieldId="vehicle-technical" message={errors.technicalControlFile} className="mb-2" />
              <div className="border-t dark:border-gray-700 pt-2 mt-2">
                <label htmlFor="vehicle-technical-expiry" className="block text-xs font-semibold text-primary mb-1">{t('expiryDateLabel')}</label>
                <input id="vehicle-technical-expiry" type="date" name="technicalControlExpiryDate" required min={todayDateStr} {...fieldProps('technicalControlExpiryDate', 'vehicle-technical-expiry')} className={fieldClass('technicalControlExpiryDate', 'w-full px-2 py-1 text-sm border rounded-md dark:bg-gray-700 dark:border-gray-600')} />
                <FieldError fieldId="vehicle-technical-expiry" message={errors.technicalControlExpiryDate} />
              </div>
            </div>

          </div>
        </div>

        <div className="border-t pt-6">
          <h3 className="text-lg font-medium mb-4">{t('imagesTitle')}</h3>
          <input id="vehicle-images" type="file" multiple accept={ACCEPTED_IMAGE_TYPES.join(',')} onChange={handleImageChange} disabled={imageFiles.length >= MAX_IMAGES} {...fieldProps('images', 'vehicle-images')} className="mb-4 w-full max-w-full text-sm" />
          <FieldError fieldId="vehicle-images" message={errors.images} className="mb-3" />
          {imagePreviews.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {imagePreviews.map((p, i) => (
                <div key={i} className="relative group w-full h-24">
                  <Image src={p} alt="" fill className="object-cover rounded-lg border shadow-sm" unoptimized />
                  <button type="button" onClick={() => removeImage(i)} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-7 h-7 flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100">×</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-primary/5 dark:bg-primary/20 p-4 rounded-lg border border-primary/20 dark:border-primary/30 mb-6">
          <div className="flex items-start space-x-3">
            <input
              id="insurance-check"
              type="checkbox"
              checked={insuranceConfirmed}
              onChange={(e) => { setInsuranceConfirmed(e.target.checked); clearError('insuranceConfirmed'); }}
              {...fieldProps('insuranceConfirmed', 'insurance-check')}
              className={cn('mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary', errors.insuranceConfirmed && 'ring-2 ring-destructive')}
              required
            />
            <label htmlFor="insurance-check" className="text-sm text-gray-700 dark:text-gray-300 leading-tight">
              {t('insuranceCheckLabel')}
            </label>
          </div>
          <FieldError fieldId="insurance-check" message={errors.insuranceConfirmed} />
        </div>

        <FormAlert message={formError} />

        <div className="pt-6">
          <button type="submit" disabled={isLoading} className="w-full bg-primary text-primary-foreground py-3 rounded-lg hover:bg-primary/90 disabled:opacity-50 transition-colors font-medium">
            {isLoading ? t('submittingAdd') : t('submitAdd')}
          </button>
        </div>
      </form>
    </div>
  );
}