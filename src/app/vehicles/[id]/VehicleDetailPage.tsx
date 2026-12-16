'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Calendar, MapPin, Fuel, Settings, Users, Car, Building2, CheckCircle, XCircle, User, MessageCircle, Zap, Clock, Expand } from 'lucide-react';
import toast from 'react-hot-toast';
import { Vehicle } from '@/types/vehicle';
import { useAuth } from '@/context/AuthContext';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import type { VehicleRatingSummary } from '@/types/review';
import VehicleReviews, { StarRating } from '@/app/components/reviews/VehicleReviews';
import { Badge, Button } from '@/app/components/ui';
import { formatNumber } from '@/lib/formatNumber';
import { messagingApi } from '@/lib/messaging';
import ReportButton from '@/app/components/ReportButton';
import IdentityVerificationNotice from '@/app/components/IdentityVerificationNotice';
import ImageLightbox from '@/app/components/ImageLightbox';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { VEHICLE_PLACEHOLDER, showVehiclePlaceholder } from '@/lib/vehicleImage';

async function getVehicleDetails(id: string): Promise<Vehicle> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081'}/api/vehicles/${id}`, {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('NOT_FOUND');
  return await response.json();
}

interface VehicleDetailPageProps {
  // Véhicule déjà récupéré côté serveur (page.tsx), réutilisé pour le rendu
  // initial afin d'éviter un aller-retour réseau redondant + le flash de
  // chargement. `null`/`undefined` si le fetch serveur a échoué (404, etc.) —
  // dans ce cas on retombe sur le fetch client existant ci-dessous.
  initialVehicle?: Vehicle | null;
  vehicleId?: string;
}

