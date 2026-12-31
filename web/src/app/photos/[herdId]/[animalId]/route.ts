import { fetchAsUser } from "@/lib/session";

/** The photo of an animal, for the people of its farm. Its address changes with it. */
export async function GET(
  _: Request,
  { params }: RouteContext<"/photos/[herdId]/[animalId]">,
) {
  const { herdId, animalId } = await params;
  const [herd, animal] = [herdId, animalId].map(encodeURIComponent);
  const photo = await fetchAsUser(`/herds/${herd}/animals/${animal}/photo`);
  if (!photo.ok) return new Response(null, { status: photo.status });
  return new Response(photo.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
