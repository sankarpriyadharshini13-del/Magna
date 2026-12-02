import dynamic from "next/dynamic";
import Header from "./Header";
import Footer from "./Footer";

const CartDrawer = dynamic(() => import("@/components/cart/CartDrawer"), { ssr: false });
const SearchDialog = dynamic(() => import("@/components/search/SearchDialog"), { ssr: false });
const AuthDialog = dynamic(() => import("@/components/auth/AuthDialog"), { ssr: false });
const CheckoutDialog = dynamic(() => import("@/components/checkout/CheckoutDialog"), { ssr: false });

export default function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <Footer />
      <CartDrawer />
      <SearchDialog />
      <CheckoutDialog />
      <AuthDialog />
    </>
  );
}
