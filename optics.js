// Optics for split (over-under) photographs behind a dome port. Pure functions, no DOM.
// Classic script (global `Optics`) so file:// works; also CommonJS for `node test_optics.js`.
//
// Conventions
//   Distances are meters from the dome's center of curvature, where the lens entrance pupil is assumed to sit.
//   Focal lengths and sensor sizes are millimeters. "Diopter" means 1 / distance in meters.
//   A lens focus scale reads from the sensor, so `pupilToSensor` converts between the scale and the optics.
//
// Model (idealized, stated on the page)
//   Concentric dome of outer radius R and wall thickness t: two paraxial refractions. With t = 0 it is a single
//   water-to-air refraction and has no power in air. Concentric, so the same maths holds along any ray through the center.
//   Rectilinear lens: surfaces of equal focus are planes, so off-axis points count by axial depth.
//   Fisheye lens: surfaces of equal focus are spheres about the pupil.
//   Blur is defocus and diffraction (Airy disk) combined by root sum of squares, in circles of confusion.

// Wrapped so these names stay out of the page's global scope.
const Optics = (() => {
const WATER_INDEX = { ocean: 1.339, fresh: 1.333 };  // 589 nm, 20 °C; ocean at 35 g/kg salinity
const DOME_INDEX = { acrylic: 1.491, glass: 1.517 };
const IN = 0.0254;
const RAD = Math.PI / 180;
const EPS = 1e-6;   // slack on every pass/fail comparison, so a value that is 1 by construction does not fail on rounding

// "Type" sizes are a naming convention (1-inch type has a 16 mm diagonal), not a measurement.
// fixed: built-in lens. focal (mm) is the real focal length when files record it, with proj as the fisheye projection that fits best.
// Otherwise equiv (mm) is a 35 mm equivalent. fovDiag (degrees) is the maker's published angle, kept for reference.
// focus 'fixed' means the camera cannot refocus; fixedFocus is then the distance it is set to.
// stops: the aperture settings of a built-in lens that has more than one. N is then the widest.
const SENSORS = [
  { key: 'phoneUW', name: 'Phone, ultra wide', w: 5.64, h: 4.23, mp: 12, pupilToSensor: 0.003,
    fixed: { name: 'iPhone 17 Pro / 18 Pro, ultra wide (13 mm equivalent)', projection: 'rect', equiv: 13, N: 2.2, focus: 'af', mfd: 0.02,
             note: 'Apple does not publish the sensor size. It is calculated from the 0.7 µm pixel size reported by DXOMark. Megapixels is the default 12 MP output, so the two-pixel standard means two output pixels. Minimum focus is an estimate.' } },
  { key: 'gopro', name: 'GoPro (1/1.9-inch type)', w: 6.24, h: 5.46, mp: 27, pupilToSensor: 0.004,
    fixed: { name: 'GoPro HERO13 Black', projection: 'fisheye', focal: 2.76, proj: 'gopro', fovDiag: 156, N: 2.5, focus: 'fixed', fixedFocus: null,
             note: 'The focal length is 2.76 mm and the projection is the lens\'s own. Both are worked out from the lens data that a HERO12 Black file shot in Wide carries, and HERO13 Black files record the same focal length (as 2.7 mm) and aperture. Together they give a diagonal angle of view of 157°, and GoPro publishes 156°. The sensor size is calculated from the 5568 × 4872 pixels of a photo and a pixel size of 1.12 µm, which is inferred from a teardown.' } },
  { key: 'action', name: 'Action cam (1/1.3-inch type)', w: 9.85, h: 7.38, mp: 40, pupilToSensor: 0.005,
    fixed: { name: 'DJI Osmo Action 5 Pro', projection: 'fisheye', focal: 3.33, proj: 'stereographic', fovDiag: 155, N: 2.8, focus: 'fixed', fixedFocus: 0.7,
             focusNote: 'DJI publishes a focus range of 0.35 m to ∞, which implies that it is focused at about 0.7 m.',
             note: 'The focal length is 3.33 mm, which is what Osmo Action 5 Pro files record. It has not been checked against a lens calibration. The projection is not known, and stereographic is used because it gives the angle of view closest to the published 155° (it gives 171° on the nominal sensor size). The sensor size is the nominal size for a 1/1.3-inch type.' } },
  { key: 'phone', name: 'Phone, main (1/1.3-inch type)', w: 9.84, h: 7.38, mp: 24, pupilToSensor: 0.005,
    fixed: { name: 'iPhone 17 Pro, main (24 mm equivalent)', projection: 'rect', equiv: 24, N: 1.78, focus: 'af', mfd: 0.15,
             note: 'Apple does not publish the sensor size. It is calculated from the 1.22 µm pixel size reported by DXOMark. Megapixels is the default 24 MP output, so the two-pixel standard means two output pixels. Minimum focus is an estimate.' } },
  { key: 'phone18', name: 'Phone, main, variable aperture (1/1.3-inch type)', w: 9.84, h: 7.38, mp: 24, pupilToSensor: 0.005,
    fixed: { name: 'iPhone 18 Pro, main (24 mm equivalent)', projection: 'rect', equiv: 24, N: 1.48, stops: [1.48, 1.8, 2.8, 4], focus: 'af', mfd: 0.15,
             note: 'Apple does not publish the sensor size. DPReview reports that it is the same sensor as in the iPhone 17 Pro, with 1.22 µm pixels. The lens has four aperture settings (f/1.48, f/1.8, f/2.8, and f/4), which are from reviews and not from an Apple specification page that was read, and you can choose one under Lens. Megapixels is the default 24 MP output, so the two-pixel standard means two output pixels. Minimum focus is an estimate.' } },
  { key: 'one', name: '1-inch type', w: 13.2, h: 8.8, mp: 20, pupilToSensor: 0.04 },
  { key: 'mft', name: 'Micro Four Thirds', w: 17.3, h: 13.0, mp: 20, pupilToSensor: 0.08 },
  { key: 'apsc', name: 'APS-C', w: 23.5, h: 15.6, mp: 26, pupilToSensor: 0.09 },
  { key: 'ff', name: 'Full frame', w: 36, h: 24, mp: 45, pupilToSensor: 0.10 },
  { key: 'mf', name: 'Medium format (44 × 33)', w: 43.8, h: 32.9, mp: 100, pupilToSensor: 0.13 },
];
const FF_DIAG = Math.hypot(36, 24);

const diag = s => Math.hypot(s.w, s.h);
const cropFactor = s => FF_DIAG / diag(s);

// --- Dome ---------------------------------------------------------------------------------------

/**
 * Where the dome puts an object: distance of its virtual image from the dome center.
 * dome = { R: outer radius, t: wall thickness, ng: wall index }. nObj is the index the object sits in (water, or 1 for air).
 * Each surface obeys n1/u + n2/s = (n2 − n1)/r, with u and s measured from that surface.
 */
function domeImage(d, dome, nObj) {
  const { R, t = 0, ng = DOME_INDEX.acrylic } = dome, R2 = R - t;
  const u = d === Infinity ? Infinity : d - R;
  // An object touching the dome (or, as a clamp, inside it) is imaged by the inner surface alone.
  const s1 = u <= 0 ? 0 : ng / ((ng - nObj) / R - nObj / u);       // image formed by the outer surface, inside the wall
  const inv = (1 - ng) / R2 - ng / (t - s1);                       // 1/s2 at the inner surface; negative means virtual
  return inv >= -1e-12 ? Infinity : R2 + 1 / -inv;
}

/** Inverse of domeImage: the object distance whose virtual image is at v. Infinity when v is at or beyond the image of infinity. */
function domeObject(v, dome, nObj) {
  const { R, t = 0, ng = DOME_INDEX.acrylic } = dome, R2 = R - t;
  if (v === Infinity || v >= domeImage(Infinity, dome, nObj)) return Infinity;
  if (v <= domeImage(R, dome, nObj)) return R;                     // closer than the image of an object touching the dome
  const u2 = ng / ((1 - ng) / R2 + 1 / (v - R2));                  // object for the inner surface
  const k = (ng - nObj) / R - ng / (t - u2);                       // nObj / u at the outer surface
  return k <= 1e-12 ? Infinity : Math.max(R + nObj / k, R);
}

/** Thin-dome shorthands, underwater. */
const virtualDistance = (d, R, n) => domeImage(d, { R }, n);
const realDistance = (v, R, n) => domeObject(v, { R }, n);

// --- Lens ---------------------------------------------------------------------------------------

/** Actual focal length (mm) giving the same diagonal angle on this sensor as `equiv` mm does on full frame. */
const focalFromEquiv = (equiv, s) => equiv / cropFactor(s);

/** Rectilinear angle of view in degrees across an image dimension of `size` mm. */
const rectFov = (f, size) => 2 * Math.atan(size / (2 * f)) / RAD;

// Fisheye projections: image radius r (in focal lengths) at angle θ off axis, and the inverse.
// They share a focal length on axis, so depth of field there is the same and only the angle of view differs.
// Off axis the local image scale differs (a stereographic lens magnifies by 1.6× at 75° off axis and 2× at 90°), which changes corner blur. Not modeled.
const PROJECTIONS = {
  equisolid:     { r: t => 2 * Math.sin(t / 2), t: r => 2 * Math.asin(Math.min(r / 2, 1)) },   // most fisheyes
  equidistant:   { r: t => t,                   t: r => r },
  stereographic: { r: t => 2 * Math.tan(t / 2), t: r => 2 * Math.atan(r / 2) },
  // GoPro's Wide lens (HERO11 to HERO13 Black): r = k·tan(θ/k) with k = 2.65, fitted to the lens polynomial in a HERO12 Black file.
  // It lies between stereographic (k = 2) and equidistant (k → ∞).
  gopro:         { r: t => 2.65 * Math.tan(t / 2.65), t: r => 2.65 * Math.atan(r / 2.65) },
};

/** Fisheye angle of view in degrees across `size` mm, limited to what the lens projects. */
function fisheyeFov(f, size, projection = 'equisolid', maxFov = 180) {
  return Math.min(2 * PROJECTIONS[projection].t(size / (2 * f)) / RAD, maxFov);
}

/** Fisheye focal length (mm) that puts `fov` degrees across `size` mm. */
const fisheyeFocalFromFov = (fov, size, projection = 'equisolid') => size / (2 * PROJECTIONS[projection].r(fov * RAD / 2));

/** How a 180° fisheye image circle sits on the sensor. */
function fisheyeCoverage(f, s, projection = 'equisolid') {
  const r = f * PROJECTIONS[projection].r(Math.PI / 2);   // image radius at 90° off axis
  if (r <= s.h / 2) return 'circular';
  if (r >= diag(s) / 2 * 0.97) return 'diagonal';
  return 'cropped circle';
}

/**
 * Circle of confusion in mm.
 *   classic: diagonal / 1500.
 *   pixel:   two pixel pitches of the sensor.
 *   view:    from how the picture is looked at. view = { px: screen diagonal in pixels, inches: screen diagonal,
 *            dist: viewing distance in meters, acuity: smallest angle the viewer resolves, in arcminutes }.
 *            The allowed blur, as a fraction of the picture diagonal, is the larger of what the eye resolves
 *            (acuity × distance / screen diagonal) and two screen pixels. Assumes the picture fills the screen diagonal.
 */
const ARCMIN = Math.PI / 180 / 60;
function viewingFraction(view) {
  const eye = (view.acuity ?? 1) * ARCMIN * view.dist / (view.inches * IN), display = 2 / view.px;
  return { eye, display, fraction: Math.max(eye, display), limitedBy: eye >= display ? 'eye' : 'display' };
}
function circleOfConfusion(s, mode = 'classic', mp = s.mp, view) {
  if (mode === 'pixel') return 2 * Math.sqrt(s.w * s.h / (mp * 1e6));
  if (mode === 'view') return diag(s) * viewingFraction(view).fraction;
  return diag(s) / 1500;
}

/**
 * Half-width of the sharp zone in diopters for a thin lens focused at optical distance `s` meters.
 * Exact thin-lens blur: b = (f²/N) · |1/x − 1/s| · s/(s − f), so the tolerance is N·c·(s − f)/(f²·s).
 */
function dofTolerance(fMm, N, cocMm, s = Infinity) {
  const f = fMm / 1000, c = cocMm / 1000;
  const k = s === Infinity ? 1 : Math.max(s - f, 0) / s;
  return N * c * k / (f * f);
}

/**
 * Diffraction at effective aperture N, green light (0.55 µm).
 * `airy` is the Airy disk diameter to its first dark ring, 2.44·λ·N. How much of it to count as blur is a judgment call,
 * because the Airy pattern is bright in the middle and a defocus blur is an even disk. Two conventions:
 *   'mtf'  (default) 1.75·λ·N: the even disk that loses contrast at the same rate as the Airy pattern (equal MTF50:
 *          a disk of diameter c is at 50% at 0.705/c, diffraction at 0.404/(λN)).
 *   'airy' 2.44·λ·N: the whole disk, about N/750 mm, as in Hansma, "View Camera Focusing in Practice" (Photo Techniques, 1996).
 * `ratio` is the blur in circles of confusion, `soft` when it is more than 1, and `limitN` the aperture where it is 1.
 */
const DIFFRACTION_BLUR = { mtf: 1.75, airy: 2.44 };
function diffraction(N, cocMm, mode = 'mtf') {
  const perStop = DIFFRACTION_BLUR[mode] * 0.00055;                // mm of diffraction blur per unit of f-number
  return { airy: 2.44 * 0.00055 * N, blur: perStop * N, ratio: perStop * N / cocMm, soft: perStop * N > cocMm, limitN: cocMm / perStop };
}

/**
 * Defocus blur and diffraction blur as one number, each in circles of confusion: root sum of squares.
 * This is the usual approximation for two independent blurs (the true combination depends on the shape of each).
 */
const totalBlur = (defocus, diffractionRatio) => Math.hypot(defocus, diffractionRatio);

// --- Whole setup --------------------------------------------------------------------------------

const DEFAULTS = {
  sensor: 'ff', mp: null,
  sensorW: null, sensorH: null,   // a named camera's own sensor size in mm, in place of the nominal size for `sensor`
  stopMin: null, stopMax: null,   // solver: the widest and smallest f-numbers the lens has (null: every marked stop)
  lens: 'rect',            // 'rect' | 'fisheye' | 'fixed' (built-in lens of the chosen camera)
  equiv: 16,               // rect: 35 mm equivalent focal length
  focal: 15,               // fisheye: actual focal length in mm
  tc: false,               // 1.4x teleconverter (fisheye)
  projection: 'equisolid', // fisheye mapping: 'equisolid' | 'equidistant' | 'stereographic' | 'gopro'
  N: 8,
  domeIn: 10, radiusIn: null,   // radiusIn overrides the hemisphere assumption (radius = diameter / 2)
  wallMm: 0, material: 'acrylic',   // wall thickness 0 is the thin-dome model
  water: 'ocean',
  diopter: 0,
  fixedFocus: null,        // fixed-focus cameras: distance from the sensor they are set to. null uses the camera's default
  focusMode: 'scale',      // 'scale': focus scale reads focusDist. 'under' / 'top': focused on a subject at focusDist
  focusDist: 0.5,          // scale: meters from the sensor. under / top: meters from the dome center
  cocMode: 'classic',      // 'classic' | 'pixel' | 'view'
  viewPx: 4406, viewIn: 27, viewDist: 0.6, acuity: 1,   // 'view': 27-inch 4K screen at 0.6 m, 1 arcminute (20/20 vision)
  okLevel: 1.5,            // verdict: sharp up to 1 circle of confusion, OK up to this many, soft beyond
  favor: 'none',           // solver: 'none' wants both halves sharp. 'under' / 'top' wants that half sharp and the other OK
  diffOn: true,            // count diffraction in the blur number. Off: defocus only, diffraction reported separately
  diffMode: 'mtf',         // how much of the Airy disk counts as blur: 'mtf' | 'airy'
  mfd: 0.25,               // lens minimum focus distance, meters from the sensor
  pupilToSensor: null,
  underSubject: 1.5,       // meters from the dome center, used for the verdict and solver
  topSubject: Infinity,
};

function resolve(setup) {
  const S = { ...DEFAULTS, ...setup };
  const base = SENSORS.find(x => x.key === S.sensor);
  if (!base) throw new Error('unknown sensor ' + S.sensor);
  const sensor = S.sensorW && S.sensorH ? { ...base, w: S.sensorW, h: S.sensorH } : base;
  const n = WATER_INDEX[S.water];
  const R = (S.radiusIn ?? S.domeIn / 2) * IN;
  const dome = { R, t: Math.min(S.wallMm / 1000, R * 0.5), ng: DOME_INDEX[S.material] };
  const offset = S.pupilToSensor ?? sensor.pupilToSensor;
  const view = { px: S.viewPx, inches: S.viewIn, dist: S.viewDist, acuity: S.acuity };
  const coc = circleOfConfusion(sensor, S.cocMode, S.mp ?? sensor.mp, view);
  const cocOther = circleOfConfusion(sensor, S.cocMode === 'pixel' ? 'classic' : 'pixel', S.mp ?? sensor.mp);   // a second standard, for comparison
  // A built-in fisheye has its own projection unless the setup names one.
  const proj = setup?.projection ?? ((S.lens === 'fixed' && base.fixed?.proj) || S.projection);
  let f, N = S.N, projection, mfd = S.mfd, fixedFocus = null, lensName = null;
  if (S.lens === 'fixed') {
    const L = sensor.fixed;
    if (!L) throw new Error(sensor.name + ' has no built-in lens');
    projection = L.projection; N = L.stops?.includes(S.N) ? S.N : L.N; lensName = L.name;
    f = L.focal ?? (L.equiv ? focalFromEquiv(L.equiv, sensor) : fisheyeFocalFromFov(L.fovDiag, diag(sensor), proj));
    if (L.focus === 'fixed') {
      // The distance the camera is set to is a property of the camera, so it must not move with the sharpness standard.
      // In order: the setup's own value, the maker's figure, then the classic hyperfocal distance (diagonal / 1500 of the
      // nominal sensor, defocus only), which is the usual choice when a maker publishes nothing.
      const fEq = L.focal ?? fisheyeFocalFromFov(L.fovDiag, diag(base));
      fixedFocus = S.fixedFocus ?? L.fixedFocus ?? (1 / dofTolerance(fEq, N, circleOfConfusion(base)) + fEq / 1000 + offset);   // exact thin-lens hyperfocal
    } else mfd = L.mfd;
  } else if (S.lens === 'fisheye') {
    projection = 'fisheye'; f = S.focal * (S.tc ? 1.4 : 1); N = S.N * (S.tc ? 1.4 : 1);
  } else {
    projection = 'rect'; f = focalFromEquiv(S.equiv, sensor);
  }
  const fov = projection === 'rect'
    ? { d: rectFov(f, diag(sensor)), h: rectFov(f, sensor.w), v: rectFov(f, sensor.h) }
    : { d: fisheyeFov(f, diag(sensor), proj), h: fisheyeFov(f, sensor.w, proj), v: fisheyeFov(f, sensor.h, proj) };
  return { S, sensor, n, R, dome, offset, coc, cocOther, f, N, projection, proj, mfd, fixedFocus, lensName, fov,
           corner: Math.min(fov.d / 2, 89) * RAD, vInf: domeImage(Infinity, dome, n) };
}

/** Angle off axis (radians) imaged at radius rMm from the frame center, or null outside what the lens projects. */
function fieldAngle(m, rMm) {
  if (m.projection === 'rect') return Math.atan(rMm / m.f);
  const t = PROJECTIONS[m.proj].t(rMm / m.f);
  return t > Math.PI / 2 + 1e-9 || (m.proj === 'equisolid' && rMm / m.f > 2 * Math.SQRT1_2 + 1e-9) ? null : t;
}

/** Focus diopter a point demands. `d` is its distance from the dome center, `theta` its angle off axis. */
function demand(m, medium, d, theta = 0) {
  const x = domeImage(d, m.dome, medium === 'under' ? m.n : 1);
  if (x === Infinity) return 0;
  return 1 / (m.projection === 'rect' ? x * Math.cos(theta) : x);
}

/** Diopters the lens can be focused at: [far end, near end], including the diopter. */
function focusRange(m) {
  const P = m.S.diopter;
  const closest = 2 * m.f / 1000;                              // a floor: focus nearer than two focal lengths (1:1) is not allowed, which keeps the blur finite
  if (m.fixedFocus != null) { const F = 1 / Math.max(m.fixedFocus - m.offset, closest) + P; return [F, F]; }
  return [P, P + 1 / Math.max(m.mfd - m.offset, closest)];
}

/**
 * Close focus raises the effective f-number: N·s/(s − f) for a lens focused at s. The depth of field formula already
 * has this factor, and diffraction is given the same one. It is 1.03 for a 15 mm lens focused at 0.5 m.
 */
function bellows(m, F) {
  const scale = F - m.S.diopter, f = m.f / 1000;
  return scale > 0 ? 1 / Math.max(1 - f * scale, 0.05) : 1;
}

/**
 * Zone for a lens focused at diopter F: limits in diopters and as distances in each medium.
 * `tol` is the defocus tolerance alone. `diff` is diffraction blur in circles of confusion, which is the least blur anywhere
 * (0 when the setup has diffraction switched off).
 * `half(level)` is the half-width in diopters inside which total blur stays under `level` circles of confusion, or null
 * when diffraction alone is already more than that. The sharp zone is level 1.
 */
function zone(m, F) {
  const scale = F - m.S.diopter;                               // what the lens alone is focused at
  const tol = dofTolerance(m.f, m.N, m.coc, scale > 0 ? 1 / scale : Infinity);
  const diff = m.S.diffOn ? diffraction(m.N * bellows(m, F), m.coc, m.S.diffMode).ratio : 0;
  const half = (level = 1) => level > diff ? tol * Math.sqrt(level * level - diff * diff) : null;
  const dist = D => (D <= 1e-9 ? Infinity : 1 / D);
  // Limits as distances from the lens (virtual-image space). Null when nothing is within `level`.
  const limits = (level = 1) => { const h = half(level); return h == null ? null : { near: dist(F + h), far: dist(F - h) }; };
  // Real distances along a ray at `theta` off axis. A rectilinear lens holds focus on planes, so the ray meets them farther out.
  const at = (theta = 0, level = 1) => {
    const k = m.projection === 'rect' ? Math.cos(theta) : 1, L = limits(level);
    const side = nObj => ({ near: L ? domeObject(L.near / k, m.dome, nObj) : Infinity, far: L ? domeObject(L.far / k, m.dome, nObj) : Infinity,
                            focus: domeObject(dist(F) / k, m.dome, nObj) });
    return { top: side(1), under: side(m.n) };
  };
  const L1 = limits(1), h1 = half(1) ?? 0;
  return { F, tol, diff, half, limits, empty: !L1, nearD: F + h1, farD: F - h1, ...at(0), at, focusV: dist(F),
           nearV: L1 ? L1.near : Infinity, farV: L1 ? L1.far : Infinity,
           scaleDist: scale > 1e-9 ? 1 / scale + m.offset : Infinity };
}

/** Evaluate a setup: where it is focused, what is sharp in each half, and a verdict per point. */
function evaluate(setup) {
  const m = resolve(setup), S = m.S;
  const [Fmin, Fmax] = focusRange(m);
  let wanted;
  if (m.fixedFocus != null) wanted = Fmin;
  else if (S.focusMode === 'under') wanted = demand(m, 'under', S.focusDist);
  else if (S.focusMode === 'top') wanted = demand(m, 'top', S.focusDist);
  else wanted = (S.focusDist === Infinity ? 0 : 1 / Math.max(S.focusDist - m.offset, 2 * m.f / 1000)) + S.diopter;
  const F = Math.min(Math.max(wanted, Fmin), Fmax);
  const z = zone(m, F);
  const levelOf = b => b <= 1 + EPS ? 'sharp' : b <= S.okLevel + EPS ? 'ok' : 'soft';
  const worse = (a, b) => ['sharp', 'ok', 'soft'][Math.max(['sharp', 'ok', 'soft'].indexOf(a.level), ['sharp', 'ok', 'soft'].indexOf(b.level))];
  const point = (label, medium, d, theta) => {
    const D = demand(m, medium, d, theta);
    const defocus = Math.abs(D - F) / z.tol;                   // defocus blur diameter in circles of confusion
    const blur = totalBlur(defocus, z.diff);                   // with diffraction
    return { label, medium, D, defocus, blur, sharp: blur <= 1 + EPS, level: levelOf(blur) };
  };
  // Total blur (in circles of confusion) of a point `d` from the dome center and `theta` off axis.
  const blurOf = (medium, d, theta = 0) => totalBlur(Math.abs(demand(m, medium, d, theta) - F) / z.tol, z.diff);
  // The same for each subject, if it sat `theta` off axis at the same distance from the camera.
  const blurAt = (medium, theta) => blurOf(medium, medium === 'under' ? S.underSubject : S.topSubject, theta);
  const points = [
    point('Underwater subject, center', 'under', S.underSubject, 0),
    point('Underwater subject, corner', 'under', S.underSubject, m.corner),
    point('Topside, center', 'top', S.topSubject, 0),
    point('Topside, corner', 'top', S.topSubject, m.corner),
  ];
  return { ...m, focusLimits: [Fmin, Fmax], wanted, clamped: Math.abs(wanted - F) > 1e-9,
           needsCloser: wanted > Fmax + 1e-9, needsFarther: wanted < Fmin - 1e-9,
           zone: z, points, blurOf, blurAt, levelOf, centerLevel: worse(points[0], points[2]), cornerLevel: worse(points[1], points[3]), allSharp: points.every(p => p.sharp),
           centerSharp: points[0].sharp && points[2].sharp, cornerSharp: points[1].sharp && points[3].sharp, diffraction: diffraction(m.N * bellows(m, F), m.coc, S.diffMode),   // at the effective aperture for this focus
           coverage: m.projection === 'fisheye' ? fisheyeCoverage(m.f, m.sensor, m.proj) : null };
}

const STOPS = [1.4, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 25, 29, 32];

/**
 * Best focus and widest aperture for the verdict points: center and corners, or center only.
 * Each point has a blur limit: 1 circle of confusion (sharp), or `okLevel` for the half that is not favored when
 * `favor` is 'under' or 'top'. A setup's score is its worst blur as a share of that point's limit, so 1 or less passes.
 * For each marked stop the focus with the lowest score is found by search, and the widest stop that passes is the answer.
 * Blur is defocus (falls as the lens is stopped down) combined with diffraction (rises), so some setups never pass.
 * `N` is the widest marked stop that passes, or null. `best` is the marked stop with the lowest score.
 * `Nfree` is the answer if the lens could focus anywhere, so `Nfree !== N` means the lens's focus range cost aperture.
 * `under` and `top` are the worst blur in each half for the stop returned (N, or best.N when nothing passes).
 * `Ndefocus` and `Nexact` are the closed-form answers when every point has a limit of 1: the aperture depth of field
 * alone needs, and the smaller root of (Ndefocus/N)² + (N/limitN)² = 1 (null when there is none). They leave out the
 * close-focus factor on diffraction, so they sit a few percent below the search.
 * With `keepN` the only aperture tried is the one the setup has, so the answer is the best focus at that aperture.
 */
function solve(setup, corners = true, keepN = false) {
  const m = resolve(setup), S = m.S;
  const pts = [0, ...(corners ? [m.corner] : [])].flatMap(t => [
    { medium: 'under', D: demand(m, 'under', S.underSubject, t) }, { medium: 'top', D: demand(m, 'top', S.topSubject, t) }]);
  const limit = p => S.favor === 'none' || S.favor === p.medium ? 1 : S.okLevel;
  const lo = Math.min(...pts.map(p => p.D)), hi = Math.max(...pts.map(p => p.D));
  const [Fmin, Fmax] = focusRange(m), clamp = F => Math.min(Math.max(F, Fmin), Fmax);
  const limitN = S.diffOn ? diffraction(1, m.coc, S.diffMode).limitN : Infinity;
  const tolAt = (F, N) => { const scale = F - S.diopter; return dofTolerance(m.f, N, m.coc, scale > 0 ? 1 / scale : Infinity); };
  const blurs = (F, N) => pts.map(p => totalBlur(Math.abs(p.D - F) / tolAt(F, N), N * bellows(m, F) / limitN));   // N is the effective aperture at infinity
  const score = (F, N) => Math.max(...blurs(F, N).map((b, i) => b / limit(pts[i])));
  const bestF = (N, a, b) => {                                 // the score has one minimum between the nearest and farthest demand
    for (let i = 0; i < 80; i++) { const p = a + (b - a) / 3, q = b - (b - a) / 3; if (score(p, N) < score(q, N)) b = q; else a = p; }
    return (a + b) / 2;
  };
  const tcK = S.lens === 'fisheye' && S.tc ? 1.4 : 1;          // marked aperture differs from effective with a TC
  const fixedN = S.lens === 'fixed';
  const stops = keepN ? [fixedN ? m.N : S.N] : stopList(m), eff = x => fixedN ? x : x * tcK;
  const tried = stops.map(x => { const F = bestF(eff(x), clamp(lo), clamp(hi)); return { x, F, score: score(F, eff(x)) }; });
  const pass = tried.find(t => t.score <= 1 + EPS) ?? null, bestT = tried.reduce((p, c) => c.score < p.score ? c : p);
  const pick = pass ?? bestT, F = pick.F, bl = blurs(F, eff(pick.x));
  // The same search with no limit on where the lens can focus, to tell whether the focus range cost anything.
  const free = stops.find(x => score(bestF(eff(x), lo, hi), eff(x)) <= 1 + EPS) ?? null;
  const worst = medium => Math.max(...bl.filter((_, i) => pts[i].medium === medium));
  const scale = F - S.diopter;
  const Ndefocus = Math.max(hi - clamp((lo + hi) / 2), clamp((lo + hi) / 2) - lo) / tolAt(clamp((lo + hi) / 2), 1);
  const disc = 1 - 4 * (Ndefocus / limitN) ** 2;
  const Nexact = !S.diffOn ? Ndefocus : disc >= 0 ? limitN * Math.sqrt((1 - Math.sqrt(disc)) / 2) : null;
  return { F, need: Math.max(hi - F, F - lo), span: [lo, hi], Ndefocus, Nexact, N: pass ? pass.x : null, Nfree: free,
           best: { N: bestT.x, blur: Math.max(...blurs(bestT.F, eff(bestT.x))), score: bestT.score }, possible: pass != null,
           under: worst('under'), top: worst('top'),
           diffraction: diffraction(eff(pick.x) * bellows(m, F), m.coc, S.diffMode),   // of the returned aperture, for a warning when it is not counted
           scaleDist: scale > 1e-9 ? 1 / scale + m.offset : Infinity,
           focusUnder: domeObject(F > 0 ? 1 / F : Infinity, m.dome, m.n), focusTop: domeObject(F > 0 ? 1 / F : Infinity, m.dome, 1),
           limitedByLens: Math.abs(F - bestF(eff(pick.x), lo, hi)) > 1e-4 };
}

/** The marked apertures a setup can be set to: a built-in lens's own settings, or the marked stops inside a named lens's range. */
function stopList(m) {
  const S = m.S;
  if (S.lens === 'fixed') return m.sensor.fixed.stops ?? [m.N];
  const inRange = STOPS.filter(x => x >= (S.stopMin ?? 0) - 1e-9 && x <= (S.stopMax ?? Infinity) + 1e-9);
  return inRange.length ? inRange : STOPS;
}

/**
 * Best focus at the aperture the setup already has.
 * With `depth` false it is the focus with the least blur for the two subjects (the solver, held to one aperture).
 * With `depth` true it is the focus with the deepest sharp zone: topside infinity sits at the far sharp limit, which is
 * the hyperfocal setting, so the zone reaches as close as it can. If that would leave underwater infinity outside the
 * zone, the focus is the one that is best for infinity in both halves.
 * The corners are counted when they can pass, and otherwise only the center is.
 */
function optimizeFocus(setup, depth = false) {
  const s = depth ? { ...setup, underSubject: Infinity, topSubject: Infinity, favor: 'none' } : setup;
  const all = solve(s, true, true), r = all.possible ? all : solve(s, false, true);
  const m = resolve(setup), [Fmin, Fmax] = focusRange(m), clamp = F => Math.min(Math.max(F, Fmin), Fmax);
  let F = r.F;
  if (depth) {
    let h = 0;                                                 // the half-width depends a little on the focus, so iterate F = half(F)
    for (let i = 0; i < 20 && h != null; i++) h = zone(m, clamp(h)).half(1);
    F = Math.max(F, clamp(h ?? 0));
  }
  return { F, scaleDist: zone(m, F).scaleDist };
}

/**
 * Best aperture and focus together.
 * With `depth` false it is the solver's answer for the two subjects, with the corners counted when an aperture passes with
 * them and otherwise the center only. `N` is the widest aperture that passes, or the closest one when none does.
 * With `depth` true it is the marked aperture whose sharp zone is the widest in diopters, focused by `optimizeFocus(…, true)`.
 * Stopping down widens the zone until diffraction narrows it again (the half-width goes as N·√(1 − (N/limit)²), which peaks
 * at 0.71 of the aperture where diffraction alone reaches the sharp limit). With diffraction off it is the smallest aperture.
 */
function optimize(setup, depth = false) {
  if (!depth) {
    const all = solve(setup, true), r = all.possible ? all : solve(setup, false), pick = r.possible ? r : all;
    return { N: pick.N ?? pick.best.N, F: pick.F, scaleDist: pick.scaleDist, possible: pick.possible, corners: all.possible, under: pick.under, top: pick.top, diffraction: pick.diffraction,
             focusLimited: pick.possible ? pick.Nfree !== pick.N : pick.Nfree != null };   // the lens's focus range cost an aperture, or the answer
  }
  let best = null;
  for (const N of stopList(resolve(setup))) {
    const s = { ...setup, N }, F = optimizeFocus(s, true).F, z = zone(resolve(s), F), score = z.half(1) ?? -z.diff;
    if (!best || score > best.score + EPS) best = { N, F, scaleDist: z.scaleDist, zone: z, score };
  }
  return best;
}

return { WATER_INDEX, DOME_INDEX, SENSORS, PROJECTIONS, domeImage, domeObject, DEFAULTS, STOPS, IN, diag, cropFactor, virtualDistance, realDistance,
  focalFromEquiv, rectFov, fisheyeFov, fisheyeFocalFromFov, fisheyeCoverage, circleOfConfusion, viewingFraction, dofTolerance, diffraction, totalBlur,
  resolve, demand, fieldAngle, focusRange, bellows, zone, evaluate, solve, optimizeFocus, optimize };
})();
if (typeof module !== 'undefined') module.exports = Optics;
