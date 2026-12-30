// Serve checkout files from an isolated HTTPS origin without contacting a server.
const fs = require("node:fs"), path = require("node:path");
module.exports = async function mount(page) {
  await page.route("https://swiftship.test/**", route => {
    let name = new URL(route.request().url()).pathname.slice(1) || "index.html";
    if (name === "workspace") name += ".html";
    const file = path.resolve(__dirname, name);
    if (!file.startsWith(__dirname + path.sep) || !fs.existsSync(file))
      return route.fulfill({status:404, body:"Missing fixture"});
    return route.fulfill({path:file});
  });
};
