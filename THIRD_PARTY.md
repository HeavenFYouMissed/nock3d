# Third-party code

| What | Where | Licence |
| --- | --- | --- |
| three.js (npm `three`): the renderer, and its GLTFExporter. | bundled in `dist/nock3d.js`; its vectors and curves also in `dist/check.mjs` | MIT. Text below. |
| Earcut 3.0.2 by Mapbox (github.com/mapbox/earcut), which three.js carries as `src/extras/lib/earcut.js`: cuts an outline into triangles. | in three.js, so bundled in `dist/nock3d.js` and `dist/check.mjs` | ISC, (c) 2024 Mapbox. Text below. |
| zod (npm `zod`): the checks. | bundled in `dist/nock3d.js` and `dist/check.mjs` | MIT. Text below. |
| manifold-3d 4.0.0 (npm; github.com/elalish/manifold): the solid kernel that cuts, joins and intersects closed shapes. `manifold.mjs` is its `manifold.js` with what it does only in Node taken out (said at its top); `manifold-wasm.mjs` is its `manifold.wasm`, unchanged, as text. Inside it are works of others: see "Inside manifold". | `engine/vendor/manifold-3d/`, bundled in `dist/nock3d-cut.js` | Apache-2.0: `engine/vendor/manifold-3d/LICENSE`. |
| meshoptimizer 1.1.1 (npm; github.com/zeux/meshoptimizer), its simplifier only: thins triangles for `tools/thinner.mjs`. `meshopt_simplifier.mjs` is its `meshopt_simplifier.js`, unchanged. | `engine/vendor/meshoptimizer/` | MIT, (c) 2016-2026 Arseny Kapoulkine. Text there. |
| "Aqua Button (pure css)" by simeydotme (https://codepen.io/simeydotme/pen/MWXxKrP; public Pens on CodePen are MIT): the glossy button, ported by way of Nock. What was changed is in the file's header. | `viewer/web/lit-button.css` | MIT, (c) simeydotme. Text below. |
| The Nock Editor's composer and tray (its base project is by Bohdan Triapitsyn): the finish of the message field and the bar under it, rewritten for plain CSS and JS: the chrome edge that follows the pointer, the clear capsules, the grain, the white disc. | `viewer/web/composer.css`, `viewer/web/rim.mjs` | MIT, (c) 2025 Bohdan Triapitsyn. Text below. |
| Broken Mono, made from Geist Mono (c) 2024 The Geist Project Authors | `viewer/web/broken-mono.otf` | SIL Open Font License 1.1, (c) 2026 KandD Labs LLC. Text in `viewer/web/broken-mono-OFL.txt`. |
| Outfit Regular and Bold, (c) 2021 The Outfit Project Authors | `helpers/fonts/`, and as outlines in `helpers/letters.json` | SIL Open Font License 1.1. Text in `helpers/fonts/Outfit-OFL.txt`. |
| Nock Display Bold, made from Geist Bold (c) 2024 The Geist Project Authors and Outfit Bold (c) 2021 The Outfit Project Authors | `helpers/fonts/NockDisplay-Bold-ampersand.otf`, and as outlines in `helpers/letters.json` | SIL Open Font License 1.1. Texts in `helpers/fonts/NockDisplay-OUTFIT-OFL.txt` and `helpers/fonts/NockDisplay-REFERENCE-FONTS-OFL.txt`. |
| Two tanks in the showroom's race, built for it by an agent: one with Bob (github.com/bndrwe/bob at commit 607eab3), one with Blender 5.3. The shapes are the agent's; no code of either tool is in them. | `examples/showroom/race/bob-tank.json.gz`, `blender-tank.json.gz` | Bob: MIT, (c) 2026 Andrew. Text below. |
| Walking and gesture recordings: Open Motion Project by ACCAD, The Ohio State University, CC BY 3.0. Changed: retargeted to our figures, trimmed and looped. The way our people walk is made of them (https://accad.osu.edu/research/motion-lab/mocap-system-and-data). | `helpers/steps-data.mjs`, so bundled in `dist/nock3d.js` and `dist/check.mjs` | Creative Commons Attribution 3.0, https://creativecommons.org/licenses/by/3.0/. |

The colours of copper, brass, gold, chrome, aluminium and steel in `finishes.mjs` are measured reflectances: brass, chrome, aluminium and steel from
physicallybased.info (Anton Palmqvist, CC0 1.0), copper and gold as published in Adobe's Standard Material reference.

`dist/NOTICES.txt` holds this file and the licences it names, for whoever passes a bundle on by itself.

esbuild (MIT) makes the bundles and is not part of them.

From Bob (MIT, text below): how a soft box's light falls off to its edge, one line in `gloss-room.mjs`.

Studied, with no code taken: Bob's studio (its sweep of paper, its softboxes and the balance of its lamps), for
`settings.mjs`, `gloss-room.mjs` and `backdrop.mjs`; the published method of percentage-closer soft shadows (R. Fernando, 2005), for
`cast-shadow.mjs`; the hash pcg2d (M. Jarzynski and M. Olano, 2020), rewritten in `nearby.mjs`; clustered
shading (O. Olsson, M. Billeter and U. Assarsson, 2012) and variance shadow maps (W. Donnelly and A. Lauritzen, 2006), for
`lamps.mjs`; taylorallenux's particle landscape (MIT), for the look of the terrain's points and the pulse of
a ripple.

## Licence text: Bob

```
MIT License

Copyright (c) 2026 Andrew

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Inside manifold

`manifold.wasm` is compiled from manifold's own source and holds parts of these:

- tbtSVD, MIT, (c) 2019 wi-re. The text under "Licence text: zod" applies, with that line in place of zod's.
- PhysX (its distances between segments and triangles), BSD 3-Clause, (c) 2008-2025 NVIDIA Corporation. Text below.
- dset by Wenzel Jakob, (c) 2015, zlib licence: changed by manifold to find connected parts.
- FreeBSD's msun by way of musl: "Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved. Developed at
  SunPro/SunSoft, a Sun Microsystems, Inc. business. Permission to use, copy, modify, and distribute this software is freely
  granted, provided that this notice is preserved."
- linalg.h by Sterling Orsten and quickhull by Antti Kuukka, both in the public domain.

## Licence text: PhysX

```
BSD 3-Clause License

Copyright (c) 2008-2025, NVIDIA Corporation
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

 * Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.

 * Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.

 * Neither the name of NVIDIA CORPORATION nor the names of its
   contributors may be used to endorse or promote products derived
   from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY
OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Inside manifold

`manifold.wasm` is compiled from manifold's own source and holds parts of these:

- tbtSVD, MIT, (c) 2019 wi-re. The text under "Licence text: zod" applies, with that line in place of zod's.
- PhysX (its distances between segments and triangles), BSD 3-Clause, (c) 2008-2025 NVIDIA Corporation. Text below.
- dset by Wenzel Jakob, (c) 2015, zlib licence: changed by manifold to find connected parts.
- FreeBSD's msun by way of musl: "Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved. Developed at
  SunPro/SunSoft, a Sun Microsystems, Inc. business. Permission to use, copy, modify, and distribute this software is freely
  granted, provided that this notice is preserved."
- linalg.h by Sterling Orsten and quickhull by Antti Kuukka, both in the public domain.

## Licence text: PhysX

```
BSD 3-Clause License

Copyright (c) 2008-2025, NVIDIA Corporation
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

 * Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.

 * Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.

 * Neither the name of NVIDIA CORPORATION nor the names of its
   contributors may be used to endorse or promote products derived
   from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY
OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Licence text: three.js

```
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Licence text: Earcut

```
ISC License

Copyright (c) 2024, Mapbox

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```

## Licence text: zod

```
MIT License

Copyright (c) 2025 Colin McDonnell

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Licence text: Aqua Button

```
Copyright (c) simeydotme – https://codepen.io/simeydotme/pen/MWXxKrP

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## Licence text: Nock Editor's base project

```
MIT License

Copyright (c) 2025 Bohdan Triapitsyn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
