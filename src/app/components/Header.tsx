'use client';

import { usePathname } from 'next/navigation';
import TopAppBar from './TopAppBar';

const Header = () => {
  const pathname = usePathname();
  // L'espace d'administration a sa propre barre (voir src/app/admin/layout.tsx), comme le pied
  // de page qui ne s'affiche pas non plus sous /admin : l'admin n'est pas une page du site.
  if (pathname?.startsWith('/admin')) {
    return null;
  }
  return <TopAppBar />;
};

export default Header;
