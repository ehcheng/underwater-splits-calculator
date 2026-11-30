// Checks against hand-computed values. Run: node test_optics.js
const O = require('./optics.js');
const near = (a, b, tol, m) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${m}: got ${a}, want ${b} ± ${tol}`); };
const ok = (c, m) => { if (!c) throw new Error(m); };

// Dome: 10-inch hemisphere, R = 0.127 m, ocean n = 1.339.
const R = 0.127, n = 1.339;
near(O.virtualDistance(Infinity, R, n), R + R / 0.339, 1e-12, 'image of infinity = R + R/(n-1)');
near(O.virtualDistance(Infinity, R, n), 0.5016, 5e-4, 'image of infinity, 10-inch dome, about 0.50 m');
near(O.virtualDistance(R, R, n), R, 1e-12, 'object touching the dome images at the dome');
// Object 1 m from the surface: 1 / (0.339/0.127 + 1.339/1) = 0.2495 m from the surface.
near(O.virtualDistance(1 + R, R, n), R + 0.2495, 5e-4, 'object 1 m from the dome');
for (const d of [0.2, 0.5, 1, 3, 10, 100]) near(O.realDistance(O.virtualDistance(d, R, n), R, n), d, 1e-6 * d, 'round trip ' + d);
ok(O.realDistance(O.virtualDistance(Infinity, R, n), R, n) === Infinity, 'image of infinity maps back to infinity');
ok(O.realDistance(1, R, n) === Infinity, 'beyond the image of infinity is still infinity');
// A bigger dome pushes the virtual image out in proportion.
near(O.virtualDistance(Infinity, 0.2286, n) / O.virtualDistance(Infinity, R, n), 1.8, 1e-9, '18-inch vs 10-inch');
ok(O.virtualDistance(Infinity, R, 1.333) > O.virtualDistance(Infinity, R, n), 'fresh water images slightly farther');

// Thick dome: 10-inch acrylic with a 10 mm wall. Hand-traced: underwater infinity at 0.4514 m, air infinity at 4.51 m.
const thick = { R, t: 0.010, ng: 1.491 };
near(O.domeImage(Infinity, thick, n), 0.4514, 5e-4, 'thick dome, underwater infinity');
near(O.domeImage(Infinity, thick, 1), 4.51, 0.01, 'thick dome is a weak negative lens in air');
ok(O.domeImage(Infinity, { R, t: 0 }, 1) === Infinity, 'thin dome leaves air infinity at infinity');
near(O.domeImage(3, { R }, 1), 3, 1e-9, 'thin dome does nothing in air');
for (const d of [0.2, 1, 10]) for (const no of [1, n]) near(O.domeObject(O.domeImage(d, thick, no), thick, no), d, 1e-6 * d, 'thick round trip ' + d);
ok(O.domeObject(O.domeImage(Infinity, thick, n), thick, n) === Infinity, 'thick dome: image of infinity maps back');
// The gap between the two halves, in diopters, does not depend on the wall.
near(1 / O.domeImage(Infinity, thick, n) - 1 / O.domeImage(Infinity, thick, 1), 1 / O.virtualDistance(Infinity, R, n), 1e-9, 'split gap is wall-independent');
// Independent closed form (Abbe invariant, measured from the center): 1/v = 1/(n·d) − [(1/n − 1/ng)/R + (1/ng − 1)/R2].
for (const [no, d] of [[n, 0.2], [n, 1], [n, 30], [1, 0.5], [1, 5]]) {
  const want = 1 / (1 / (no * d) - ((1 / no - 1 / 1.491) / R + (1 / 1.491 - 1) / (R - 0.010)));
  near(O.domeImage(d, thick, no), want, 1e-9, 'thick dome against the closed form, d = ' + d);
}
// Close limit: an object touching a thick dome images at 0.1235 m, and anything the lens sees closer than that maps to the dome surface.
near(O.domeImage(R, thick, n), 0.12352, 1e-5, 'object touching a thick dome');
near(O.domeImage(R + 1e-9, thick, n), O.domeImage(R, thick, n), 1e-6, 'thick dome is continuous at its surface');
for (const v of [0.1175, 0.119, 0.1225]) ok(O.domeObject(v, thick, n) === R, 'image inside the wall band maps to the dome surface, not to infinity: ' + v);

// Sensors and lenses.
const ff = O.SENSORS.find(s => s.key === 'ff'), mft = O.SENSORS.find(s => s.key === 'mft');
near(O.cropFactor(ff), 1, 1e-12, 'full frame crop factor');
near(O.cropFactor(mft), 2.0, 0.01, 'Micro Four Thirds crop factor');
near(O.rectFov(16, O.diag(ff)), 107.0, 0.1, '16 mm on full frame, diagonal');
near(O.rectFov(O.focalFromEquiv(16, mft), O.diag(mft)), 107.0, 0.1, 'equivalent keeps the diagonal angle');
near(O.fisheyeFov(15, O.diag(ff)), 180, 1e-9, '15 mm equisolid fills the full frame diagonal (capped at 180)');
// Same 15 mm, other mappings: equidistant 2 × 21.63/15 rad = 165.3°, stereographic 4·atan(21.63/30) = 143.2°.
near(O.fisheyeFov(15, O.diag(ff), 'equidistant'), 165.3, 0.1, 'equidistant 15 mm');
near(O.fisheyeFov(15, O.diag(ff), 'stereographic'), 143.2, 0.1, 'stereographic 15 mm');
ok(O.fisheyeCoverage(8, ff) === 'circular', '8 mm on full frame is circular');
ok(O.fisheyeCoverage(15, ff) === 'diagonal', '15 mm on full frame is diagonal');
ok(O.fisheyeCoverage(8, mft) === 'diagonal', '8 mm on Micro Four Thirds is diagonal');
ok(O.fisheyeCoverage(3.5, mft) === 'circular', '3.5 mm on Micro Four Thirds is circular');
near(O.fisheyeFov(O.fisheyeFocalFromFov(156, 8.42), 8.42), 156, 1e-9, 'fisheye focal from angle round trip');
near(O.circleOfConfusion(ff), 0.02884, 1e-4, 'full frame diagonal / 1500');
near(O.circleOfConfusion(ff, 'pixel', 45), 2 * Math.sqrt(864 / 45e6), 1e-12, 'pixel circle of confusion');
// 16 mm f/8, c = 0.02884 mm: N·c/f² = 8 × 0.00002884 / 0.000256 = 0.901 diopters, hyperfocal 1.11 m.
near(O.dofTolerance(16, 8, O.circleOfConfusion(ff)), 0.9014, 1e-3, 'tolerance at infinity focus');
ok(O.dofTolerance(16, 8, 0.03, 0.5) < O.dofTolerance(16, 8, 0.03), 'tolerance shrinks slightly at close focus');

// Whole setup: full frame, 16 mm equivalent rectilinear, f/8, 10-inch dome, lens focused on the image of infinity.
const base = { sensor: 'ff', lens: 'rect', equiv: 16, N: 8, domeIn: 10, focusMode: 'under', focusDist: Infinity, underSubject: Infinity };
const e = O.evaluate(base);
near(e.zone.F, 1 / 0.5016, 2e-3, 'focused at about 1.99 diopters');
near(e.zone.scaleDist, 0.5016 + 0.10, 1e-3, 'focus scale reads from the sensor');
ok(e.zone.under.far === Infinity, 'underwater infinity is sharp');
ok(e.zone.top.far < 0.9 && e.zone.top.far > 0.8, 'topside is sharp only to about 0.85 m: ' + e.zone.top.far);
ok(!e.points[2].sharp, 'topside infinity is soft when focused for underwater infinity');
// Corner of a rectilinear lens: half diagonal 53.5°, axial depth 0.5016·cos = 0.298 m, 3.35 diopters.
near(e.points[1].D, 1 / (0.5016 * Math.cos(53.5 * Math.PI / 180)), 0.02, 'rectilinear corner demand');
ok(!e.points[1].sharp, 'rectilinear corner is soft at f/8 when center is focused');
// Same framing with a fisheye: corners demand what the center does.
const fe = O.evaluate({ ...base, lens: 'fisheye', focal: 15 });
near(fe.points[1].D, fe.points[0].D, 1e-12, 'fisheye corner demand equals center');
// Teleconverter: 1.4x focal, one stop lost.
const tc = O.evaluate({ ...base, lens: 'fisheye', focal: 15, tc: true });
near(tc.f, 21, 1e-9, 'teleconverter focal'); near(tc.N, 11.2, 1e-9, 'teleconverter aperture');

// Diopter: +2 on a lens set to infinity focuses at 0.5 m; the lens can no longer reach beyond that.
const dp = O.evaluate({ ...base, diopter: 2, focusMode: 'scale', focusDist: Infinity });
near(dp.zone.F, 2, 1e-12, '+2 at infinity focuses at 2 diopters');
ok(O.evaluate({ ...base, diopter: 4, focusMode: 'top', focusDist: Infinity }).needsFarther, '+4 cannot focus topside infinity');
// Minimum focus: 0.5 m from the sensor is 0.4 m from the pupil, 2.5 diopters; a subject 0.3 m from the center of a 6-inch dome needs 5.8.
const close = O.evaluate({ ...base, domeIn: 6, mfd: 0.5, focusDist: 0.3 });
ok(close.needsCloser && close.clamped, 'lens cannot focus close enough without a diopter');
ok(!O.evaluate({ ...base, domeIn: 6, mfd: 0.5, focusDist: 0.3, diopter: 4 }).needsCloser, '+4 brings it within reach');

// Solver: underwater and topside infinity, center only matters for a fisheye. Span 0 to 1.99, so focus 1.0, need 1.0.
const s = O.solve({ ...base, lens: 'fisheye', focal: 15 });
near(s.F, 0.997, 2e-3, 'solver focuses mid-span'); near(s.need, 0.997, 2e-3, 'solver tolerance needed');
// Tolerance per stop for 15 mm: 0.00002884/0.000225 = 0.128 diopters, less a little at close focus: defocus alone needs about f/7.9.
near(s.Ndefocus, 7.9, 0.1, 'aperture that defocus alone needs');
// With diffraction (limit f/30): x = (7.9/30)² = 0.0695, N = 30·sqrt((1 − sqrt(1 − 4x))/2) = 8.2, so f/9.
near(s.Nexact, 8.2, 0.1, 'aperture with diffraction counted');
ok(s.N === 9, 'solver picks f/9 for a 15 mm fisheye behind a 10-inch dome: ' + s.N);
const solved = O.evaluate({ ...base, lens: 'fisheye', focal: 15, N: s.N, focusMode: 'scale', focusDist: s.scaleDist });
ok(solved.allSharp, 'the solved setup passes its own verdict');
ok(O.solve({ ...base, lens: 'fisheye', focal: 15, domeIn: 18 }).N < s.N, 'a bigger dome allows a wider aperture');
ok(O.solve(base).Ndefocus > 1.5 * s.Ndefocus, 'rectilinear corners need far more depth of field than a fisheye');

// Built-in lenses.
const gp = O.evaluate({ sensor: 'gopro', lens: 'fixed', underSubject: 1 });
near(gp.N, 2.5, 1e-12, 'GoPro aperture'); near(gp.f, 2.76, 1e-12, 'GoPro focal length from its lens data');
// GoPro's own projection, r = 2.65·f·tan(θ/2.65), 2.76 mm, half diagonal 4.1458 mm: 2·2.65·atan(4.1458 / (2.76·2.65)) = 156.6°. The file says 156.5°.
near(gp.fov.d, 156.6, 0.1, 'GoPro diagonal angle with its own projection'); ok(gp.proj === 'gopro', 'built-in fisheye brings its projection');
ok(O.evaluate({ sensor: 'gopro', lens: 'fixed', diffOn: false }).zone.top.far === Infinity, 'fixed focus at hyperfocal reaches infinity (defocus only)');
// The distance a fixed-focus camera is set to belongs to the camera: it must not move with the sharpness standard.
// GoPro: f = 2.76 mm, f/2.5, c = 8.2916/1500 mm: f²/(N·c) + f + pupil offset = 0.5512 + 0.0028 + 0.004 = 0.558 m.
near(gp.fixedFocus, 0.558, 1e-3, 'GoPro assumed focus distance');
for (const o of [{ cocMode: 'view' }, { cocMode: 'pixel' }, { diffOn: false }, { diffMode: 'airy' }, { projection: 'stereographic' }])
  near(O.resolve({ sensor: 'gopro', lens: 'fixed', ...o }).fixedFocus, gp.fixedFocus, 1e-12, 'fixed focus does not depend on ' + Object.keys(o)[0]);
near(O.resolve({ sensor: 'action', lens: 'fixed' }).fixedFocus, 0.7, 1e-12, 'DJI focus from its published 0.35 m near limit');
near(O.resolve({ sensor: 'gopro', lens: 'fixed', fixedFocus: 0.5 }).fixedFocus, 0.5, 1e-12, 'fixed focus can be overridden');
// A projection named in the setup changes the angle of view and leaves the focal length alone: equidistant is 2·(4.1458 / 2.76) rad = 172.1°.
near(O.resolve({ sensor: 'gopro', lens: 'fixed', projection: 'equidistant' }).f, 2.76, 1e-12, 'GoPro focal length does not move with projection');
near(O.resolve({ sensor: 'gopro', lens: 'fixed', projection: 'equidistant' }).fov.d, 172.1, 0.1, 'GoPro diagonal angle, equidistant');
const ph = O.evaluate({ sensor: 'phone', lens: 'fixed' });
near(ph.fov.d, O.rectFov(24, O.diag(ff)), 1e-6, 'phone main matches 24 mm equivalent');
ok(O.SENSORS.every(x => x.fixed || x.pupilToSensor >= 0.04), 'interchangeable-lens sensors carry a pupil offset');

// Off-axis limits: a rectilinear lens focused at 2 diopters meets its focus plane farther out along a corner ray.
const e4 = O.evaluate({ ...base, focusMode: 'scale', focusDist: 0.4 });   // focused at 0.3 m from the pupil, inside the image of infinity
ok(isFinite(e4.zone.at(0.3).under.focus) && e4.zone.at(0.3).under.focus > e4.zone.under.focus, 'an off-axis ray reaches the focus plane farther out for a rectilinear lens');
near(fe.zone.at(fe.corner).top.near, fe.zone.top.near, 1e-12, 'fisheye limits are the same off axis');
const th = O.evaluate({ ...base, wallMm: 10 });
ok(th.vInf < e.vInf && th.zone.F > e.zone.F, 'thick wall pulls the virtual image and the focus setting closer');
near(O.solve({ ...base, lens: 'fisheye', focal: 15, wallMm: 10 }).need, s.need, 5e-3, 'wall thickness does not change the aperture needed');

// Diffraction: Airy disk 2.44 × 0.55 µm × N; 1.75 × 0.55 µm × N counted as blur. Full frame, classic circle of confusion 28.8 µm: blur equals it at f/30.
// Counting the whole Airy disk instead ('airy'), they are equal at f/21.5.
near(O.diffraction(22, O.circleOfConfusion(ff)).airy, 0.02952, 1e-5, 'Airy disk at f/22');
near(O.diffraction(8, O.circleOfConfusion(ff)).limitN, 30.0, 0.1, 'full frame diffraction limit');
near(O.diffraction(8, O.circleOfConfusion(ff), 'airy').limitN, 21.5, 0.1, 'full frame diffraction limit, whole Airy disk');
ok(O.solve({ ...base, lens: 'fisheye', focal: 15, diffMode: 'airy' }).Nexact > s.Nexact, 'counting the whole Airy disk needs a smaller aperture');
near(O.diffraction(22, O.circleOfConfusion(ff)).ratio, 0.734, 2e-3, 'f/22 on full frame is 0.73 circles of confusion');
ok(!O.evaluate({ ...base, N: 25 }).diffraction.soft && O.evaluate({ ...base, N: 32 }).diffraction.soft, 'full frame: f/25 passes, f/32 is diffraction-soft');
ok(O.evaluate({ ...base, N: 10, cocMode: 'pixel', mp: 45 }).diffraction.soft && !O.evaluate({ ...base, N: 8, cocMode: 'pixel', mp: 45 }).diffraction.soft, 'at two pixels on 45 MP, the limit is about f/9');
ok(O.evaluate({ ...base, sensor: 'mft', N: 16 }).diffraction.soft && !O.evaluate({ ...base, sensor: 'mft', N: 14 }).diffraction.soft, 'Micro Four Thirds: f/16 soft, f/14 passes');
ok(O.evaluate({ ...base, lens: 'fisheye', focal: 15, tc: true, N: 22 }).diffraction.soft, 'teleconverter counts: f/22 marked is f/31 in effect');
// Combined blur. A point with 0.6 of defocus totals hypot(0.6, 0.51) = 0.79.
near(O.totalBlur(0.6, 0.51), 0.787, 1e-3, 'root sum of squares');
const z11 = O.evaluate({ ...base, N: 22 }).zone;
// Focused at 0.5016 m with a 16 mm lens, the effective aperture is 22 / (1 − 0.016/0.5016) = f/22.7, so 0.734 becomes 0.758.
near(O.bellows(O.evaluate({ ...base, N: 22 }), 1 / 0.5016), 1.0329, 1e-3, 'close-focus factor');
near(z11.diff, 0.758, 2e-3, 'diffraction floor at f/22, focused close');
near(z11.half(1), z11.tol * Math.sqrt(1 - z11.diff ** 2), 1e-12, 'sharp zone is narrower than the defocus tolerance');
ok(z11.half(0.5) === null && z11.limits(0.5) === null, 'nothing is under 0.5 circles when diffraction alone is 0.76');
ok(z11.half(2) > z11.half(1), 'wider band at a looser level');
const e22 = O.evaluate({ ...base, sensor: 'mft', N: 22 });
ok(e22.zone.empty && e22.points.every(p => !p.sharp) && e22.points[0].blur >= e22.zone.diff, 'f/22 on Micro Four Thirds: nothing is sharp');
near(e.blurOf('under', Infinity, 0), e.zone.diff, 1e-9, 'at the focus distance, blur is diffraction alone');
// Rectilinear corners behind a 6-inch dome need more depth of field than diffraction allows: no aperture passes.
const imp = O.solve({ ...base, domeIn: 6 });
ok(!imp.possible && imp.N === null && imp.Nexact === null && imp.best.blur > 1, 'solver reports an impossible setup and its least blur');
near(imp.best.blur, Math.sqrt(2 * imp.Ndefocus * O.bellows(O.resolve({ ...base, domeIn: 6 }), imp.F) / 29.97), 0.02, 'least blur is sqrt(2 · Ndefocus / limitN), near N = sqrt(Ndefocus · limitN)');
ok(e.cocOther < e.coc && O.evaluate({ ...base, cocMode: 'pixel' }).cocOther > O.evaluate({ ...base, cocMode: 'pixel' }).coc, 'the other standard is carried along');
ok(!gp.diffraction.soft, 'GoPro at f/2.5 is not diffraction-limited');

// Center-only solve ignores the corners, so a rectilinear lens gets the fisheye's answer for the same focal length.
const rc = O.solve({ ...base, equiv: 15 }, false), fc = O.solve({ ...base, lens: 'fisheye', focal: 15 });
ok(rc.N === fc.N && O.solve({ ...base, equiv: 15 }).Ndefocus > rc.Ndefocus, 'center-only solve needs less aperture than center and corners');
const cs = O.evaluate({ ...base, equiv: 15, N: rc.N, focusMode: 'scale', focusDist: rc.scaleDist });
ok(cs.centerSharp && !cs.cornerSharp, 'center-only solution is sharp in the center and soft in the corners');
near(cs.blurAt('under', 0), cs.points[0].blur, 1e-12, 'blurAt on axis matches the center point');
near(cs.blurAt('under', cs.corner), cs.points[1].blur, 1e-12, 'blurAt at the corner matches the corner point');
// Field angles: the frame corner maps back to the corner angle; a circular fisheye projects nothing past 90°.
near(O.fieldAngle(e, O.diag(ff) / 2), e.corner, 1e-9, 'rectilinear corner angle');
const circ = O.evaluate({ ...base, lens: 'fisheye', focal: 8 });
ok(O.fieldAngle(circ, 8 * Math.SQRT2 * 0.99) < Math.PI / 2 && O.fieldAngle(circ, 12) === null, 'outside the image circle of an 8 mm fisheye');

// Viewing-based circle of confusion. 1 arcminute = 0.000290888 rad.
// 27-inch 4K (diagonal 4406 px, 0.6858 m) at 0.6 m: eye 0.000290888 × 0.6 / 0.6858 = 1/3929, two pixels = 1/2203. The screen limits it.
const v27 = O.viewingFraction({ px: 4406, inches: 27, dist: 0.6 });
near(1 / v27.eye, 3929, 3, 'eye limit, 27-inch at 0.6 m'); near(1 / v27.fraction, 2203, 1, '27-inch 4K is limited by its pixels'); ok(v27.limitedBy === 'display', 'display-limited');
near(O.circleOfConfusion(ff, 'view', 45, { px: 4406, inches: 27, dist: 0.6 }), 43.267 / 2203, 1e-4, 'full frame circle of confusion for a 27-inch 4K screen');
// 65-inch 8K (8812 px, 1.651 m) at 2.5 m: eye 0.000290888 × 2.5 / 1.651 = 1/2270, two pixels = 1/4406. The eye limits it.
const v8k = O.viewingFraction({ px: 8812, inches: 65, dist: 2.5 });
near(1 / v8k.fraction, 2270, 3, '65-inch 8K at 2.5 m'); ok(v8k.limitedBy === 'eye', 'eye-limited');
near(O.viewingFraction({ px: 8812, inches: 65, dist: 2.5, acuity: 2 }).eye, 2 * v8k.eye, 1e-12, 'acuity scales the eye limit');
// Diagonal / 1500 is 2.29 arcminutes at a viewing distance of one diagonal.
near(O.viewingFraction({ px: 1e9, inches: 40, dist: 40 * O.IN, acuity: 2.292 }).fraction, 1 / 1500, 1e-6, 'diagonal / 1500 as an angle');
const ev = O.evaluate({ ...base, cocMode: 'view' });
near(ev.coc, 0.01964, 1e-4, 'setup default viewing: 27-inch 4K at 0.6 m'); ok(ev.cocOther < ev.coc, 'two pixels is the comparison standard in viewing mode');

// Three-level verdict: sharp to 1, OK to okLevel (1.5), soft beyond.
const lv = O.evaluate({ ...base, lens: 'fisheye', focal: 15 });
ok(lv.levelOf(1) === 'sharp' && lv.levelOf(1.4) === 'ok' && lv.levelOf(1.6) === 'soft', 'levels at the default OK limit');
ok(O.evaluate({ ...base, okLevel: 2 }).levelOf(1.9) === 'ok', 'OK limit can be changed');
ok(lv.points[2].level === 'soft' && lv.centerLevel === 'soft', 'center level is the worse of its two points');
// Favoring a half: that half must be sharp, the other only OK. It never needs a smaller aperture than favoring neither.
const fb = { ...base, lens: 'fisheye', focal: 15, underSubject: 1.3, topSubject: 10 };
const fn = O.solve(fb), fu = O.solve({ ...fb, favor: 'under' }), ft = O.solve({ ...fb, favor: 'top' });
ok(fu.N < fn.N && ft.N < fn.N, 'favoring a half allows a wider aperture: ' + [fn.N, fu.N, ft.N]);
ok(fu.under <= 1.000001 && fu.top > 1 && fu.top <= 1.500001, 'favor underwater: underwater sharp, topside OK: ' + [fu.under, fu.top]);
ok(ft.top <= 1.000001 && ft.under > 1 && ft.under <= 1.500001, 'favor topside: topside sharp, underwater OK');
ok(fu.F > fn.F && ft.F < fn.F, 'focus moves toward the favored half');
const eu = O.evaluate({ ...fb, N: fu.N, focusMode: 'scale', focusDist: fu.scaleDist });
ok(eu.points[0].level === 'sharp' && eu.points[2].level === 'ok', 'the favored solution evaluates as sharp underwater and OK topside');

// Rounding must not turn a blur of exactly 1 into a fail, and focus closer than the lens allows must not give infinite blur.
const hy = O.evaluate({ sensor: 'gopro', lens: 'fixed', diffOn: false, topSubject: Infinity, underSubject: Infinity });
ok(hy.points[2].level === 'sharp', 'topside infinity is sharp at the hyperfocal distance: ' + hy.points[2].blur);
const cl = O.evaluate({ ...base, lens: 'fisheye', focal: 15, mfd: 0.1, focusMode: 'scale', focusDist: 0.1, topSubject: 10 });
ok(cl.zone.tol > 0 && cl.points.every(p => isFinite(p.blur)), 'focus at the lens: blur stays finite');
// The focus range only counts as costing aperture when the unrestricted answer is a different stop.
const fr = O.solve({ ...fb, mfd: 1.5 }), fr0 = O.solve(fb), fr3 = O.solve({ ...fb, mfd: 3 });
ok(fr.limitedByLens && fr.N > fr0.N && fr.Nfree === fr0.N && fr0.Nfree === fr0.N, 'Nfree is the stop an unrestricted lens would get: ' + [fr.N, fr.Nfree, fr0.N]);
ok(fr3.N === null && fr3.Nfree === fr0.N, 'not possible only because of the focus range');

// Diffraction switched off: blur is defocus alone, and the solver goes back to the depth-of-field answer.
const off = { ...base, lens: 'fisheye', focal: 15, diffOn: false }, so = O.solve(off);
near(so.Nexact, so.Ndefocus, 1e-12, 'off: the aperture needed is the defocus one'); ok(so.N === 8, 'off: f/8, not f/9: ' + so.N);
const eo = O.evaluate({ ...off, N: 22 });
ok(eo.zone.diff === 0 && eo.points.every(p => p.blur === p.defocus), 'off: total blur equals defocus');
near(eo.diffraction.ratio, 0.734 / (1 - 0.015 / 0.5016), 2e-3, 'off: diffraction is still reported');
const so6 = O.solve({ ...base, domeIn: 6, diffOn: false });
near(so6.diffraction.ratio, so6.N * O.bellows(O.resolve({ ...base, domeIn: 6 }), so6.F) / 29.97, 1e-3, 'off: solver result carries the diffraction blur of its own aperture: f/' + so6.N);

// Solver against brute force: for a spread of setups, no wider marked stop passes at any focus on a dense grid,
// and the solver's own answer passes when evaluated.
for (const su of [{ ...fb }, { ...fb, favor: 'under' }, { ...fb, favor: 'top', okLevel: 2 }, { ...fb, lens: 'rect', equiv: 20 }, { ...fb, sensor: 'mft', focal: 8, domeIn: 8, tc: true },
                  { ...fb, diopter: 2, mfd: 0.5 }, { ...fb, diffOn: false }, { ...fb, cocMode: 'view' }, { ...fb, sensor: 'apsc', focal: 10, diffMode: 'airy' }]) {
  const r = O.solve(su), m = O.resolve(su), [lo, hi] = O.focusRange(m), k = su.tc ? 1.4 : 1;
  const lim = p => !su.favor || su.favor === 'none' || p.medium === su.favor ? 1 : (su.okLevel ?? 1.5);
  const passes = N => { for (let i = 0; i <= 4000; i++) { const F = lo + (Math.min(hi, 8) - lo) * i / 4000, z = O.zone({ ...m, N: N * k }, F);
    if ([[0, 'under', su.underSubject], [0, 'top', su.topSubject], [m.corner, 'under', su.underSubject], [m.corner, 'top', su.topSubject]]
      .every(([t, medium, d]) => O.totalBlur(Math.abs(O.demand(m, medium, d, t) - F) / z.tol, z.diff) <= lim({ medium }) + 1e-9)) return true; } return false; };
  const want = O.STOPS.find(passes) ?? null;
  ok(r.N === want, 'solver agrees with brute force: got ' + r.N + ', want ' + want + ' for ' + JSON.stringify(su));
}

// A solver focus clamped to the lens's infinity stop must read ∞ on the focus scale, not 1 / rounding error.
ok(O.solve({ lens: 'fisheye', focal: 15, diopter: 2, underSubject: 0.127 + 1.2, topSubject: 0.127 + 10 }).scaleDist === Infinity, 'solver focus at the infinity stop reads Infinity');

// A named camera's own sensor size replaces the nominal one, and a lens's aperture range limits the solver.
near(O.resolve({ sensor: 'apsc', sensorW: 22.3, sensorH: 14.8 }).coc, Math.hypot(22.3, 14.8) / 1500, 1e-9, 'sensorW and sensorH set the circle of confusion');
{ const su = { lens: 'fisheye', focal: 15, underSubject: 0.127 + 1.2, topSubject: Infinity }, free = O.solve(su), held = O.solve({ ...su, stopMin: 4, stopMax: 8 });
  ok(free.N > 8 && held.N === null && held.best.N === 8, 'stopMax keeps the solver inside the lens\'s aperture range'); }

// A built-in lens with more than one aperture: the setup's N is used when it is one of the lens's settings, and the solver tries only those.
near(O.resolve({ sensor: 'phone18', lens: 'fixed' }).N, 1.48, 1e-12, 'variable-aperture phone defaults to its widest setting');
near(O.resolve({ sensor: 'phone18', lens: 'fixed', N: 4 }).N, 4, 1e-12, 'and takes one of its own settings');
near(O.resolve({ sensor: 'phone18', lens: 'fixed', N: 8 }).N, 1.48, 1e-12, 'but not a setting it does not have');
ok([1.48, 1.8, 2.8, 4].includes(O.solve({ sensor: 'phone18', lens: 'fixed', domeIn: 6, underSubject: 0.0762 + 1.2, topSubject: 0.0762 + 10 }).best.N), 'solver stays on the phone\'s aperture settings');

// Optimize focus at the aperture the setup has.
{
  const d = { sensor: 'ff', mp: 45, lens: 'fisheye', focal: 15, N: 16, domeIn: 8, focusMode: 'scale', focusDist: 0.75, underSubject: 0.1016 + 2, topSubject: 0.1016 + 10 };
  const at = (s, r) => O.evaluate({ ...s, focusDist: r.scaleDist });
  const subj = at(d, O.optimizeFocus(d));
  near(subj.points[0].blur, subj.points[2].blur, 1e-3, 'focus for the subjects: equal blur for both subjects');
  ok(subj.points[0].blur < O.evaluate(d).points[2].blur, 'focus for the subjects: better than the default focus');
  const deep = O.optimizeFocus(d, true), z = O.zone(O.resolve(d), deep.F);
  near(z.farD, 0, 1e-6, 'focus for depth: topside infinity is at the far sharp limit');
  ok(z.nearD > 1 / O.resolve(d).vInf, 'focus for depth: underwater infinity is inside the zone at f/16');
  const wide = { ...d, N: 5.6 }, w = O.optimizeFocus(wide, true), e = O.evaluate({ ...wide, focusDist: w.scaleDist, underSubject: Infinity, topSubject: Infinity });
  near(e.points[0].blur, e.points[2].blur, 1e-3, 'focus for depth at f/5.6: infinity is equally blurred in both halves');
  ok(O.solve(d, true, true).N === 16 || O.solve(d, true, true).best.N === 16, 'keepN tries only the aperture the setup has');
}
// Best aperture and focus together.
{
  const d = { sensor: 'ff', mp: 45, lens: 'fisheye', focal: 15, N: 16, domeIn: 8, focusMode: 'scale', focusDist: 0.75, underSubject: 0.1016 + 2, topSubject: 0.1016 + 10 };
  const subj = O.optimize(d), sol = O.solve(d, true);
  ok(subj.N === sol.N && subj.possible && subj.corners, 'optimize for the subjects is the solver with corners when that passes');
  near(subj.scaleDist, sol.scaleDist, 1e-9, 'optimize for the subjects: the solver\'s focus');
  const deep = O.optimize(d, true), half = N => { const s = { ...d, N }; return O.zone(O.resolve(s), O.optimizeFocus(s, true).F).half(1) ?? -1; };
  ok(O.STOPS.every(N => half(N) <= half(deep.N) + 1e-6), 'optimize for depth: no marked aperture has a wider sharp zone');
  const lim = O.diffraction(1, O.resolve(d).coc).limitN;
  ok(deep.N > lim * 0.55 && deep.N < lim * 0.9, 'optimize for depth: near 0.71 of the diffraction limit');
  ok(O.optimize({ ...d, diffOn: false, stopMax: 22 }, true).N === 22, 'optimize for depth without diffraction: the smallest aperture of the lens');
  ok([1.48, 1.8, 2.8, 4].includes(O.optimize({ sensor: 'phone18', lens: 'fixed', domeIn: 6, underSubject: 1.3, topSubject: 10 }, true).N), 'optimize for depth stays on the phone\'s aperture settings');
}
console.log('ok');
