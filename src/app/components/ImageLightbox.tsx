'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image, { getImageProps } from 'next/image';
import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight, Loader2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useOnChange } from '@/hooks/useOnChange';
import { showVehiclePlaceholder } from '@/lib/vehicleImage';

export interface LightboxImage {
  id?: number;
  url: string;
}

interface ImageLightboxProps {
  images: LightboxImage[];
  /** Photo affichée. Contrôlée par la page : en refermant, sa galerie reste sur la dernière photo vue. */
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Nom du véhicule : nom de la fenêtre et texte alternatif des photos. */
  title: string;
}

type View = { scale: number; x: number; y: number };
type Point = { x: number; y: number };

type Gesture =
  | {
      kind: 'press';
      pointerId: number;
      startX: number;
      startY: number;
      onImage: boolean;
      startView: View;
      mode: 'none' | 'swipe' | 'dismiss' | 'pan';
    }
  | { kind: 'pinch'; startDistance: number; startMidX: number; startMidY: number; startView: View };

const IDENTITY: View = { scale: 1, x: 0, y: 0 };
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
/** En dessous, c'est un toucher ; au-delà, un glissement. */
const TAP_SLOP = 8;
const SWIPE_DISTANCE = 60;
const DISMISS_DISTANCE = 110;
const DOUBLE_TAP_DELAY = 300;
const HISTORY_KEY = 'budaxPhotoViewer';
const FOCUSABLE = 'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

const controlClass =
  'flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';
const arrowClass =
  'absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-12 sm:w-12';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Photo optimisée à la largeur de l'écran (WebP/AVIF) plutôt que l'original, souvent lourd sur mobile. */
function optimizedPhoto(url: string): { src: string; srcSet?: string } {
  const { props } = getImageProps({ src: url, alt: '', fill: true, sizes: '100vw', quality: 90 });
  return { src: props.src, srcSet: props.srcSet };
}

/**
 * Visionneuse plein écran des photos d'un véhicule, sur le modèle des galeries d'Airbnb, Turo ou
 * PhotoSwipe : fond flouté qui laisse deviner la page, photo entière (jamais recadrée), compteur,
 * flèches, vignettes, clavier (← → Échap), glisser pour changer de photo ou vers le bas pour fermer,
 * clic / double toucher / pincement / Ctrl + molette pour zoomer.
 *
 * Fermeture : la croix, un clic ou un toucher EN DEHORS de la photo, Échap, ou le bouton « retour »
 * du téléphone — une entrée d'historique est ajoutée à l'ouverture pour que « retour » ferme la
 * visionneuse au lieu de quitter l'annonce.
 *
 * Accessibilité (motif « dialog » du W3C) : dialogue modal nommé, focus sur « Fermer » à
 * l'ouverture, Tab bouclé dans la visionneuse, focus rendu au bouton d'ouverture à la fermeture,
 * position annoncée (« Photo 2 sur 5 »).
 */
