import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const assetsDir = path.join(distDir, "assets");
const publicDir = path.join(rootDir, "public");

function buildCss() {
  const outCss = path.join(assetsDir, "tailwind.css");
  execFileSync(
    process.execPath,
    [
      "./node_modules/tailwindcss/lib/cli.js",
      "-i",
      "./src/index.css",
      "-o",
      "./dist/assets/tailwind.css",
      "--minify",
    ],
    { cwd: rootDir, stdio: "inherit" },
  );
  const compiled = fs.readFileSync(outCss, "utf8");
  if (compiled.includes("@tailwind") || compiled.length < 15000) {
    throw new Error(
      `Tailwind CSS failed to expand utilities (size=${compiled.length})`,
    );
  }
}

function copyPublicAssets() {
  if (!fs.existsSync(publicDir)) return;
  for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
    const src = path.join(publicDir, entry.name);
    const dest = path.join(distDir, entry.name);
    if (entry.isFile()) {
      fs.copyFileSync(src, dest);
    }
  }
}

function writeDistHtml() {
  const html = `<!doctype html>
<html lang="en" class="dark" data-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Mole Desktop</title>
    <link rel="stylesheet" href="./assets/tailwind.css" />
    <script src="./hairline-kernel.js"></script>
  </head>
  <body class="bg-[#0F1117] text-[#F3F4F6] antialiased selection:bg-[#10B981]/25 selection:text-[#F3F4F6] overflow-hidden">
    <div id="root"></div>
    <script type="module" src="./assets/app.js"></script>
  </body>
</html>
`;
  fs.writeFileSync(path.join(distDir, "index.html"), html, "utf8");
}

async function runBuild() {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(assetsDir, { recursive: true });
  copyPublicAssets();

  await esbuild.build({
    absWorkingDir: rootDir,
    entryPoints: ["src/main.tsx"],
    bundle: true,
    minify: true,
    sourcemap: false,
    format: "esm",
    target: ["es2021"],
    jsx: "automatic",
    tsconfig: path.join(rootDir, "tsconfig.json"),
    outfile: path.join(assetsDir, "app.js"),
    define: {
      "process.env.NODE_ENV": '"production"',
    },
  });

  buildCss();
  writeDistHtml();
  console.log("[mole-desktop] Built frontend assets into dist/");
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
};

async function runServe() {
  await runBuild();
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
    let filePath = path.join(distDir, rel);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, "index.html");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    fs.createReadStream(filePath).pipe(res);
  });

  server.listen(1420, "127.0.0.1", () => {
    console.log("[mole-desktop] Dev server ready on http://127.0.0.1:1420");
  });
}

if (process.argv.includes("--serve")) {
  await runServe();
} else {
  await runBuild();
}
