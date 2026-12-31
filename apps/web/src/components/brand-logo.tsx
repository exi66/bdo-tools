import Image from 'next/image';

/** In public/, so that the preview pictures of links can read it too. */
export const BRAND_LOGO = { src: '/brand/logo.svg', width: 1169, height: 292 };

/** The mark of all exi.moe projects, as in exi66/starter. */
export function BrandLogo({ className, alt = '' }: { className?: string; alt?: string }) {
  return <Image {...BRAND_LOGO} alt={alt} className={className} />;
}
