import { shortsMetadata, ShortsView } from "./ShortsView";

export const dynamic = "force-dynamic";

type Props = { searchParams: { v?: string } };

export const generateMetadata = ({ searchParams }: Props) => shortsMetadata(undefined, searchParams.v);

export default function ShortsPage({ searchParams }: Props) {
  return <ShortsView v={searchParams.v} />;
}
