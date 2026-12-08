import { narrativeRadar } from "@/lib/radar";
import { ErrorBox, PageHead } from "@/components/ui";
import RadarBoard from "@/components/RadarBoard";

export const revalidate = 600;

export default async function RadarPage() {
  let data = null;
  try {
    data = await narrativeRadar();
  } catch {}
  return (
    <>
      <PageHead
        kicker="Narrative radar"
        title="Where capital is rotating"
        sub="Every CoinGecko sector, scored by 24h market-cap change, turnover (volume ÷ market cap) and search attention. Open a sector to see which tokens are carrying it."
      />
      {data ? <RadarBoard data={data} /> : <ErrorBox msg="Couldn't load sector data." />}
    </>
  );
}
