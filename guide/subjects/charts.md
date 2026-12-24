# Charts you can count

Put six crates on one pallet and three on another. From the loading door you can see twice the height. Walk round the side. If the taller stack turns out to be two crates deep as well, the count has changed. Decide which dimension tells the story and keep the other two out of it.

## Choose the measure

1. Write the question down. How many parcels did each boat bring? Give the boats equal places along x. Keep their names close to the corresponding stacks. Put the front faces at one depth so the eye never has to compare a near top with a distant one.
2. Give zero a real surface. Each parcel here takes 0.32 in height including the trim. Four parcels end at 1.28. For a single solid bar of that height set the centre at 0.64. A bar for zero disappears but its place and name remain. Mark missing counts separately.
3. For gains and losses run a thin rail across zero. Hang losses below and build gains above at the same rate per unit. Leave room under the rail for the largest loss. Use a mark at zero for an unchanged value and state which earlier count you subtracted.
4. If a ball stands for volume, doubling the amount calls for a radius multiplied by the cube root of two, about 1.26. Twice the radius gives eight times the volume. If it is the area of a flat disc that counts, multiply the radius by the square root of two instead. Try a row of identical counters when the amounts are small.

## Parcels landed by three boats

~~~js
import { words } from 'nock3d/letters'
const boats = [['A',4],['B',7],['C',5]]
export default { title: 'Parcels landed', light: 'studio', parts: [
  { name: 'Baseline', shape: 'box', size: [4.1,0.48,1.3], at: [0,-0.24,0], round: 0.035, color: '#243c53' },
  ...boats.map(([boat,n],i) => ({
    name: 'Boat '+boat, at: [(i-1)*1.25,0,0], group: [
      { name: 'Parcels '+boat, shape: 'box', size: [0.89,0.32,0.83], at: [0,0.16,0],
        round: 0.028, color: i===1 ? '#e58436' : '#217d85', repeat: { count: n, step: [0,0.32,0] } },
      ...[0,180].map(yaw => ({ name: boat+' side '+yaw, turn: [0,yaw,0], group: [
        words(boat+' '+n, { name: boat+' count '+yaw, high: 0.22, at: [0,-0.35,0.654], align: 'middle', color: 'cream' })
      ] }))
    ]
  }))
] }
~~~

Count sixteen parcels. B carries three more than A and two more than C. Turn to `yaw=0 pitch=0 fov=8` for the comparison. Go round the back and read the names again. Their order reverses and each count stays with its own boat.

## Five repairs

1. **Small differences grow.** Restore the full height down to zero.
2. **A stack hides another.** Put every stack in the same row.
3. **The total is wrong.** Sum the data before rounding any shares.
4. **A negative bar floats.** Put its centre half its length below zero.
5. **A caption goes backwards.** Turn the back label through half a turn.
