import { PublicShowroom } from "@/features/showroom";

export default async function PublicShowroomPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PublicShowroom token={token} />;
}
