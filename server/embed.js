// Floating card bubble for any website: <script src="https://YOUR-CARD-SITE/embed.js" data-card="nirav" async></script>
(() => {
  const s = document.currentScript; if (!s) return; const base = new URL('.', s.src).href, id = s.dataset.card || '', side = s.dataset.side === 'left' ? 'left' : 'right', src = base + (id ? '?c=' + encodeURIComponent(id) : '');
  const go = () => {
    const h = document.createElement('div'), r = h.attachShadow({ mode: 'closed' }); document.body.append(h);
    r.innerHTML = `<style>:host{all:initial}button{position:fixed;${side}:18px;bottom:18px;width:66px;height:66px;border-radius:50%;border:2px solid #7ff0e0;padding:0;cursor:pointer;background:#0b1c1b center/cover;box-shadow:0 8px 26px rgba(0,0,0,.4),0 0 22px rgba(127,240,224,.5);z-index:2147483000}button:focus-visible{outline:3px solid #ffd23f;outline-offset:3px}iframe{position:fixed;${side}:18px;bottom:96px;width:min(390px,calc(100vw - 36px));height:min(700px,calc(100dvh - 116px));border:0;border-radius:22px;box-shadow:0 20px 60px rgba(0,0,0,.5);z-index:2147483000;background:#050b0b}[hidden]{display:none}</style><button type="button" aria-label="Open my hologram card" aria-expanded="false"></button>`;
    const b = r.querySelector('button'); let f; fetch(base + 'manifest.php?c=' + encodeURIComponent(id)).then(x => x.json()).then(m => { b.style.backgroundImage = `url("${new URL(m.icons[0].src, base).href.replace(/["\\]/g, '')}")`; }).catch(() => {});
    b.onclick = () => { if (!f) { f = document.createElement('iframe'); f.title = 'Hologram card'; f.allow = 'camera; accelerometer; gyroscope; autoplay; web-share; clipboard-write'; f.src = src; f.hidden = true; r.append(f); } f.hidden = !f.hidden; b.setAttribute('aria-expanded', String(!f.hidden)); };
  };
  document.body ? go() : addEventListener('DOMContentLoaded', go);
})();
