import { ViewTransition } from "react";

import { Footer } from "@/components/footer";
import { NavBar } from "@/components/nav-bar";

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <NavBar />
      {/* The NeoBar is fixed, so it takes no space in the flow; the page
          reserves its own clearance instead. The ViewTransition wraps the
          page, not the chrome: every route change crossfades the content
          while the bar and footer hold still. */}
      <main id="main-content" tabIndex={-1} className="focus:outline-none flex-1 pt-(--neobar-space)">
        <ViewTransition name="page">{children}</ViewTransition>
      </main>
      <Footer />
    </>
  );
}
