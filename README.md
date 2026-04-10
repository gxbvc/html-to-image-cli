# html-to-image

Convert HTML files to PNG/JPG images using Puppeteer. Dimensions are auto-detected from the HTML body.

## Install

```bash
cd ~/tools/html-to-image-cli
npm install
npm install -g .
```

## Usage

```bash
# Single file (output next to input as .png)
html-to-image page.html

# Explicit output path
html-to-image page.html -o screenshot.png

# JPEG output (format inferred from extension)
html-to-image page.html -o screenshot.jpg

# Batch: all HTML files → output directory
html-to-image *.html -o output/

# 1x scale instead of default 2x retina
html-to-image page.html --scale 1

# Override viewport dimensions (normally auto-detected from HTML body)
html-to-image page.html --width 1200 --height 630
```

## Options

| Flag | Default | Description |
|---|---|---|
| `-o, --output` | `<input>.png` | Output file or directory |
| `-s, --scale` | `2` | Device scale factor (2 = retina) |
| `--width` | auto | Override viewport width |
| `--height` | auto | Override viewport height |
| `--format` | `png` | `png` or `jpg` (also inferred from `-o` extension) |
| `--quality` | `90` | JPEG quality (ignored for PNG) |

## How dimensions work

The tool loads the HTML in a large viewport, measures `document.body.scrollWidth` and `scrollHeight`, then re-renders at exactly those dimensions. Your HTML controls its own canvas size — just set `width` and `height` on `body` in CSS.
