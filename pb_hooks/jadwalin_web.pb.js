// Only these public files are exposed; no directory listing or hook source access.
routerAdd("GET", "/hapus-akun", (e) => {
  return require(__hooks + "/jadwalin_web.js").serve(e, "index.html");
});
routerAdd("GET", "/hapus-akun/style.css", (e) => {
  return require(__hooks + "/jadwalin_web.js").serve(e, "style.css");
});
routerAdd("GET", "/hapus-akun/app.js", (e) => {
  return require(__hooks + "/jadwalin_web.js").serve(e, "app.js");
});

routerAdd("GET", "/kebijakan-privasi", (e) => {
  return require(__hooks + "/jadwalin_web.js").serve(e, "privacy.html");
});