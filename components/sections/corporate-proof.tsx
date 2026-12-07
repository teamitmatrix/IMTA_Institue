import Image from "next/image";
import { caseStudy, clientLogos, getApprovedCaseStudy, getApprovedLogos } from "@/data/teams";
import { Reveal } from "@/components/interactive/reveal";

/**
 * Case study and client logos (fix list item 19), shown inside the navy
 * "For companies" band. Renders nothing until Ayyan approves the content.
 */
export function CorporateProof({ titleAs: Title }: { titleAs: "h2" | "h3" }) {
  const study = getApprovedCaseStudy(caseStudy);
  const logos = getApprovedLogos(clientLogos);
  if (!study && logos.length === 0) return null;

  return (
    <Reveal className="mt-14 border-t border-navy-line pt-12">
      {study ? (
        <article>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-brand-glow">Case study</p>
          <Title className="mt-3 text-2xl font-semibold tracking-tight text-on-navy">{study.client}</Title>
          <dl className="mt-6 grid gap-6 sm:grid-cols-3">
            {[
              ["Problem", study.problem],
              ["Program delivered", study.program],
              ["Result", study.result],
            ].map(([label, text]) => (
              <div key={label}>
                <dt className="text-sm font-semibold text-on-navy">{label}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-on-navy-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </article>
      ) : null}

      {logos.length > 0 ? (
        <ul aria-label="Companies we have worked with" className={study ? "mt-10 flex flex-wrap gap-3" : "flex flex-wrap gap-3"}>
          {logos.map((logo) => (
            <li key={logo.name} className="grid h-16 place-items-center rounded-xl bg-white px-5">
              <Image
                src={logo.src}
                alt={logo.name}
                width={logo.width}
                height={logo.height}
                className="h-8 w-auto max-w-36 object-contain"
              />
            </li>
          ))}
        </ul>
      ) : null}
    </Reveal>
  );
}
