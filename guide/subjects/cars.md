# A car that is ready to build

Somebody asks for a car, a sports car, a car whose doors open: start from this one. It is a whole car as code, 4.5 m long, with a frame, brakes, an engine, seats, a dashboard, glass and working lamps, under an invented name. It comes together in nine steps, one save each, so that whoever watches sees it being built. Ask for nothing and write no part of it anew.

~~~js
import { stage } from 'nock3d/car'

const STEP = 9            // 1 to 9: one more for every save
const PAINT = '#7b8188'   // silver

export default {
  title: 'Sports car',
  outline: false,
  parts: stage(STEP, { paint: PAINT })
}
~~~

**The nine steps.** Step 1 is the stand alone, step 9 the finished car with everything open.

1. Stand 2. Frame 3. Wheels 4. Engine 5. Interior 6. Body 7. Glass 8. Lights 9. Open it all

In the room, say them first, then save the file once for each. Every save flies its parts in; give each two or three seconds before the next, `Body` four.

~~~
N working car.mjs --steps "Stand; Frame; Wheels; Engine; Interior; Body; Glass; Lights; Open it all" --step Stand
      save car.mjs with STEP = 1
N working car.mjs --step Frame
      save car.mjs with STEP = 2, and so on to 9
N next car.mjs "Your car is ready."
~~~

**What they may ask for.** `paint` is the colour of the whole body, as #rrggbb: silver `#7b8188` (a metal looks lighter under the lamps than its number), dark green `#0f3d2a`, red `#8e1418`, white `#d9dcdf`, black `#15171a`, blue `#1d3f7a`. When they press the body and say "make it dark green", change that one word and save. `lamps` is `'off'`, `'day'` or `'beam'`. If the doors should stay shut, stop at `stage(8)`: they then open to a press.

**Another car.** This one is a sports car of our own drawing, with one shape. For a van, a lorry, an old car or another body, read `nock3d guide vehicles` and build that; do not stretch this one. When they ask for a real maker's car, say that this one is nobody's, and offer to build theirs.

**Beside it.** More parts go into the same list: `parts: [...stage(9), { name: 'Wall', … }]`. The stand is 5.5 m across and the car hangs over it. To stand it on a road or to drive it, take `solvane()` from `examples/solvane/solvane.mjs` and `nock3d guide driving`.

## Five repairs

1. **It was all there at once.** One save shows one step. Write `STEP = 1`, tell the room the next step, save `STEP = 2`, and so on.
2. **The build stopped half way.** The last save is `STEP = 9`; only then say that it is ready, with `N next`.
3. **The colour came out too light.** Metal paint takes the light of the lamps: choose it a shade darker than it should look. Render once from the side before you answer.
4. **Only a door changed its colour.** `PAINT` colours the whole body. Do not edit single parts for a new colour.
5. **You began to draw a car.** Hours of work stand in this one. Change its colour, its lamps and what stands round it; look at it with `N render car.mjs --out out/look` from the front, the side and behind.
