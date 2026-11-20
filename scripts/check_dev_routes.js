const http = require("http");
function get(path) {
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: 3000, path, method: "GET", timeout: 60000 }, (res) => {
      let size = 0;
      res.on("data", (c) => (size += c.length));
      res.on("end", () => resolve({ status: res.statusCode, size }));
    });
    req.on("error", (e) => resolve({ error: String(e) }));
    req.on("timeout", () => { req.destroy(); resolve({ error: "timeout" }); });
    req.end();
  });
}
(async () => {
  for (const p of ["/", "/peaks", "/programs"]) {
    console.log(p, JSON.stringify(await get(p)));
  }
})();
