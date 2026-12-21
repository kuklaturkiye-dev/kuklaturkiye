/* King offline shell: network first (so updates arrive), cache as fallback. */
var CACHE = "king-v34";
var SHELL = ["./", "./index.html", "./engine.js?v=34", "./app.js?v=34", "./peerjs.min.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./el-almaz.jpg", "./kiz-almaz.jpg", "./erkek-almaz.jpg", "./rifki.jpg"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(req, copy); });
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: req.mode === "navigate" }).then(function (r) { return r || caches.match("./index.html"); });
  }));
});
