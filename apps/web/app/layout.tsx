import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "SOS Juriste | Annuaire juridique vérifié et CabinetPro",
  description:
    "Trouvez un professionnel du droit vérifié au Cameroun et gérez votre cabinet avec CabinetPro.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-surface text-text">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
