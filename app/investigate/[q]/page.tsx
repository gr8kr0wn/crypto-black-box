import Investigation from "@/components/Investigation";

export default function Page({ params }: { params: { q: string } }) {
  return <Investigation q={decodeURIComponent(params.q)} />;
}
