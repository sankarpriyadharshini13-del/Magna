import dynamic from "next/dynamic";
import Header from "./Header";
import Footer from "./Footer";
import SiteOverlays from "./SiteOverlays";

const AuthDialog = dynamic(() => import("@/components/auth/AuthDialog"), { ssr: false });

export default function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <Footer />
      <SiteOverlays />
      <AuthDialog />
    </>
  );
}
