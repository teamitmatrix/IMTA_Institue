import Image from "next/image";
import Link from "next/link";
import { site } from "@/data/site";
import { cn } from "@/lib/utils/cn";
import crest from "@/public/images/imta-crest.png";

/**
 * Official IMTA AI Institute logo: the crest (public/images/imta-crest.png)
 * beside the "IMTA / AI INSTITUTE" wordmark.
 * The wordmark is live text rather than part of the image so it stays sharp
 * and legible at header size. The full lockup image is public/images/imta-logo.png.
 */
export function Logo({
  className,
  inverted = false,
  preload = false,
  href = "/",
  label = `${site.name} home`,
}: {
  className?: string;
  inverted?: boolean;
  /** Preload only where the logo is above the fold (the header). */
  preload?: boolean;
  /** Where the logo links to (the admin links to its dashboard). */
  href?: string;
  label?: string;
}) {
  return (
    <Link href={href} aria-label={label} className={cn("inline-flex items-center gap-2.5", className)}>
      <Image
        src={crest}
        alt=""
        width={44}
        height={44}
        sizes="44px"
        preload={preload}
        className={cn("size-11 shrink-0", inverted && "rounded-lg bg-white p-0.5")}
      />
      <span
        aria-hidden
        className={cn(
          "flex flex-col border-l pl-2.5 leading-none",
          inverted ? "border-on-navy/30 text-on-navy" : "border-logo/30 text-logo",
        )}
      >
        <span className="font-brand text-[1.375rem] font-bold tracking-[0.04em]">IMTA</span>
        <span className="mt-1 font-brand text-[0.625rem] font-semibold tracking-[0.22em]">AI INSTITUTE</span>
      </span>
    </Link>
  );
}
