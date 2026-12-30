// Open the current game roster and equipment at the stable Site root.
// Explicit mode/era choices and deep links keep their meaning.
(() => {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({assets: 'free', era: '2026', perf: '60'})) {
    if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  if (url.href !== location.href) history.replaceState(history.state, '', url.href);
})();
