// Runs once when the site starts: asks the assistant for its status, which starts loading MOAI's
// catalogue into the model. Without it, loading began only when the first visitor opened the panel.
// It goes through the site's own address so the same copy of the assistant code does the loading.
export function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const url = `http://127.0.0.1:${process.env.PORT || 3000}/api/assistant`;
  let tries = 0;
  const kick = () =>
    fetch(url, { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
      })
      .catch(() => {
        if (++tries < 40) setTimeout(kick, 15000).unref?.(); // the site may not be listening yet
      });
  setTimeout(kick, 3000).unref?.();
}
