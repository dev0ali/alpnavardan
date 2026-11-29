// چک رندر خراسان شمالی روی نقشه
(() => {
  const paths = document.querySelectorAll('.iran-prov');
  let nk = null;
  let titles = [];
  for (const p of paths) {
    const t = p.querySelector('title') && p.querySelector('title').textContent;
    titles.push(t);
    if (t === 'خراسان شمالی') nk = p;
  }
  if (!nk) return JSON.stringify({ found: false, count: paths.length, sample: titles.slice(0, 5) });
  const b = nk.getBoundingClientRect();
  return JSON.stringify({ found: true, w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y) });
})()
