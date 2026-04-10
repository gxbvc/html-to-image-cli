#!/usr/bin/env node
/**
 * html-to-image — Convert HTML files to images.
 *
 * Usage:
 *   html-to-image input.html                   # → input.png (same dir)
 *   html-to-image input.html -o output.png     # explicit output path
 *   html-to-image input.html -o output.jpg     # format inferred from extension
 *   html-to-image *.html -o ./output/          # batch: output to directory
 *   html-to-image input.html --scale 1         # 1x (default is 2x retina)
 *   html-to-image input.html --width 800 --height 600  # override viewport
 *
 * Dimensions are auto-detected from the HTML body by default.
 */

const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

function usage() {
  console.log(`Usage: html-to-image <file.html ...> [options]

Options:
  -o, --output <path>    Output file or directory (default: <input>.png)
  -s, --scale <n>        Device scale factor (default: 2)
      --width <px>       Override viewport width (default: auto-detect)
      --height <px>      Override viewport height (default: auto-detect)
      --format <fmt>     png or jpg (default: inferred from -o or png)
      --quality <n>      JPEG quality 0-100 (default: 90)
  -h, --help             Show this help`);
}

function parseArgs(argv) {
  const args = { files: [], output: null, scale: 2, width: null, height: null, format: null, quality: 90 };
  let i = 0;
  while (i < argv.length) {
    const a = argv[i];
    if (a === "-h" || a === "--help") { usage(); process.exit(0); }
    else if (a === "-o" || a === "--output") { args.output = argv[++i]; }
    else if (a === "-s" || a === "--scale") { args.scale = Number(argv[++i]); }
    else if (a === "--width") { args.width = Number(argv[++i]); }
    else if (a === "--height") { args.height = Number(argv[++i]); }
    else if (a === "--format") { args.format = argv[++i]; }
    else if (a === "--quality") { args.quality = Number(argv[++i]); }
    else if (a.startsWith("-")) { console.error(`Unknown option: ${a}`); process.exit(1); }
    else { args.files.push(a); }
    i++;
  }
  if (args.files.length === 0) { usage(); process.exit(1); }
  return args;
}

function resolveOutput(inputFile, output, format, isBatch) {
  const ext = `.${format}`;
  const baseName = path.basename(inputFile, path.extname(inputFile)) + ext;

  if (!output) {
    // Default: same directory as input, same name, new extension
    return path.join(path.dirname(inputFile), baseName);
  }

  if (isBatch || output.endsWith("/") || output.endsWith(path.sep)) {
    // Output is a directory
    const dir = output;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, baseName);
  }

  // Check if output is an existing directory
  if (fs.existsSync(output) && fs.statSync(output).isDirectory()) {
    return path.join(output, baseName);
  }

  // Output is a file path
  return output;
}

function inferFormat(output, explicitFormat) {
  if (explicitFormat) return explicitFormat;
  if (output) {
    const ext = path.extname(output).toLowerCase().replace(".", "");
    if (ext === "jpg" || ext === "jpeg") return "jpeg";
    if (ext === "png") return "png";
  }
  return "png";
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const isBatch = args.files.length > 1;

  // For batch mode, output must be a directory (or omitted)
  if (isBatch && args.output && !args.output.endsWith("/") && !args.output.endsWith(path.sep)) {
    // Check if it's an existing directory
    if (!fs.existsSync(args.output) || !fs.statSync(args.output).isDirectory()) {
      // Treat as a directory to create
      if (!fs.existsSync(args.output)) fs.mkdirSync(args.output, { recursive: true });
    }
  }

  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  let exitCode = 0;

  for (const file of args.files) {
    const absFile = path.resolve(file);
    if (!fs.existsSync(absFile)) {
      console.error(`File not found: ${file}`);
      exitCode = 1;
      continue;
    }

    // Determine format for this file
    const format = isBatch ? (args.format || "png") : inferFormat(args.output, args.format);
    const puppeteerType = format === "jpeg" || format === "jpg" ? "jpeg" : "png";
    const outputPath = resolveOutput(absFile, args.output, puppeteerType === "jpeg" ? "jpg" : "png", isBatch);

    const page = await browser.newPage();

    // First pass: load at a large viewport to let the HTML render at its natural size
    await page.setViewport({ width: 3840, height: 2160, deviceScaleFactor: args.scale });
    await page.goto(`file://${absFile}`, { waitUntil: "networkidle0" });

    // Auto-detect dimensions from the document body
    const dims = await page.evaluate(() => {
      const body = document.body;
      const w = body.scrollWidth;
      const h = body.scrollHeight;
      return { width: w, height: h };
    });

    const width = args.width || dims.width;
    const height = args.height || dims.height;

    // Set viewport to exact dimensions and reload
    await page.setViewport({ width, height, deviceScaleFactor: args.scale });
    await page.goto(`file://${absFile}`, { waitUntil: "networkidle0" });

    const screenshotOpts = {
      path: outputPath,
      type: puppeteerType,
      clip: { x: 0, y: 0, width, height },
    };
    if (puppeteerType === "jpeg") {
      screenshotOpts.quality = args.quality;
    }

    await page.screenshot(screenshotOpts);
    await page.close();

    const actualW = width * args.scale;
    const actualH = height * args.scale;
    console.log(`${file} → ${outputPath} (${actualW}×${actualH}px, ${args.scale}x)`);
  }

  await browser.close();
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
