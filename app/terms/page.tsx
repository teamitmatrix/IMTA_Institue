import { legalStatus, termsOfService } from "@/data/legal";
import { createPageMetadata } from "@/lib/seo/metadata";
import { LegalPage } from "@/components/layout/legal-page";

// noindex until IMTA approves the draft (data/legal.ts).
/** Marketing page: the build fails if anything here needs per-request work. */
export const ensureStatic = "navigation";

export const metadata = createPageMetadata({
  title: termsOfService.title,
  description: termsOfService.description,
  path: "/terms",
  noIndex: !legalStatus.approved,
});

export default function TermsPage() {
  return <LegalPage document={termsOfService} />;
}
