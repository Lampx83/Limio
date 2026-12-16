import { shortsMetadata, ShortsView } from "./ShortsView";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ v?: string }> };

export const generateMetadata = async (props: Props) => {
  const searchParams = await props.searchParams;
  return shortsMetadata(undefined, searchParams.v);
};

export default async function ShortsPage(props: Props) {
  const searchParams = await props.searchParams;
  return <ShortsView v={searchParams.v} />;
}
