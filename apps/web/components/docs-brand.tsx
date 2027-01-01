'use client';
import { BrandLinks } from './badge';

/** Edglyb Browser identity shared with the public homepage. */
export function DocsBrand({ className }: { className?: string }) {
  return <BrandLinks className={['docs-brand', className].filter(Boolean).join(' ')} />;
}
