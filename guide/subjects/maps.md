# Maps you can walk across

Start at the gate and find the ferry. There is a blue line between you and the landing. Does the path cross on a bridge, go down to the water or turn along the bank? Give that decision more space than the trees. A map earns its depth at the place two routes cross without meeting.

## Lay out the ground

1. Pick north and mark it before turning the view. Here north is negative z and east positive x. Use one unit for 100 m in both directions. Check a known diagonal. Three units east and four north should put you 500 m away in a straight line even if the walk is much longer.
2. Set the water and the ground beside it. Carry a river right under the bridge. Leave a thin dark gap below the deck. Follow each road to a real opening in the boundary. For a plan of rooms follow the same rule through doors and up stairs. Two floors need a common landing position to find your way between views.
3. Store a point wherever the traveller has to choose. Put a landmark just before the turn on the side where someone will see it. Use the same list of points to draw the route and to check a walk. Keep a sharp bend at a street corner. A smooth tube can take a shortcut through the corner shop.
4. For relief cut the ground at equal height intervals. A stack of 5 m contour slabs gains 20 m in four steps. Where edges crowd together the slope is steeper. For a route across a saddle check the heights along the path itself. Its steepest stretch may lie well below the summit.

## Across the mill race

~~~js
const box = (name, size, at, color) => ({ name, shape: 'box', size, at, color })
const way = [[-2.35,0.24,1.32],[-1.44,0.24,1.32],[-1.44,0.24,-0.53],[2.28,0.24,-0.53]]
export default { title: 'Mill walk', light: 'studio', parts: [
  box('Water', [5.6,0.12,3.8], [0,-0.06,0], '#2a82a5'),
  { ...box('Banks', [2.28,0.18,3.8], [1.66,0.09,0], '#8fa96a'), mirror: 'x' },
  box('Bridge', [1.32,0.07,0.49], [0,0.195,-0.53], '#995635'),
  ...way.slice(1).map((p,i) => ({ name: 'Leg '+i, shape: 'cylinder', radius: 0.065, between: [way[i],p], color: '#ffd055' })),
  ...way.map((at,i) => ({ name: 'Stop '+i, shape: 'sphere', radius: i===0 || i===3 ? 0.17 : 0.068, at, color: ['cream','gold','gold','red'][i] })),
  { name: 'Mill', shape: 'cylinder', radius: 0.32, radiusTop: 0.24, height: 0.8, at: [-0.92,0.58,0.2], color: 'cream' },
  { name: 'Roof', shape: 'cone', radius: 0.38, height: 0.41, at: [-0.92,1.18,0.2], color: '#a53725' }
] }
~~~

Go from white to red. Turn north and pass the mill on your right. The three lengths add to 648 m. The buildings and coloured markers are enlarged symbols. Take distances between centres in plan.

## Five repairs

1. **A road floats.** Sample the ground at each change of grade.
2. **The route leaks through a fence.** Open the gate.
3. **The mill hides a turn.** Raise the eye.
4. **A hill reads as a pit.** Label one inner and one outer height.
5. **The return is confusing.** Walk the same points backwards and check the landmarks.
