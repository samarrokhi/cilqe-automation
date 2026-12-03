import { redirect } from 'next/navigation';

export default function BundlesRedirectPage() {
  redirect('/offers?tab=bundles');
}
