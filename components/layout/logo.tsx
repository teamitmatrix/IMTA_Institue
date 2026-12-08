import Image from "next/image";
import Link from "next/link";
import { site } from "@/data/site";
import { cn } from "@/lib/utils/cn";
import logo from "@/public/images/imta-logo.png";

/**
 * Official IMTA AI Institute logo (public/images/imta-logo.png): the crest
 * with the "IMTA / AI INSTITUTE" wordmark, on a transparent background.
 * The crest alone (public/images/imta-crest.png) is used for icons.
 */
export function Logo({
  className,
  inverted = false,
  preload = false,
  href = "/",
  label = `${site.name} home`,
}: {
  className?: string;
  /** On a dark background the logo sits on a white tile so the navy stays visible. */
  inverted?: boolean;
  /** Preload only where the logo is above the fold (the header). */
  preload?: boolean;
  href?: string;
  label?: string;
}) {
  return (
    <Link href={href} aria-label={label} className={cn("inline-flex shrink-0 items-center", inverted && "rounded-lg bg-white px-2 py-1", className)}>
      <Image src={logo} alt="" sizes="(min-width: 640px) 141px, 121px" preload={preload} className="h-12 w-auto sm:h-14" />
    </Link>
  );
}
