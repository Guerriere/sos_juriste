import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignShowcase } from "./DesignShowcase";

export const metadata: Metadata = {
  title: "Charte et composants | SOS Juriste & CabinetPro",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DesignPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <DesignShowcase />;
}
