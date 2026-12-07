import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | IMTA Admin" },
  robots: { index: false, follow: false },
};

/** `data-admin` hides the public header and footer (globals.css). */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div data-admin className="min-h-dvh bg-surface-muted">
      {children}
    </div>
  );
}
