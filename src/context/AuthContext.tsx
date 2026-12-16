'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { jwtDecode } from 'jwt-decode';
import { usePathname } from 'next/navigation'; // ✅ On a retiré useRouter d'ici
import { useTranslations } from 'next-intl';
import {
  ACCESS_TOKEN_KEY,
  AUTH_TOKENS_EVENT,
  clearTokens,
  ensureAccessToken,
  getAccessToken,
  getRefreshToken,
  refreshAccessToken,
  saveTokens,
} from '@/lib/authTokens';

interface DecodedToken {
  sub: string;
  userId: number;
  firstName?: string;
  role?: string;
  exp: number;
  iat: number;
}

interface User {
  id: number;
  sub: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phoneNumber?: string;
  role: 'USER' | 'ADMIN' | 'OWNER';
  companyName?: string;
  companyId?: number;
  // ✅ Bio publique affichée sur la page hôte publique (/hosts/{id})
  bio?: string;
  isIdentityVerified?: boolean;
  isDrivingLicenseVerified?: boolean;
  profilePictureUrl?: string;
  isSelfieVerified?: boolean;
  selfieUrl?: string;
  isPremium?: boolean;
  premiumEndDate?: string;
  identityDocumentUrl?: string;
  drivingLicenseUrl?: string;
  // Compte (serveur récent ; sinon déduits de role) : même modèle que l'app.
  isHost?: boolean;
  hostStatus?: 'NONE' | 'ONBOARDING' | 'ACTIVE';
  isStaff?: boolean;
  preferredMode?: 'RENTER' | 'HOST';
  accountType?: 'PERSONAL' | 'COMPANY';
  locale?: string;
  // Identité vérifiée par l'équipe, règle du serveur (User.canPublishVehicles / canBookVehicles) :
  // pièce d'identité + selfie pour mettre une voiture en ligne, pièce + permis + selfie pour réserver.
  canPublishVehicles?: boolean;
  canBookVehicles?: boolean;
  // Statut du dossier (VerificationStatus du serveur) et message de l'équipe (refus, demande).
  verificationStatus?: 'NOT_VERIFIED' | 'BASIC_VERIFIED' | 'DOCUMENTS_SUBMITTED' | 'VERIFICATION_IN_PROGRESS'
    | 'COMPLETE_VERIFIED' | 'ADDITIONAL_INFO_REQUIRED' | 'REJECTED';
  verificationNotes?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, refreshToken?: string | null) => void;
  logout: () => void;
  isLoading: boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  login: () => {},
  logout: () => {},
  isLoading: true,
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('auth.onboardingGate');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const pathname = usePathname();
  // ✅ On a supprimé la ligne "const router = useRouter();" qui ne servait plus

  // ✅ Mémoïsé (useCallback) : logout est exposé via le contexte et lu par refreshUser (voir plus
  // bas). Sans ça, sa référence changeait à chaque rendu de AuthProvider, ce qui rendait
  // refreshUser instable à son tour — voir le commentaire sur refreshUser pour le bug concret
  // que ça causait.
  const logout = useCallback(async () => {
    // ✅ Révoque le token côté serveur (voir POST /api/auth/logout) avant de nettoyer l'état
    // local — sans ça, un token volé/copié restait utilisable jusqu'à son expiration (24h)
    // même après un "logout". On ne bloque jamais le logout local sur cet appel : un échec
    // réseau ne doit pas empêcher l'utilisateur de se déconnecter de son côté.
    const currentToken = token || getAccessToken();
    const refreshToken = getRefreshToken();
    if (currentToken || refreshToken) {
      try {
        // Ferme aussi la session de cet appareil côté serveur (jeton de renouvellement compris).
        await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081'}/api/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {}),
          },
          body: JSON.stringify({ refreshToken }),
        });
      } catch (err) {
        console.error('Révocation du token échouée (déconnexion locale quand même effectuée)', err);
      }
    }

    clearTokens();
    setUser(null);
    setToken(null);
    console.log('Déconnexion effectuée - état nettoyé');
  }, [token]);

  const isTokenValid = (authToken: string): boolean => {
    try {
      const decodedToken: DecodedToken = jwtDecode(authToken);
      const currentTime = Date.now() / 1000;
      return decodedToken.exp > currentTime;
    } catch {
      return false;
    }
  };

  // ✅ Mémoïsé : ne dépend que de son paramètre authToken (setUser est stable par nature), donc
  // une référence figée une fois pour toutes ([]) est correcte ici et permet à refreshUser
  // (qui l'appelle) de rester stable lui aussi.
  const fetchUserProfile = useCallback(async (authToken: string) => {
    try {
      const decodedToken: DecodedToken = jwtDecode(authToken);

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081'}/api/users/me`, {
        headers: {
          'Authorization': `Bearer ${authToken}`,
        },
      });

      if (response.ok) {
        const profileData = await response.json();

        const identityVerified = profileData.identityVerified === true || profileData.isIdentityVerified === true;
        const licenseVerified = profileData.drivingLicenseVerified === true || profileData.isDrivingLicenseVerified === true;
        const selfieVerified = profileData.selfieVerified === true || profileData.isSelfieVerified === true;

        const userData: User = {
          id: profileData.id,
          sub: decodedToken.sub,
          firstName: profileData.firstName,
          lastName: profileData.lastName,
          email: profileData.email,
          phoneNumber: profileData.phoneNumber,
          role: profileData.role,
          companyName: profileData.companyName,
          companyId: profileData.companyId ?? profileData.companyForRegistrationId ?? undefined,
          bio: profileData.bio,
          isIdentityVerified: identityVerified,
          isDrivingLicenseVerified: licenseVerified,
          profilePictureUrl: profileData.profilePictureUrl,
          isSelfieVerified: selfieVerified,
          selfieUrl: profileData.selfieUrl,
          isPremium: profileData.isPremium === true || profileData.premium === true,
          premiumEndDate: profileData.premiumEndDate,
          identityDocumentUrl: profileData.identityDocumentUrl,
          drivingLicenseUrl: profileData.drivingLicenseUrl,
          isHost: profileData.isHost ?? profileData.role === 'OWNER',
          hostStatus: profileData.hostStatus,
          isStaff: profileData.isStaff ?? profileData.role === 'ADMIN',
          preferredMode: profileData.preferredMode ?? (profileData.role === 'OWNER' ? 'HOST' : 'RENTER'),
          accountType: profileData.accountType,
          locale: profileData.locale,
          // Serveur plus ancien (champs absents) : même règle, déduite des cases vérifiées.
          canPublishVehicles: typeof profileData.canPublishVehicles === 'boolean'
            ? profileData.canPublishVehicles
            : profileData.verificationStatus !== 'REJECTED'
              && (profileData.verificationStatus === 'COMPLETE_VERIFIED' || (identityVerified && selfieVerified)),
          canBookVehicles: typeof profileData.canBookVehicles === 'boolean'
            ? profileData.canBookVehicles
            : profileData.verificationStatus !== 'REJECTED'
              && (profileData.verificationStatus === 'COMPLETE_VERIFIED' || (identityVerified && licenseVerified && selfieVerified)),
          verificationStatus: profileData.verificationStatus ?? undefined,
          verificationNotes: profileData.verificationNotes ?? undefined,
        };

        setUser(userData);
      } else {
        setUser({
          id: decodedToken.userId,
          sub: decodedToken.sub,
          firstName: decodedToken.firstName,
          role: (decodedToken.role as User['role']) || 'USER',
        });
      }
    } catch {
      setUser(null);
    }
  }, []);

  // Renvoie l'identifiant du paiement d'inscription à régler, ou null s'il n'y en a pas.
  const fetchPendingOnboardingPayment = async (authToken: string): Promise<string | null> => {
    if (pathname && pathname.startsWith('/payment')) return null;

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081'}/api/payments/check-pending-onboarding`, {
        headers: { 'Authorization': `Bearer ${authToken}` },
      });
      if (response.ok) {
        const data = await response.json();

        if (data.requiresPayment) return data.paymentId;
      }
    } catch {
      console.warn('⚠️ Erreur vérification onboarding');
    }

    return null;
  };

  const applyOnboardingCheck = (paymentId: string | null): boolean => {
    if (paymentId) {
      setIsRedirecting(true);
      window.location.href = `/payment?paymentId=${paymentId}`;
      return true;
    }
    setIsRedirecting(false);
    return false;
  };

  const initializeAuth = async (tokenToUse?: string) => {
    try {
      let currentToken = tokenToUse || getAccessToken();
      // Jeton d'accès expiré mais session encore ouverte : on renouvelle au lieu de déconnecter.
      if (currentToken && !isTokenValid(currentToken) && getRefreshToken()) {
        currentToken = (await refreshAccessToken()) ?? currentToken;
      }
      if (currentToken) {
        if (isTokenValid(currentToken)) {
          setToken(currentToken);
          // ⚡ fetchPendingOnboardingPayment et fetchUserProfile ne dépendent tous les deux que de
          // currentToken (déjà connu ici) : on les lance en parallèle au lieu de les enchaîner
          // en séquence, ce qui évite un aller-retour réseau supplémentaire à chaque chargement
          // de page pour un utilisateur connecté. Les deux fonctions catchent déjà leurs erreurs
          // en interne (elles ne rejettent jamais), donc Promise.all ne risque pas de masquer un
          // échec de l'une à cause de l'autre. Si une redirection paiement est requise,
          // fetchUserProfile se sera quand même exécuté (son résultat, un setUser bénin, est sans
          // conséquence puisqu'on navigue immédiatement vers /payment juste après).
          const [pendingPaymentId] = await Promise.all([
            fetchPendingOnboardingPayment(currentToken),
            fetchUserProfile(currentToken),
          ]);
          if (applyOnboardingCheck(pendingPaymentId)) return;
        } else {
          logout();
        }
      }
    } catch {
      logout();
    } finally {
      setIsLoading(false);
    }
  };

  // ✅ Mémoïsé : refreshUser est exposé via le contexte et utilisé dans des tableaux de
  // dépendances de useEffect ailleurs (ex: la page de callback de paiement). Sans ça, sa
  // référence changeait à CHAQUE rendu de AuthProvider — y compris ceux déclenchés par son
  // propre appel à fetchUserProfile (qui fait setUser) — ce qui rebouclait l'effet appelant et
  // renvoyait plusieurs fois la confirmation de paiement (bug des notifications en double).
  const refreshUser = useCallback(async () => {
    const storedToken = getAccessToken();
    if (!storedToken) return;
    const usable = isTokenValid(storedToken) ? storedToken : await ensureAccessToken();
    if (usable) {
      await fetchUserProfile(usable);
    } else {
      logout();
    }
  }, [fetchUserProfile, logout]);

  // Jetons renouvelés ailleurs (requête expirée, autre onglet, « déconnecter les autres ») :
  // l'état suit, et les connexions temps réel repartent avec le nouveau jeton.
  useEffect(() => {
    const sync = () => {
      const latest = getAccessToken();
      setToken((current) => (latest && latest !== current ? latest : current));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === ACCESS_TOKEN_KEY) sync();
    };
    window.addEventListener(AUTH_TOKENS_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AUTH_TOKENS_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // 1️⃣ Premier chargement de l'application
  useEffect(() => {
    // Exception assumée à set-state-in-effect : le token vit dans localStorage, donc il ne peut
    // être lu qu'après l'hydratation, et isLoading doit passer à false même sans token. Cet effet
    // de démarrage, exécuté une seule fois, est le bon endroit pour le faire.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    initializeAuth();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2️⃣ Bouclier dynamique : s'active à chaque changement de page
  useEffect(() => {
    if (token && !isLoading) {
      fetchPendingOnboardingPayment(token).then(applyOnboardingCheck);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, token]);

  /** Après connexion : jeton d'accès et, s'il est fourni, jeton de renouvellement (60 jours). */
  const login = async (newToken: string, refreshToken?: string | null) => {
    if (typeof window !== 'undefined') {
      saveTokens(newToken, refreshToken);
    }
    setToken(newToken);
    await initializeAuth(newToken);
  };

  if (isRedirecting) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t('title')}</h2>
          <p className="text-gray-500">{t('description')}</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isLoading, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  return useContext(AuthContext);
};