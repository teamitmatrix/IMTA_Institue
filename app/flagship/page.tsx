import { flagship } from "@/data/flagship";
import { pageSeo } from "@/data/seo";
import { createPageMetadata } from "@/lib/seo/metadata";
import { courseJsonLd } from "@/lib/seo/json-ld";
import { getCourseBySlug } from "@/data/courses";
import { getCourseOffering } from "@/lib/data/cohort";
import { JsonLd } from "@/components/ui/json-ld";
import { FlagshipSection } from "@/components/sections/flagship-section";
import { CurriculumSection } from "@/components/sections/curriculum-section";
import { AudienceBenefits } from "@/components/sections/audience-benefits";
import { ApplySection } from "@/components/sections/apply-section";

/** Marketing page: the build fails if anything here needs per-request work. */
export const ensureStatic = "navigation";

export const metadata = createPageMetadata({ ...pageSeo.flagship, path: "/flagship" });

/** Flagship program: overview + format, curriculum (#curriculum), audience and benefits, apply. */
export default async function FlagshipPage() {
  const course = getCourseBySlug(flagship.slug);
  const offering = await getCourseOffering(flagship.slug);
  return (
    <>
      <FlagshipSection headingAs="h1" />
      <CurriculumSection />
      <AudienceBenefits />
      <ApplySection />
      {course ? <JsonLd data={courseJsonLd(course, { path: "/flagship", startDate: offering.cohort.startDate, fees: offering.fees })} /> : null}
    </>
  );
}
