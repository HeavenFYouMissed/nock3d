# Earth from the ridge to the river

Set a marble down on a hillside in your mind. Which way would it roll? Follow a second one from the next slope. Where they meet you have the beginnings of a valley. Where they roll apart, keep a ridge between the drainage basins. Finish that little network before you roughen a single rock.

## Shape the ground

1. Set the outlet first. Work upstream, raising the bed as you go. A drop of 20 m over 1 km gives a mean grade of two percent. With a model metre for every 100 m across the ground that drop takes 0.2 model metres. If you double the heights to see the valley better, mark the vertical exaggeration.
2. Lay sections across the channel. Give each a low point and carry the sides out to the divides. Shift the low point sideways around a bend. On a simple meander let the outer bank stand steep and bring a low bar out from the inner bank. Check downstream for a continuous route between them.
3. Work down into the exposed face. Follow one recognisable bed round a corner. Keep its top and bottom together through a gentle fold. At a fault break the block and shift the two sides relative to one another. Trace the same bed on both faces before adding cracks.
4. Take away material where the ground has worn down. A river can cut across several beds. End each at the present hillside. A thin cover of soil can then follow the slope across their exposed ends.

## A gorge through horizontal beds

~~~js
const bed = (name, bottom, top, color) => ({
  name, shape: 'extrude', depth: 2.7, color, material: 'matte',
  outline: [[-2.5,bottom],[2.5,bottom],[2.5,top],[-2.5,top]]
})
const bank = (name, low, high, a, b, color) => ({
  name, shape: 'extrude', depth: 2.7, color, material: 'matte', mirror: 'x',
  outline: [[a,low],[2.5,low],[2.5,high],[b,high]]
})
export default { title: 'Red gorge', light: 'studio', parts: [
  bed('Floor', 0, 0.51, '#864735'),
  bank('Sandstone', 0.51, 1.09, 0.34, 0.54, '#ce6942'),
  bank('Pale bed', 1.09, 1.33, 0.54, 0.7, '#ffcc86'),
  bank('Upper wall', 1.33, 2.01, 0.7, 0.92, '#ad5030'),
  bank('Cap', 2.01, 2.21, 0.92, 0.96, '#d7985a'),
  { name: 'Pool', shape: 'box', size: [0.72,0.07,2.7], at: [0,0.545,0], color: '#268599' }
] }
~~~

This short section holds a level pool. At 100 m to a unit the rim stands 163 m above the water. View along z to compare the two walls.

For mountain weather carry moist air up the windward slope. As it rises it expands and cools. Start cloud where cooling brings it to saturation. Air descending on the far side can warm and dry out. Keep the arrows clear of the ridge itself.

## Five repairs

1. **A stream climbs.** Check the heights in route order.
2. **The cliff is wallpaper.** Carry the beds round the end.
3. **A valley pinches shut.** Inspect each cross section at water level.
4. **The fault is a stripe.** Offset a marker bed.
5. **Rain falls from rock.** Move the cloud base above the ground.
