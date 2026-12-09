import type { Metadata } from "next";
import AdminShell from "@/components/admin/AdminShell";
import { AdminProvider } from "@/lib/admin/store";
import "./admin.css";

export const metadata: Metadata = {
  title: "Admin Console | Magna Eco Bites",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminProvider>
      <AdminShell>{children}</AdminShell>
    </AdminProvider>
  );
}
