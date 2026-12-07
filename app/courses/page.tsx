import { Compass } from "lucide-react";
import { courses } from "@/data/courses";
import { coursesIntro } from "@/data/home";
import { pageSeo } from "@/data/seo";
import { createPageMetadata } from "@/lib/seo/metadata";
import { courseListJsonLd } from "@/lib/seo/json-ld";
import { JsonLd } from "@/components/ui/json-ld";
import { PageHeader } from "@/components/layout/page-header";
import { CourseExplorer } from "@/components/courses/course-explorer";
import { Section } from "@/components/ui/section";
import { ButtonLink } from "@/components/ui/button";
import { BusinessCallout } from "@/components/sections/business-callout";
import { ApplySection } from "@/components/sections/apply-section";
import { getCourseOfferings } from "@/lib/data/cohort";
import { summarizeOfferings } from "@/lib/utils/enrollment-format";

/** Marketing page: the build fails if anything here needs per-request work. */
export const ensureStatic = "navigation";

export const metadata = createPageMetadata({ ...pageSeo.courses, path: "/courses" });

export default async function CoursesPage() {
  const offerings = summarizeOfferings(await getCourseOfferings());
  return (
    <>
      <PageHeader eyebrow={coursesIntro.eyebrow} title={coursesIntro.heading} description={coursesIntro.description}>
        <ButtonLink href="/explore#course-finder" variant="outline">
          <Compass aria-hidden className="size-4" />
          Not sure? Take the 4-question course finder
        </ButtonLink>
      </PageHeader>
      <Section aria-label="Course catalog">
        <CourseExplorer courses={courses} offerings={offerings} headingLevel="h2" advanced />
        <BusinessCallout className="mt-12" />
      </Section>
      <ApplySection />
      <JsonLd data={courseListJsonLd(courses)} />
    </>
  );
}
