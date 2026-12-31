import PrivacyPage from '@/app/[locale]/(site)/privacy/page';
import type { Locale } from '@/lib/i18n';

// The app's variant of /privacy is the web page itself, rendered under
// native/(site)/layout.tsx (no Pricing link). One page, two layouts; see
// native/layout.tsx. The one twin that is not a bare re-export: it tells the
// page, on the server, that a shell asks, so that the web's words of
// privacy-offers never leave for one. Nothing else may be added here.
export default function NativePrivacyPage({ params }: { params: Promise<{ locale: Locale }> }) {
  return <PrivacyPage params={params.then((p) => ({ ...p, platform: 'native' as const }))} />;
}
