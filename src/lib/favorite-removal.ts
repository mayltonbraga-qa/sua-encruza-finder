/** Only confirm removal when the service returns the deleted favorite. Returns it, so it can be restored. */
export async function confirmFavoriteRemoval<T extends { id: string }>(
  id: string,
  remove: () => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T> {
  const { data, error } = await remove();
  const row = data?.find((r) => r.id === id);
  if (error || !row) throw new Error("Favorite removal was not confirmed");
  return row;
}
