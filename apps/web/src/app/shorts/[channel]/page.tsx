import { shortsMetadata, ShortsView } from "../ShortsView";

export const dynamic = "force-dynamic";

type Props = { params: { channel: string }; searchParams: { v?: string } };

export const generateMetadata = ({ params, searchParams }: Props) => shortsMetadata(params.channel, searchParams.v);

export default function ShortsChannelPage({ params, searchParams }: Props) {
  return <ShortsView channel={params.channel} v={searchParams.v} />;
}
