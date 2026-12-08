import { PageHead } from "@/components/ui";
import RelGraph from "@/components/RelGraph";

export default function RelationshipsPage() {
  return (
    <>
      <PageHead
        kicker="Signal relationships"
        title="What moves together"
        sub="Hourly returns of today's hottest Solana tokens over the last 72 hours, compared pair by pair. Linked tokens tend to move together. Tokens on their own are moving for their own reasons."
      />
      <RelGraph />
    </>
  );
}
