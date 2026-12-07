import { ArrowRight } from "lucide-react";
import { businessCallout } from "@/data/offerings";
import { ButtonLink } from "@/components/ui/button";

/** Points companies from the individual course catalog to AI for Business. */
export function BusinessCallout({ className }: { className?: string }) {
  return (
    <aside aria-label="Training for companies" className={className}>
      <div className="flex flex-col gap-5 rounded-2xl bg-navy p-6 text-on-navy sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="max-w-xl">
          <p className="text-lg font-semibold">{businessCallout.title}</p>
          <p className="mt-1 leading-relaxed text-on-navy-muted">{businessCallout.description}</p>
        </div>
        <ButtonLink href={businessCallout.cta.href} variant="light" className="shrink-0">
          {businessCallout.cta.label}
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
      </div>
    </aside>
  );
}
