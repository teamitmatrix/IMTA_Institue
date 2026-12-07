import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

/** Source: the official crest (public/images/imta-crest.png, transparent, 512×512). */
const CREST_PATH = path.join(process.cwd(), "public", "images", "imta-crest.png");

// Read once at module load (build time) so the icon routes prerender statically.
export const crestSrc = `data:image/png;base64,${(await readFile(CREST_PATH)).toString("base64")}`;

/**
 * Renders a square icon from the crest at build time (favicon / Apple touch icon).
 * A white tile keeps the navy crest visible on dark browser tabs and home screens.
 */
export function renderLogoIcon(size: number) {
  const inner = Math.round(size * 0.9);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#ffffff",
          borderRadius: Math.round(size * 0.18),
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain <img> */}
        <img src={crestSrc} width={inner} height={inner} alt="" />
      </div>
    ),
    { width: size, height: size },
  );
}
