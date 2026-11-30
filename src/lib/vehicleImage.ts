/**
 * Image neutre quand un véhicule n'a pas (encore) de photo, ou quand sa photo ne charge pas.
 *
 * Avant : une photo de voiture au hasard d'Unsplash Source. Le service est arrêté (erreur 503) :
 * image cassée, page qui ne finit pas de charger, et les gestionnaires d'erreur relançaient une
 * nouvelle image au hasard à chaque échec (boucle sans fin). Et même quand il marchait, il montrait
 * une autre voiture que celle de l'annonce.
 */
export const VEHICLE_PLACEHOLDER = '/assets/images/vehicle-placeholder.svg';

/** À appeler dans onError d'une image : bascule une seule fois sur l'image neutre, sans boucle. */
export function showVehiclePlaceholder(image: HTMLImageElement) {
  if (!image.src.endsWith(VEHICLE_PLACEHOLDER)) {
    image.src = VEHICLE_PLACEHOLDER;
  }
}
