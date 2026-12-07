import { legalStatus, type LegalDocument } from "@/data/legal";
import { site } from "@/data/site";
import { formatCohortDate } from "@/lib/utils/enrollment-format";
import { PageHeader } from "@/components/layout/page-header";
import { Section } from "@/components/ui/section";

/** Privacy Policy / Terms of Service layout (fix list item 3). */
export function LegalPage({ document }: { document: LegalDocument }) {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title={document.title}
        description={legalStatus.lastUpdated ? `Last updated ${formatCohortDate(legalStatus.lastUpdated)}` : undefined}
      />
      <Section>
        <article className="max-w-3xl">
          {!legalStatus.approved ? (
            <p className="mb-8 rounded-control border border-dashed border-line-strong bg-surface-muted p-4 text-sm text-ink-muted">
              {process.env.NODE_ENV !== "production"
                ? "DRAFT, pending owner approval. The page is noindex until `legalStatus.approved` is true in data/legal.ts."
                : `This page is being finalised and may change. For any question, email ${site.contactEmail}.`}
            </p>
          ) : null}
          <p className="text-lg leading-relaxed text-ink-muted">{document.intro}</p>
          {document.sections.map((section) => (
            <section key={section.heading} className="mt-10">
              <h2 className="text-xl font-semibold tracking-tight text-ink">{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph} className="mt-3 leading-relaxed text-ink-muted">
                  {paragraph}
                </p>
              ))}
              {section.items ? (
                <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-ink-muted">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </article>
      </Section>
    </>
  );
}
