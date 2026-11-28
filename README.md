# Underwater splits calculator

[![An underwater split (over/under) image of a domestic pig (Sus scrofa domestica) swimming in the Bahamas](hero.webp)](https://echeng.com/p/3670)

*An underwater split (over/under) image of a domestic pig (Sus scrofa domestica) swimming in the Bahamas. [Photograph by Eric Cheng](https://echeng.com/p/3670).*

An interactive page that shows what is sharp above and below the waterline in a split (over-under) photograph, for a given camera, lens, dome port, aperture, and focus setting.

It is live at https://echeng.com/f/splits.html.

[![The calculator with its default setup: a full-frame camera with a 15 mm fisheye behind an 8-inch dome at f/16](screenshot.png)](https://echeng.com/f/splits.html)

*The calculator with its default setup, which is a full-frame camera with a 15 mm fisheye behind an 8-inch dome at f/16.*

Nothing on the page was measured. It is paraxial thin-lens optics applied to a dome port. The "Shooting splits (education)" and "For agents" sections at the bottom of the page give the model, the formulas, the assumptions, and the sources.

## Running it

The whole page as one HTML file is attached to each [release](https://github.com/ehcheng/underwater-splits-calculator/releases). The latest is at https://github.com/ehcheng/underwater-splits-calculator/releases/latest/download/underwater-splits-calculator.html. Save it and open it in a browser.

From a copy of this repository, open `index.html` in a browser. Nothing needs to be installed or served.

`./build.sh` runs the tests and writes `index_standalone.html`, which is the same page as a single file with the scripts inlined. It needs Node and Python 3.

## Files

- `index.html`: the page (HTML, CSS, SVG, and plain JavaScript, with no dependencies).
- `optics.js`: all of the maths, as pure functions with no page code. The header comment states the model.
- `data/cameras.json`, `data/lenses.json`, `data/domes.json`: the named cameras, lenses, and domes in the Rig menus. Each number has a status and the URL it came from.
- `rigs.js`: the same data as one script, written by `build.sh`. It is checked in so that `index.html` works without a build.
- `test_optics.js`: checks against hand-computed values. `node test_optics.js` prints `ok`.
- `tools/check.sh`: page checks in headless Chrome on macOS. It runs every camera, lens, and dome through the page and takes wide and phone screenshots.

## Links

The setup is stored in the URL after `#`, so a link reproduces it. The "For agents" section of the page lists every parameter.

## License

Copyright 2026 Eric Cheng. The page, its code, and its data are licensed under the Creative Commons Attribution 4.0 International License (CC BY 4.0). The full text is in `LICENSE`.

You may copy, share, and adapt this work for any purpose if you credit Eric Cheng, link to https://echeng.com/f/splits.html and to the license, and say what you changed.

Product names and specifications in `data/` belong to their makers and are listed with their sources. The web fonts that the page loads are not part of it and have their own licenses.

The photograph at the top of this page (`hero.webp`) is not covered by that license. It is copyright Eric Cheng, all rights reserved. Its source is https://echeng.com/p/3670.
