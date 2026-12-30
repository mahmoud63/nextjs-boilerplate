export type AccountNode = {
  id: string;
  name: string | null;
  email: string;
  coachLink: { coachId: string } | null;
};

// A user may coach others while also having a coach. Break one display edge
// in circular relationships, keeping every account reachable exactly once.
export function coachTree<T extends AccountNode>(accounts: T[], collapsed: ReadonlySet<string> = new Set()) {
  const sorted = [...accounts].sort(
    (a, b) =>
      (a.name || a.email).localeCompare(b.name || b.email, "en", { sensitivity: "base" }) ||
      a.email.localeCompare(b.email),
  );
  const byId = new Map(sorted.map((u) => [u.id, u]));
  const parents = new Map<string, string>();
  for (const user of sorted) {
    const parent = user.coachLink?.coachId;
    if (parent && byId.has(parent)) parents.set(user.id, parent);
  }
  const done = new Set<string>(),
    cycles = new Set<string>();
  for (const user of sorted) {
    const path = new Set<string>();
    let next: string | undefined = user.id;
    while (next && !done.has(next)) {
      if (path.has(next)) {
        parents.delete(next);
        cycles.add(next);
        break;
      }
      path.add(next);
      next = parents.get(next);
    }
    for (const id of path) done.add(id);
  }
  const children = new Map<string, T[]>();
  for (const account of sorted) {
    const coach = parents.get(account.id) ?? "";
    if (!children.has(coach)) children.set(coach, []);
    children.get(coach)!.push(account);
  }
  const rows: { user: T; parent?: T; depth: number; count: number; circular: boolean }[] = [];
  const stack = (children.get("") ?? []).map((user) => ({ user, depth: 0 })).reverse();
  // Keep the alphabetic order within each group with coaches first.
  stack.sort((a, b) => Number(children.has(a.user.id)) - Number(children.has(b.user.id)));
  while (stack.length) {
    const { user, depth } = stack.pop()!;
    const direct = children.get(user.id) ?? [];
    rows.push({
      user,
      depth,
      count: direct.length,
      parent: byId.get(user.coachLink?.coachId ?? ""),
      circular: cycles.has(user.id),
    });
    if (!collapsed.has(user.id))
      for (let i = direct.length - 1; i >= 0; i--) stack.push({ user: direct[i], depth: depth + 1 });
  }
  return rows;
}
