// 网页版的多核开关。浏览器只有在页面带 COOP、COEP 两个响应头时才放开共享内存（多线程要用），GitHub Pages 发不了自定义响应头，就由这个 service worker 在本机补上。
// 谁来注册、什么时候刷新，见 index.html 开头那段。网址写 iso=0 可以不补头，看单线程的样子。
// 只碰两种请求：打开页面、开线程的脚本，这两种不带头浏览器就不放行。素材、wasm、声音一概不接手，照浏览器原来的路走：断点续传、边下边编译、缓存都和没有它时一样，也不会在本机多存一份。
const HEADERS = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' };

// 这里故意不写 skipWaiting：新版一到就顶替旧的，旧的手里正在取的线程脚本会一直没有下文，页面就卡死在载入中（实测过）。
// 照浏览器的规矩等旧页面都关掉再换。第一次装没有旧的，不用等。以后想撤掉它，发一份自己带 skipWaiting、装上就注销的 sw.js

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url), page = r.mode === 'navigate';
  if (r.method !== 'GET' || u.origin !== self.location.origin || !(page || r.destination === 'worker' || r.destination === 'sharedworker')) return;
  if (page && u.searchParams.get('iso') === '0') return;
  // 页面每次都问一声服务器有没有新的（没变只回一个 304）。不问的话，发新版后十分钟里旧页面会去找已经删掉的脚本
  e.respondWith(fetch(r, page ? { cache: 'no-cache' } : undefined).then(dress));
});

/** 原样转发，只多几个头；内容是流，来多少转多少 */
function dress(r) {
  if (!r.status || r.type === 'opaqueredirect') return r; // 跳转让浏览器自己跟
  const h = new Headers(r.headers); for (const k in HEADERS) h.set(k, HEADERS[k]);
  h.delete('Content-Encoding'); h.delete('Content-Length'); // 到这里已经解过压了，这两个说的是压缩后的
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
