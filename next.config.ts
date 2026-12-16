import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Site compilé pour un serveur sur cet ordinateur (lancement local, démonstration) : les photos des
// voitures viennent alors elles aussi de localhost (ports 8083, 8183...). Next 16 refuse par défaut
// d'optimiser une image servie par une adresse locale (protection contre les requêtes forgées) : sans
// cette exception, chaque photo du site local tombait sur l'image neutre. En production (API publique,
// photos sur Cloudinary), rien ne change : la protection reste active.
const LOCAL_BACKEND = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(process.env.NEXT_PUBLIC_API_URL ?? '');

const nextConfig: NextConfig = {
  output: 'standalone',
  async rewrites() {
    return [
      {
        source: '/backend/:path*',
        // Même repli que dans apiClient.ts : INTERNAL_API_URL d'abord (local / Docker),
        // puis NEXT_PUBLIC_API_URL, sinon le proxy pointerait sur localhost en production.
        destination: `${process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8082'}/:path*`,
      },
    ];
  },
  typescript: { ignoreBuildErrors: true },
  // Configuration des images
  images: {
    dangerouslyAllowLocalIP: LOCAL_BACKEND,
    // Domaines autorisés pour les images externes
    remotePatterns: [
      // Serveur local : localhost sur n'importe quel port (serveurs de photos 8083, 8183...).
      ...(LOCAL_BACKEND ? [{ protocol: 'http' as const, hostname: 'localhost', pathname: '/**' }] : []),
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '8081',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '',
        pathname: '/**',
      },
      // ✅ Cloudinary pour les images uploadées
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
      // ✅ AJOUT : Autoriser Unsplash pour les images par défaut (corrige l'erreur 500)
      {
        protocol: 'https',
        hostname: 'source.unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      // Ajoutez votre domaine de production ici plus tard
      // {
      //   protocol: 'https',
      //   hostname: 'api.carshare-burundi.com',
      //   pathname: '/**',
      // },
    ],
    
    // Formats d'image optimisés (WebP et AVIF pour de meilleures performances)
    formats: ['image/webp', 'image/avif'],
    
    // Qualités d'image pour l'optimisation
    qualities: [75, 90],
    
    // Tailles d'écran pour le responsive
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    
    // Tailles d'images pour l'optimisation
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    
    // Durée de cache minimale (en secondes)
    minimumCacheTTL: 60,
    
    // Autoriser les SVG (avec sécurité)
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  
  // Mode strict de React pour détecter les problèmes
  reactStrictMode: true,
  
  // Configuration pour le mode production
  poweredByHeader: false,
  
  // Compression des assets
  compress: true,
};

export default withNextIntl(nextConfig);