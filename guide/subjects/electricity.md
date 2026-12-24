# Electricity from terminal to terminal

Take one lead off a coil. You can still see the whole winding, but the circuit through it is open. Make that small change easy to spot. Bring both ends out to separate posts and leave a clean patch of board behind the place where the wire meets the screw.

## Trace the circuit

1. Put a mark at each end of a cell. For conventional current during discharge start at positive, follow the external circuit and come back to negative. Electrons in a metal lead drift the other way. Choose one convention before adding arrows. Show the inside of the cell separately if you want to explain how charge moves there.
2. Make a joint where a branch leaves the main wire. At a crossing without a joint take one insulated wire up over the other. Look along the board for the gap. Two lamps in parallel must each reach both common connections. In series you should be able to lift one lamp and break the only route through the other.
3. Wind the wire round an insulating former. Keep the pitch greater than the covered wire diameter. Leave the central opening for an iron core. Mark one direction round a turn. Curl the fingers of your right hand with conventional current and your thumb gives the field direction inside a long solenoid.
4. Give a bar magnet two distinct ends. If drawing field lines, carry them outside from north to south and complete the paths through the magnet. For a simple brushed motor put a coil on an axle between poles. Fit two insulated half rings to the axle and seat stationary brushes against them. Show the connections reversing each half turn.

## A coil ready to connect

~~~js
const post = (name, x, color, y) => ({
  name, at: [x,0,0.98], group: [
    { name: name+' socket', shape: 'cylinder', radius: 0.19, height: 0.36, at: [0,0.18,0], color },
    { name: name+' stud', shape: 'cylinder', radius: 0.1, height: 0.17, at: [0,0.4,0], material: 'brass' },
    { name: name+' lead', shape: 'tube', radius: 0.06, material: 'copper',
      path: [[-x,y,-0.28],[-x*0.5,y,0],[0,0.41,0]] }
  ]
})
export default { title: 'Winding', light: 'studio', parts: [
  { name: 'Base', shape: 'box', size: [3.5,0.19,3], at: [0,-0.095,0], round: 0.07, material: 'wood' },
  { name: 'Core', shape: 'cylinder', radius: 0.46, height: 2.65, at: [0,1.325,0], material: 'steel' },
  { name: 'Former', shape: 'pipe', radius: 0.64, innerRadius: 0.47, height: 2.35, at: [0,1.175,0], color: '#25404a' },
  { name: 'Turns', shape: 'spring', radius: 0.7, turns: 10, tube: 0.06, height: 1.9, at: [0,1.2,0], material: 'copper' },
  post('Low', -1.24, '#34414a', 0.25), post('High', 1.24, '#b83425', 2.15)
] }
~~~

Both ends of this whole number of turns land on positive z. Subtract the post's 0.98 from 0.7 to find the local start of each lead. The space between turns is 0.19 minus 0.12.

## Five repairs

1. **The winding is ten loose rings.** Use one helix.
2. **A switch never opens.** Leave a visible gap beyond the blade.
3. **The motor twists its leads.** Hold the brushes still.
4. **A wire disappears into insulation.** Expose a short metal stud.
5. **A branch goes nowhere.** Trace its return to the other terminal.
