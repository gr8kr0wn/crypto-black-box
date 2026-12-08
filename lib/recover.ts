// After a redeploy, a tab opened on the old build asks for script files that no longer exist.
// One automatic hard reload fixes it; the session flag stops reload loops.
export function isStaleBuild(e: any) {
  const m = String(e?.message || e || "");
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Failed to fetch dynamically/i.test(m) || e?.name === "ChunkLoadError";
}
export function reloadOnce(): boolean {
  try {
    if (sessionStorage.getItem("cbb.reloaded")) return false;
    sessionStorage.setItem("cbb.reloaded", "1");
  } catch {}
  location.reload();
  return true;
}
