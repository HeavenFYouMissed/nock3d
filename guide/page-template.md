# Stool

One or two sentences: what this page is for, and what it is not for.

## What makes it look right

- The outline first: what tells this thing from the one beside it, small and from far away.
- Where the detail goes, and where there is none.
- What it is made of, worn or showroom, and how its colours are chosen (`guide materials`).

## Build it in this order

1. The part everything else is measured from.
2. What it stands on, sunk in a little where it meets.
3. What repeats, written once with `around` or `repeat`.
4. The small things that tell its size.

## Numbers worth knowing

- Metres. A seat is 0.45 high, 0.32 across and 0.04 thick.
- The legs lean out by about 8 degrees.

## Example

~~~json
{
  "title": "Stool",
  "view": { "yaw": 25, "pitch": 18 },
  "parts": [
    { "name": "Seat", "shape": "cylinder", "radius": 0.16, "height": 0.04, "round": 0.012, "at": [0, 0.45, 0], "material": "wood" },
    { "name": "Legs", "shape": "cylinder", "radius": 0.014, "height": 0.45, "at": [0.13, 0.22, 0], "turn": [0, 0, 8], "around": { "count": 3, "axis": "y" }, "material": "wood" },
    { "name": "Foot ring", "shape": "torus", "axis": "y", "radius": 0.145, "tube": 0.008, "at": [0, 0.14, 0], "material": "steel" }
  ]
}
~~~

## Usual faults

1. The legs stand straight and it looks like a table: lean them out.
2. The seat is a flat disc with a hard edge: round it.
3. The legs end under the seat with a gap: let them go in by a centimetre.
4. All one brown: give the ring a metal, or the seat a darker tone.
5. Nothing tells its size: put it beside a person or a table once and look.
