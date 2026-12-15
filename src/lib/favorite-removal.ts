/** Only confirm removal when the service returns the deleted favorite. */
export async function confirmFavoriteRemoval(
  id: string,
  remove: () => PromiseLike<{ data: { id: string }[] | null; error: unknown }>,
): Promise<void> {
  const { data, error } = await remove();
  if (error || !data?.some((row) => row.id === id)) {
    throw new Error("Favorite removal was not confirmed");
  }
}