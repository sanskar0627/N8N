import { boards } from "@/features/architecture/boards";
import { sketchBoard } from "@/features/architecture/lib/sketch";

export const dynamic = "force-static";
export const dynamicParams = false;

export const generateStaticParams = () =>
  boards.map(({ id }) => ({ board: id }));

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ board: string }> },
) => {
  const { board: id } = await params;
  const board = boards.find((candidate) => candidate.id === id);
  if (!board) return new Response(null, { status: 404 });
  return Response.json(sketchBoard(board), {
    headers: { "X-Robots-Tag": "noindex" },
  });
};
