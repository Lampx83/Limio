import { shortsMetadata, ShortsView } from "../ShortsView";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ channel: string }>; searchParams: Promise<{ v?: string }> };

export const generateMetadata = async (props: Props) => {
  const searchParams = await props.searchParams;
  const params = await props.params;
  return shortsMetadata(params.channel, searchParams.v);
};

export default async function ShortsChannelPage(props: Props) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  return <ShortsView channel={params.channel} v={searchParams.v} />;
}
