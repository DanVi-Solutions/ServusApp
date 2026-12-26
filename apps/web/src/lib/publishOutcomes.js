export function publishOutcomesFor(ids, result) {
  const errorById = new Map(
    (result.data?.failed ?? []).map(({ id, error }) => [id, error]),
  );
  return ids.map((id) =>
    result.ok
      ? { ok: !errorById.has(id), error: errorById.get(id) }
      : { ok: false, error: result.error },
  );
}
