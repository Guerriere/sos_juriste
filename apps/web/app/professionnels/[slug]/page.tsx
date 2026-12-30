import { ProfessionnelDetailClient } from "@/components/annuaire/ProfessionnelDetailClient";

export default async function ProfessionnelPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ProfessionnelDetailClient slug={slug} />;
}
