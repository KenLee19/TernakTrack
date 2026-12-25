export function isPermissionError(err) {
  return (
    err?.code === "42501" ||
    /row-level security|permission denied/i.test(String(err?.message || ""))
  );
}
