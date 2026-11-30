// src/app/types/vehicle.ts

export interface VehicleImage {
  id: number;
  url: string;
}

export interface Commune {
  id: number;
  name: string;
  province: {
    id: number;
    name: string;
  };
}

export interface Vehicle {
  id: number;
  make: string;
  model: string;
  manufacturingYear: number;
  ratePerDay: number;
  images: VehicleImage[];

  // ✅ NOUVEAU : Champ imageUrl optionnel (fallback depuis certains endpoints)
  imageUrl?: string;

  // ==========================================
  // ✅ STATUTS SÉPARÉS
  // ==========================================
  // 1. Validation de l'admin (axe administratif)
  status?: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

  // 2. Visibilité choisie par le propriétaire (axe opérationnel)
  isActive?: boolean;
  active?: boolean; // ✅ Pour gérer la façon dont Java (Jackson) envoie le JSON
  // ==========================================

  // ==========================================
  // ✅ SYSTÈME DE BOOST / MISE EN VEDETTE
  // ==========================================
  isBoosted?: boolean;    // ✅ NOUVEAU : true si le véhicule est actuellement boosté
  boostEndDate?: string;  // ✅ NOUVEAU : date/heure de fin du boost (ISO string)
  isOwnerPremium?: boolean; // ✅ NOUVEAU : true si le propriétaire a un abonnement Premium actif
  // ==========================================

  // SYSTÈME DE LOCALISATION STRUCTURÉ AMÉLIORÉ
  province?: {
    id: number;
    name: string;
  };
  commune?: Commune;
  address?: string;
  locationGps?: string;

  // Champs optionnels
  mileage?: number;
  fuelType?: string;
  transmission?: string;
  type?: string;
  equipment?: string;
  seats?: number;
  ratePerWeek?: number;
  description?: string;
  companyName?: string;
  isAvailable?: boolean;

  // ✅ Pour lier vers la page hôte publique (jamais d'email/téléphone ici)
  ownerId?: number;
  ownerFirstName?: string;
  ownerLastInitial?: string;
  ownerProfilePictureUrl?: string;

  // ✅ CHAMP POUR LE CHAUFFEUR (sans le prix)
  supportsDriver?: boolean;
  /** Réservation instantanée (sinon : sur demande, réponse du propriétaire sous 24 h). */
  instantBook?: boolean;

  // ==========================================
  // ✅ DOCUMENTS LÉGAUX ET DATES D'EXPIRATION
  // ==========================================
  // Les documents eux-mêmes (carte rose, assurance, contrôle technique) ne sont jamais
  // envoyés au client — seule leur présence l'est. Consultation via
  // openProtectedVehicleDocument(vehicleId, docType) → GET /api/vehicles/{id}/document/{docType}.
  hasRegistrationDocument?: boolean;
  hasInsuranceDocument?: boolean;
  hasTechnicalControlDocument?: boolean;
  insuranceExpiryDate?: string | Date;
  technicalControlExpiryDate?: string | Date;
  // ==========================================
}