export default function VehicleDetailPage({ initialVehicle = null, vehicleId: vehicleIdProp }: VehicleDetailPageProps = {}) {
  const t = useTranslations('vehicles.detail');
  const tReviews = useTranslations('vehicles.reviews');
  const tToast = useTranslations('toast.errors');
  const [contacting, setContacting] = useState(false);
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const vehicleId = vehicleIdProp ?? (params.id as string);
  const { user } = useAuth();
  const [vehicle, setVehicle] = useState<Vehicle | null>(initialVehicle);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(!initialVehicle);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  // Visionneuse plein écran des photos (clic sur la photo ou sur « Agrandir »).
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const closeLightbox = useCallback(() => setLightboxOpen(false), []);

  // 🛡️ NOUVEL ÉTAT POUR L'ALERTE PERMIS DE CONDUIRE
  const [showVerificationAlert, setShowVerificationAlert] = useState(false);

  const [ratingSummary, setRatingSummary] = useState<VehicleRatingSummary | null>(null);

  useEffect(() => {
    if (initialVehicle) {
      // Le serveur (page.tsx) a déjà fourni le véhicule : on évite de le
      // re-fetcher, mais on charge quand même le résumé des avis côté client.
      apiClient.get(`/api/vehicles/${vehicleId}/reviews/summary`)
        .then(setRatingSummary)
        .catch(() => {});
      return;
    }

    // Filet de sécurité : si le fetch serveur a échoué (ex: 404, réseau), on
    // retente ici côté client comme avant.
    const fetchData = async () => {
      try {
        const data = await getVehicleDetails(vehicleId);
        setVehicle(data);
        setCurrentImageIndex(0);

        apiClient.get(`/api/vehicles/${vehicleId}/reviews/summary`)
          .then(setRatingSummary)
          .catch(() => {});
      } catch (err: unknown) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          setError(t('notFoundError'));
        } else {
          setError(err instanceof Error ? err.message : t('genericError'));
        }
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicleId]);

  // Affiche le formulaire si connecté ET identité vérifiée pour réserver
  const handleBookingClick = useCallback(() => {
    if (!user) {
      router.push(`/login?redirect=/vehicles/${vehicle?.id}`);
      return;
    }

    // 🛡️ LE GARDIEN : même règle que le serveur (pièce d'identité, permis et selfie vérifiés,
    // User.canBookVehicles), et même message que la page de réservation et l'app.
    if (user.canBookVehicles === false) {
      setShowVerificationAlert(true);
      return;
    }

    router.push(`/bookings/create?vehicleId=${vehicle?.id}`);
  }, [user, router, vehicle?.id]);

  const galleryImages = vehicle?.images;

  const goToPreviousImage = useCallback(() => {
    if (!galleryImages || galleryImages.length <= 1) return;
    setCurrentImageIndex((prev) =>
      prev === 0 ? galleryImages.length - 1 : prev - 1
    );
  }, [galleryImages]);

  const goToNextImage = useCallback(() => {
    if (!galleryImages || galleryImages.length <= 1) return;
    setCurrentImageIndex((prev) =>
      prev === galleryImages.length - 1 ? 0 : prev + 1
    );
  }, [galleryImages]);

  // Swipe tactile sur la galerie principale (mobile) — même seuil/logique que HeroSection.
  const [touchStart, setTouchStart] = useState(0);
  const [touchEnd, setTouchEnd] = useState(0);
  const handleTouchStart = (e: React.TouchEvent) => setTouchStart(e.targetTouches[0].clientX);
  const handleTouchMove = (e: React.TouchEvent) => setTouchEnd(e.targetTouches[0].clientX);
  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    if (distance > 50) goToNextImage();
    else if (distance < -50) goToPreviousImage();
    setTouchStart(0);
    setTouchEnd(0);
  };

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // Visionneuse ouverte : c'est elle qui gère les flèches (sinon on avancerait de deux photos).
      if (lightboxOpen) return;
      if (!vehicle?.images || vehicle.images.length <= 1) return;

      if (e.key === 'ArrowLeft') {
        goToPreviousImage();
      } else if (e.key === 'ArrowRight') {
        goToNextImage();
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [vehicle?.images, goToPreviousImage, goToNextImage, lightboxOpen]);

  // Fonction pour obtenir l'affichage de la localisation - MODIFIÉE
  const getLocationDisplay = (vehicle: Vehicle): string => {
    const parts: string[] = [];

    if (vehicle.address && vehicle.address.trim() !== '') {
      parts.push(vehicle.address);
    }

    // Sur la page détail, on affiche toute la hiérarchie : quartier, commune, province.
    if (vehicle.commune) {
      parts.push(vehicle.commune.name);
      parts.push(vehicle.commune.province.name);
    } else if (vehicle.province) {
      parts.push(vehicle.province.name);
    }

    // Utilise un Set pour retirer les doublons (ex: si l'adresse contient la ville)
    const uniqueParts = [...new Set(parts)];

    if (uniqueParts.length > 0) {
      return uniqueParts.join(', ');
    }

    return t('locationUnavailable');
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center space-x-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <p className="text-muted-foreground font-medium">{t('loading')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg p-6 max-w-md">
          <div className="flex items-center justify-center w-12 h-12 mx-auto mb-4 bg-red-100 dark:bg-red-900 rounded-full">
            <svg className="w-6 h-6 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-red-800 dark:text-red-200 mb-2">{t('errorTitle')}</h3>
          <p className="text-red-600 dark:text-red-400">{error}</p>
        </div>
      </div>
    );
  }

  if (!vehicle) return null;

  // Gérer les images avec fallback
  const availableImages = vehicle.images && vehicle.images.length > 0
    ? vehicle.images
    : [{ id: 0, url: VEHICLE_PLACEHOLDER }];

  const currentImage = availableImages[currentImageIndex];
  const hasMultipleImages = availableImages.length > 1;
  // Pas de visionneuse pour l'image neutre affichée quand l'annonce n'a aucune photo.
  const hasRealImages = (vehicle.images?.length ?? 0) > 0;
  const locationDisplay = getLocationDisplay(vehicle);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <button
            onClick={() => router.back()}
            className="inline-flex items-center text-primary hover:text-primary/80 font-medium transition-colors group"
          >
            <ChevronLeft className="w-5 h-5 mr-2 group-hover:-translate-x-1 transition-transform" />
            {t('back')}
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Image Gallery and Main Information */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          {/* Image Gallery */}
          <div className="lg:col-span-2">
            <div
              className="relative rounded-2xl overflow-hidden shadow-2xl group bg-muted"
              style={{ aspectRatio: '16/9' }}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              <Image
                src={currentImage.url}
                alt={`${vehicle.make} ${vehicle.model}`}
                fill
                priority={currentImageIndex === 0}
                sizes="(max-width: 1024px) 100vw, 800px"
                className="object-cover transition-transform duration-300"
                onError={(e) => showVehiclePlaceholder(e.currentTarget)}
              />

              <div className="absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-transparent"></div>

              {hasRealImages && (
                // Toute la photo ouvre la visionneuse, comme sur Airbnb ou Turo. Pour le clavier et
                // les lecteurs d'écran, c'est le bouton « Agrandir » (en haut à droite) qui porte l'action.
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute inset-0 cursor-zoom-in"
                />
              )}

              {hasMultipleImages && (
                <>
                  <button
                    onClick={goToPreviousImage}
                    className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-black/20 hover:bg-black/40 backdrop-blur-sm rounded-full flex items-center justify-center text-white opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all duration-300"
                    aria-label={t('prevImageAria')}
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>

                  <button
                    onClick={goToNextImage}
                    className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-black/20 hover:bg-black/40 backdrop-blur-sm rounded-full flex items-center justify-center text-white opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all duration-300"
                    aria-label={t('nextImageAria')}
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>

                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center">
                    {availableImages.map((_, index) => (
                      <button
                        key={index}
                        onClick={() => setCurrentImageIndex(index)}
                        aria-label={t('imageAria', { index: index + 1 })}
                        aria-current={index === currentImageIndex}
                        className="p-2 flex items-center justify-center"
                      >
                        <span
                          className={`block h-2 rounded-full transition-all duration-300 ${
                            index === currentImageIndex
                              ? 'bg-white w-6'
                              : 'bg-white/50 w-2'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Image Counter */}
              {hasMultipleImages && (
                <div className="absolute top-6 left-6 bg-black/60 text-white px-3 py-2 rounded-lg backdrop-blur-sm">
                  <span className="text-sm">
                    {currentImageIndex + 1} / {availableImages.length}
                  </span>
                </div>
              )}

              {hasRealImages && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label={t('gallery.open', { current: currentImageIndex + 1, total: availableImages.length })}
                  className="absolute top-6 right-6 inline-flex items-center gap-2 rounded-lg bg-black/60 px-3 py-2 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Expand className="h-4 w-4" aria-hidden="true" />
                  {t('gallery.expand')}
                </button>
              )}
            </div>

            {/* Thumbnails */}
            {hasMultipleImages && (
              <div className="mt-6">
                <h4 className="text-sm font-medium text-foreground mb-3">
                  {t('photosCount', { count: availableImages.length })}
                </h4>
                <div className="grid grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-3">
                  {availableImages.map((image, index) => (
                    <button
                      key={image.id || index}
                      onClick={() => setCurrentImageIndex(index)}
                      className={`rounded-lg overflow-hidden border-2 transition-all hover:shadow-md transform hover:-translate-y-1 ${
                        index === currentImageIndex
                          ? 'border-primary ring-2 ring-primary/20 shadow-lg'
                          : 'border-border hover:border-primary'
                      }`}
                    >
                      <div className="relative h-16 w-full bg-muted">
                        <Image
                          src={image.url}
                          alt=""
                          fill
                          sizes="120px"
                          className="object-cover"
                        />
                      </div>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {t('useArrowKeys')}
                </p>
              </div>
            )}
          </div>

          {/* Main Information Sidebar */}
          <div className="space-y-6">
            {/* Titre et statut */}
            <div className="bg-card rounded-xl p-6 shadow-lg border border-border">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
                    {vehicle.make} {vehicle.model}
                  </h1>
                  {ratingSummary && ratingSummary.reviewCount > 0 && (
                    <div className="flex items-center gap-2 mt-1">
                      <StarRating value={ratingSummary.averageRating} size={16} />
                      <span className="text-sm font-medium text-foreground">
                        {ratingSummary.averageRating.toFixed(1)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {tReviews('reviewCount', { count: ratingSummary.reviewCount })}
                      </span>
                    </div>
                  )}
                </div>
                {vehicle.isAvailable !== undefined && (
                  <Badge variant={vehicle.isAvailable ? 'success' : 'destructive'} className="text-small px-3 py-2">
                    {vehicle.isAvailable ? (
                      <CheckCircle className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    {vehicle.isAvailable ? t('available') : t('unavailable')}
                  </Badge>
                )}
              </div>

              {/* Entreprise */}
              {vehicle.companyName && (
                <div className="flex items-center text-primary mb-4 bg-primary/10 px-4 py-3 rounded-lg">
                  <Building2 className="w-5 h-5 mr-3 flex-shrink-0" />
                  <div>
                    <p className="font-semibold">{t('offeredBy')}</p>
                    <p className="text-lg">{vehicle.companyName}</p>
                  </div>
                </div>
              )}

              {/* Loué par (lien vers le profil hôte public) */}
              {vehicle.ownerId && (
                <Link
                  href={`/hosts/${vehicle.ownerId}`}
                  className="flex items-center text-foreground mb-4 bg-muted hover:bg-muted/70 px-4 py-3 rounded-lg transition-colors group"
                >
                  <div className="w-10 h-10 rounded-full overflow-hidden bg-muted flex items-center justify-center flex-shrink-0 mr-3">
                    {vehicle.ownerProfilePictureUrl ? (
                      <Image
                        src={vehicle.ownerProfilePictureUrl}
                        alt=""
                        width={40}
                        height={40}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-muted-foreground">{t('rentedBy')}</p>
                    <p className="font-semibold text-primary group-hover:underline truncate">
                      {vehicle.ownerFirstName} {vehicle.ownerLastInitial}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:translate-x-1 transition-transform flex-shrink-0" />
                </Link>
              )}

              {/* Informations de base */}
              <div className="grid grid-cols-1 gap-4">
                <div className="flex items-center text-muted-foreground">
                  <Calendar className="w-5 h-5 mr-3" />
                  <div>
                    <span className="font-medium">{t('yearLabel')}</span>
                    <span className="ml-2">{vehicle.manufacturingYear}</span>
                  </div>
                </div>

                <div className="flex items-center text-muted-foreground">
                  <MapPin className="w-5 h-5 mr-3" />
                  <div>
                    <span className="font-medium">{t('locationLabel')}</span>
                    <span className="ml-2">{locationDisplay}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tarification */}
            <div className="bg-card rounded-xl p-6 shadow-lg border border-border">
              <h3 className="text-lg font-semibold text-foreground mb-4">{t('pricingTitle')}</h3>

              <div className="space-y-2">
                <div className="flex justify-between items-center py-3 border-b border-border">
                  <span className="text-muted-foreground font-medium">{t('priceDayLabel')}</span>
                  <span className="text-2xl font-bold text-primary">
                    {formatNumber(vehicle.ratePerDay)} FBu
                  </span>
                </div>
                {vehicle.ratePerWeek && (
                  <div className="flex justify-between items-center py-3">
                    <span className="text-muted-foreground font-medium">{t('priceWeekLabel')}</span>
                    <span className="text-xl font-semibold text-green-600 dark:text-green-400">
                      {formatNumber(vehicle.ratePerWeek)} FBu
                    </span>
                  </div>
                )}
              </div>

              {/* 🛡️ IDENTITÉ À FAIRE VÉRIFIER AVANT DE RÉSERVER (mène aux documents demandés du profil) */}
              {showVerificationAlert && (
                <IdentityVerificationNotice purpose="book" className="mb-4 animate-fade-in-up" />
              )}

              {/* Réservation instantanée ou sur demande (le propriétaire répond sous 24 h). */}
              <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
                {vehicle.instantBook === false
                  ? <><Clock className="w-4 h-4 mt-0.5 shrink-0 text-accent" />{t('requestToBook')}</>
                  : <><Zap className="w-4 h-4 mt-0.5 shrink-0 text-primary" />{t('instantBook')}</>}
              </p>

              {/* Boutons d'action */}
              <div className="mt-6 space-y-3">
                <Button
                  onClick={handleBookingClick}
                  disabled={vehicle.isAvailable === false}
                  size="lg"
                  className="w-full text-body font-semibold shadow-lg hover:shadow-xl hover:-translate-y-0.5"
                >
                  {vehicle.isAvailable === false ? t('unavailableButton') : t('bookButton')}
                </Button>

                {/* Question au propriétaire avant de réserver (coordonnées masquées jusqu'à la confirmation). */}
                {vehicle.ownerId !== user?.id && (
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={contacting}
                    onClick={async () => {
                      if (!user) {
                        router.push(`/login?redirect=${encodeURIComponent(`/vehicles/${vehicle.id}`)}`);
                        return;
                      }
                      setContacting(true);
                      try {
                        const conversation = await messagingApi.startInquiry(vehicle.id);
                        router.push(`/messages?conversation=${conversation.id}`);
                      } catch (error) {
                        toast.error(apiErrorText(error, tToast, t('contactOwnerError')));
                        setContacting(false);
                      }
                    }}
                    className="w-full"
                  >
                    <MessageCircle className="h-4 w-4" />
                    {t('contactOwner')}
                  </Button>
                )}

                <Button variant="outline" size="lg" onClick={() => router.push('/')} className="w-full">
                  {t('seeOtherVehicles')}
                </Button>
                {vehicle.ownerId !== user?.id && (
                  <div className="text-center pt-1">
                    <ReportButton targetType="VEHICLE" targetId={vehicle.id} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Spécifications détaillées */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Spécifications techniques */}
          <div className="bg-card rounded-xl p-4 sm:p-6 shadow-lg border border-border">
            <h3 className="text-xl font-semibold text-foreground mb-6 flex items-center">
              <Car className="w-6 h-6 mr-3 shrink-0 text-primary" />
              {t('specsTitle')}
            </h3>

            {/* Une seule colonne sous 360px : à deux, "Automatique" se coupait en plein mot. */}
            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-6">
              {[
                {
                  icon: <Car className="w-5 h-5" />,
                  label: t('mileageLabel'),
                  value: vehicle.mileage ? `${formatNumber(vehicle.mileage)} km` : t('mileageUnspecified'),
                  condition: true
                },
                {
                  icon: <Fuel className="w-5 h-5" />,
                  label: t('fuelLabel'),
                  value: vehicle.fuelType || t('fuelUnspecified'),
                  condition: true
                },
                {
                  icon: <Settings className="w-5 h-5" />,
                  label: t('transmissionLabel'),
                  value: vehicle.transmission || t('transmissionUnspecified'),
                  condition: true
                },
                {
                  icon: <Users className="w-5 h-5" />,
                  label: t('seatsLabel'),
                  value: vehicle.seats ? `${vehicle.seats} ${t('seatsUnit')}` : t('seatsUnspecified'),
                  condition: true
                },
                {
                  icon: <User className="w-5 h-5" />,
                  label: t('driverLabel'),
                  value: vehicle.supportsDriver ? t('driverIncluded') : t('driverNotIncluded'),
                  condition: true
                }
              ].map((spec, index) => (
                <div key={index} className="bg-muted rounded-lg p-3 sm:p-4">
                  <div className="flex items-center text-muted-foreground mb-2">
                    <span className="shrink-0">{spec.icon}</span>
                    <span className="ml-2 min-w-0 text-sm font-medium">{spec.label}</span>
                  </div>
                  <div className="text-base sm:text-lg font-semibold text-foreground">
                    {spec.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Description et équipements */}
          <div className="space-y-6">
            {vehicle.description && (
              <div className="bg-card rounded-xl p-6 shadow-lg border border-border">
                <h3 className="text-xl font-semibold text-foreground mb-4">{t('descriptionTitle')}</h3>
                <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                  {vehicle.description}
                </p>
              </div>
            )}

            {vehicle.equipment && (
              <div className="bg-card rounded-xl p-6 shadow-lg border border-border">
                <h3 className="text-xl font-semibold text-foreground mb-4">{t('equipmentTitle')}</h3>
                <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                  {vehicle.equipment}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Informations complémentaires */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-card rounded-xl p-6 shadow-lg border border-border">
            <h3 className="text-lg font-semibold text-foreground mb-4">{t('servicesTitle')}</h3>
            <div className="space-y-3 text-sm text-muted-foreground">
              {[
                t('service1'),
                t('service2'),
                t('service4')
              ].map((info, index) => (
                <div key={index} className="flex items-center">
                  <CheckCircle className="w-4 h-4 mr-3 text-green-500 dark:text-green-400 flex-shrink-0" />
                  <span>{info}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-card rounded-xl p-6 shadow-lg border border-border">
            <h3 className="text-lg font-semibold text-foreground mb-4">{t('importantInfoTitle')}</h3>
            <div className="space-y-3 text-sm text-muted-foreground">
              <div className="flex items-start">
                <svg className="w-4 h-4 mr-3 mt-0.5 text-primary flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{t('info1')}</span>
              </div>
              <div className="flex items-start">
                <svg className="w-4 h-4 mr-3 mt-0.5 text-primary flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{t('info2')}</span>
              </div>
              <div className="flex items-start">
                <svg className="w-4 h-4 mr-3 mt-0.5 text-primary flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{t('info3')}</span>
              </div>
            </div>
          </div>
        </div>

        <VehicleReviews vehicleId={vehicle.id} />
      </div>

      {lightboxOpen && hasRealImages && (
        <ImageLightbox
          images={vehicle.images}
          index={currentImageIndex}
          onIndexChange={setCurrentImageIndex}
          onClose={closeLightbox}
          title={`${vehicle.make} ${vehicle.model}`}
        />
      )}
    </div>
  );
}