export default function ImageLightbox({ images, index, onIndexChange, onClose, title }: ImageLightboxProps) {
  const t = useTranslations('vehicles.detail');

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const mountedRef = useRef(false);
  const historyEntryRef = useRef(false);
  const pointersRef = useRef(new Map<number, Point>());
  const gestureRef = useRef<Gesture | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const closeOnClickRef = useRef(false);

  const [view, setView] = useState<View>(IDENTITY);
  const [drag, setDrag] = useState<Point>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const total = images.length;
  const hasMany = total > 1;
  const zoomed = view.scale > 1.01;
  const image = images[index] ?? images[0];

  // Nouvelle photo : on repart sans zoom ni décalage.
  useOnChange(index, () => {
    setView(IDENTITY);
    setDrag({ x: 0, y: 0 });
    setLoaded(false);
  });

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  /** Garde la photo zoomée dans le cadre : jamais de bande vide entre son bord et celui de l'écran. */
  const clampView = useCallback((next: View): View => {
    const stage = stageRef.current;
    const img = imageRef.current;
    const scale = Math.min(MAX_SCALE, Math.max(1, next.scale));
    if (!stage || !img || scale === 1) return IDENTITY;
    const maxX = Math.max(0, (img.offsetWidth * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * scale - stage.clientHeight) / 2);
    return {
      scale,
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  }, []);

  /** Zoome à `scale` en gardant immobile le point de la photo situé sous (clientX, clientY). */
  const zoomTo = useCallback(
    (from: View, scale: number, clientX: number, clientY: number): View => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return from;
      const px = clientX - (rect.left + rect.width / 2);
      const py = clientY - (rect.top + rect.height / 2);
      const k = Math.min(MAX_SCALE, Math.max(1, scale)) / from.scale;
      return clampView({ scale: from.scale * k, x: px - k * (px - from.x), y: py - k * (py - from.y) });
    },
    [clampView]
  );

  const toggleZoom = (clientX?: number, clientY?: number) => {
    if (zoomed) {
      setView(IDENTITY);
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    setView(zoomTo(view, DOUBLE_TAP_SCALE, clientX ?? rect.left + rect.width / 2, clientY ?? rect.top + rect.height / 2));
  };

  const go = useCallback(
    (step: number) => {
      if (total > 1) onIndexChange((index + step + total) % total);
    },
    [index, total, onIndexChange]
  );

  const requestClose = useCallback(() => {
    if (!historyEntryRef.current) {
      onCloseRef.current();
      return;
    }
    // On retire l'entrée d'historique ajoutée à l'ouverture ; le « popstate » qui suit ferme.
    historyEntryRef.current = false;
    window.history.back();
    window.setTimeout(() => {
      if (mountedRef.current) onCloseRef.current(); // filet de sécurité si « popstate » n'arrive pas
    }, 500);
  }, []);

  // Ouverture : page figée derrière, focus sur « Fermer », « retour » du téléphone = fermer.
  useEffect(() => {
    mountedRef.current = true;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const { body, documentElement } = document;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - documentElement.clientWidth;
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`; // pas de saut de la page
    closeRef.current?.focus();

    // Pas de deuxième entrée si on est déjà dessus (double montage en développement, page rechargée).
    if (!window.history.state?.[HISTORY_KEY]) {
      window.history.pushState({ ...window.history.state, [HISTORY_KEY]: true }, '');
    }
    historyEntryRef.current = true;
    const onPopState = () => {
      historyEntryRef.current = false;
      onCloseRef.current();
    };
    window.addEventListener('popstate', onPopState);

    return () => {
      mountedRef.current = false;
      window.removeEventListener('popstate', onPopState);
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  // Clavier : Échap, flèches, et Tab qui reste dans la visionneuse.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (!hasMany) return;
        e.preventDefault();
        go(e.key === 'ArrowLeft' ? -1 : 1);
      } else if (e.key === 'Tab') {
        const root = rootRef.current;
        const nodes = Array.from(root?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
          (node) => node.offsetParent !== null // vignettes masquées sur téléphone
        );
        if (!root || nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !root.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !root.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [go, hasMany, requestClose]);

  // Ctrl + molette et pincement du pavé tactile : zoom ; molette seule : déplace la photo zoomée.
  // Écouteur natif « non passif » : sinon impossible d'empêcher le zoom de toute la page.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey) {
        const delta = Math.max(-50, Math.min(50, e.deltaY));
        setView((current) => zoomTo(current, current.scale * Math.exp(-delta / 100), e.clientX, e.clientY));
      } else {
        setView((current) =>
          current.scale > 1.01 ? clampView({ ...current, x: current.x - e.deltaX, y: current.y - e.deltaY }) : current
        );
      }
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [clampView, zoomTo]);

  // Glisser du doigt : c'est la visionneuse qui gère tout le geste. Sans ce preventDefault, Chrome
  // lance quand même une inertie de défilement invisible (malgré touch-action: none) et le premier
  // toucher qui suit une fermeture par glissement sert à l'arrêter : « Agrandir », « Réserver »…
  // ne répondaient qu'au deuxième essai. La bande de vignettes, elle, doit pouvoir défiler.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onTouchMove = (e: TouchEvent) => {
      if (!e.cancelable || thumbsRef.current?.contains(e.target as Node)) return;
      e.preventDefault();
    };
    root.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => root.removeEventListener('touchmove', onTouchMove);
  }, []);

  useEffect(() => {
    const onResize = () => setView((current) => clampView(current));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampView]);

  // Photos voisines chargées d'avance : pas d'attente en passant à la suivante.
  useEffect(() => {
    if (total <= 1) return;
    for (const step of [1, -1]) {
      const { src, srcSet } = optimizedPhoto(images[(index + step + total) % total].url);
      const preload = new window.Image();
      preload.sizes = '100vw'; // même choix de taille que la photo affichée
      if (srcSet) preload.srcset = srcSet;
      preload.src = src;
    }
  }, [images, index, total]);

  // La vignette de la photo affichée reste visible dans la bande.
  useEffect(() => {
    const strip = thumbsRef.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!strip || !active) return;
    strip.scrollTo({ left: active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2, behavior: 'smooth' });
  }, [index]);

  const handleTap = (e: React.PointerEvent<HTMLDivElement>, onImage: boolean) => {
    if (!onImage) {
      // En dehors de la photo : on ferme sur le « click » qui suit. Fermer dès maintenant
      // laisserait ce click retomber sur la page, sous la visionneuse.
      closeOnClickRef.current = true;
      window.setTimeout(() => {
        if (closeOnClickRef.current) {
          closeOnClickRef.current = false;
          requestClose();
        }
      }, 500);
      return;
    }
    if (e.pointerType === 'mouse') {
      toggleZoom(e.clientX, e.clientY);
      return;
    }
    const last = lastTapRef.current;
    if (last && e.timeStamp - last.time < DOUBLE_TAP_DELAY && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40) {
      lastTapRef.current = null;
      toggleZoom(e.clientX, e.clientY);
    } else {
      lastTapRef.current = { time: e.timeStamp, x: e.clientX, y: e.clientY };
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    closeOnClickRef.current = false;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as Element;
    if (target.closest('button')) return; // flèches, vignettes, zoom, fermer : leur propre clic
    const pointers = pointersRef.current;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      gestureRef.current = {
        kind: 'pinch',
        startDistance: Math.max(1, distance(a, b)),
        startMidX: (a.x + b.x) / 2,
        startMidY: (a.y + b.y) / 2,
        startView: view,
      };
      setDrag({ x: 0, y: 0 });
      setDragging(true);
      return;
    }
    if (pointers.size > 2) return;
    gestureRef.current = {
      kind: 'press',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      onImage: !!imageRef.current?.contains(target),
      startView: view,
      mode: 'none',
    };
    // La souris peut sortir de la fenêtre pendant un glissement : on garde la main jusqu'au relâché.
    if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.kind === 'pinch') {
      const rect = stageRef.current?.getBoundingClientRect();
      if (pointers.size < 2 || !rect) return;
      const [a, b] = Array.from(pointers.values());
      const { startView } = gesture;
      const scale = Math.min(MAX_SCALE, Math.max(1, startView.scale * (distance(a, b) / gesture.startDistance)));
      const k = scale / startView.scale;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      // Le point de la photo qui était entre les deux doigts y reste.
      setView(
        clampView({
          scale,
          x: (a.x + b.x) / 2 - cx - k * (gesture.startMidX - cx - startView.x),
          y: (a.y + b.y) / 2 - cy - k * (gesture.startMidY - cy - startView.y),
        })
      );
      return;
    }

    if (gesture.pointerId !== e.pointerId) return;
    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;
    if (gesture.mode === 'none') {
      if (Math.hypot(dx, dy) < TAP_SLOP) return;
      gesture.mode = gesture.startView.scale > 1.01 ? 'pan' : Math.abs(dx) >= Math.abs(dy) ? 'swipe' : 'dismiss';
      setDragging(true);
    }
    if (gesture.mode === 'pan') {
      setView(clampView({ ...gesture.startView, x: gesture.startView.x + dx, y: gesture.startView.y + dy }));
    } else if (gesture.mode === 'swipe') {
      setDrag({ x: hasMany ? dx : dx / 3, y: 0 }); // une seule photo : simple effet élastique
    } else {
      setDrag({ x: 0, y: dy });
    }
  };

  const endGesture = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const pointers = pointersRef.current;
    if (!pointers.delete(e.pointerId)) return;
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.kind === 'pinch') {
      if (pointers.size >= 2) return;
      gestureRef.current = null; // le doigt resté posé ne compte pas comme un toucher
      setDragging(false);
      return;
    }
    if (gesture.pointerId !== e.pointerId) return;
    gestureRef.current = null;
    setDragging(false);

    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;
    if (!cancelled && gesture.mode === 'dismiss' && Math.abs(dy) >= DISMISS_DISTANCE) {
      requestClose(); // la photo reste où le doigt l'a laissée jusqu'à la fermeture
      return;
    }
    setDrag({ x: 0, y: 0 });
    if (cancelled) return;
    if (gesture.mode === 'none') {
      handleTap(e, gesture.onImage);
    } else if (gesture.mode === 'swipe' && hasMany && Math.abs(dx) >= SWIPE_DISTANCE) {
      go(dx < 0 ? 1 : -1);
    }
  };

  const handleClick = () => {
    if (!closeOnClickRef.current) return;
    closeOnClickRef.current = false;
    requestClose();
  };

  if (typeof document === 'undefined') return null;

  const dismissProgress = Math.min(1, Math.abs(drag.y) / 300);
  const photo = optimizedPhoto(image.url);

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('gallery.dialogLabel', { title })}
      data-photo-viewer=""
      className="fixed inset-0 z-[100] flex touch-none select-none flex-col text-white animate-overlay-in motion-reduce:animate-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => endGesture(e, false)}
      onPointerCancel={(e) => endGesture(e, true)}
      onClick={handleClick}
    >
      {/* Fond : la page reste devinée derrière, floutée et assombrie, pour que l'œil aille à la photo. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-neutral-950/75 backdrop-blur-xl"
        style={{ opacity: 1 - dismissProgress * 0.7 }}
      />

      <div className="relative flex h-14 shrink-0 items-center justify-between gap-3 px-3 sm:h-16 sm:px-5">
        <p className="min-w-0 truncate text-sm font-medium text-white/90" aria-live="polite" aria-atomic="true">
          <span className="hidden font-semibold text-white sm:inline">{title}</span>
          {hasMany && (
            <>
              <span aria-hidden="true" className="tabular-nums sm:ml-3">
                {index + 1} / {total}
              </span>
              <span className="sr-only">{t('gallery.position', { current: index + 1, total })}</span>
            </>
          )}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => toggleZoom()}
            aria-label={zoomed ? t('gallery.zoomOut') : t('gallery.zoomIn')}
            className={controlClass}
          >
            {zoomed ? <ZoomOut className="h-5 w-5" aria-hidden="true" /> : <ZoomIn className="h-5 w-5" aria-hidden="true" />}
          </button>
          <button ref={closeRef} type="button" onClick={requestClose} aria-label={t('gallery.close')} className={controlClass}>
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={stageRef} className="relative min-h-0 flex-1 overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center p-2 sm:px-20 sm:py-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- la boîte de l'image doit être exactement la photo visible (un clic à côté ferme) : next/image en `fill` couvrirait toute la zone */}
          <img
            key={index}
            ref={imageRef}
            src={photo.src}
            srcSet={photo.srcSet}
            sizes="100vw"
            alt={t('gallery.imageAlt', { title, current: index + 1, total })}
            draggable={false}
            data-scale={view.scale.toFixed(2)}
            onLoad={() => setLoaded(true)}
            onError={(e) => {
              const img = e.currentTarget;
              if (img.srcset) {
                // Optimiseur indisponible : on montre l'original plutôt que l'image neutre.
                img.removeAttribute('srcset');
                img.src = image.url;
                return;
              }
              showVehiclePlaceholder(img);
            }}
            className={cn(
              'max-h-full max-w-full select-none rounded-sm object-contain shadow-2xl will-change-transform',
              zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in',
              loaded ? 'opacity-100' : 'opacity-0',
              dragging ? 'transition-none' : 'transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none'
            )}
            style={{
              transform: `translate3d(${view.x + drag.x}px, ${view.y + drag.y}px, 0) scale(${view.scale * (1 - dismissProgress * 0.15)})`,
            }}
          />
        </div>

        {!loaded && (
          <Loader2
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 animate-spin text-white/80"
          />
        )}

        {hasMany && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t('prevImageAria')} className={cn(arrowClass, 'left-2 sm:left-4')}>
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t('nextImageAria')} className={cn(arrowClass, 'right-2 sm:right-4')}>
              <ChevronRight className="h-6 w-6" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {hasMany && (
        <div className="relative hidden shrink-0 justify-center px-4 pb-4 pt-2 sm:flex">
          <div ref={thumbsRef} className="flex max-w-full gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
            {images.map((thumb, i) => (
              <button
                key={thumb.id ?? i}
                type="button"
                onClick={() => onIndexChange(i)}
                aria-label={t('imageAria', { index: i + 1 })}
                aria-current={i === index}
                className={cn(
                  'relative h-14 w-20 shrink-0 overflow-hidden rounded-md bg-white/10 ring-2 transition focus-visible:outline-none focus-visible:ring-white',
                  i === index ? 'opacity-100 ring-white' : 'opacity-50 ring-transparent hover:opacity-90'
                )}
              >
                <Image src={thumb.url} alt="" fill sizes="80px" className="object-cover" draggable={false} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
