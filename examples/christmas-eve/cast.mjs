// The people of the bakery stories. Each has a picture sheet of its own (a file beside the film, not in here): face, side of the
// face, whole body from the front and the side; build and colours here follow it. Add `at`, `turn` and `act`.
export const JUNE = {
  name: 'June', role: 'girl', person: 1.75, tall: 0.7, seed: 3,
  sheet: 'june.png', hair: { style: 'plait', color: '#4a2e20' }, hat: 'beanie', top: 'coat', scarf: true, colors: { top: '#1d3f2c', hat: '#1b4430', scarf: '#d9cbb0', legs: '#77777a', boots: '#5a3a24' }, skin: '#e9c0a4', mood: 'calm'
}
export const HOLLIS = { // the waistcoat stands for his apron
  name: 'Hollis', role: 'man', person: 1.76, tall: 1, age: 'old', build: 1.25, seed: 21,
  hair: { style: 'short', color: '#a9a39a' }, sheet: 'hollis.png', beard: 'moustache', hat: 'beanie', top: 'shirt', layer: 'waistcoat', colors: { top: '#e9e2d6', layer: '#ddcfb2', hat: '#f1eee8', legs: '#5a463a', boots: '#6a4a34' }, skin: '#e2a88c'
}
export const MAN = { // his coat hangs open: a red shirt and braces
  name: 'The Man', role: 'man', person: 1.8, tall: 1, age: 'old', build: 1.36, seed: 8,
  hair: { style: 'short', color: '#f1eee8' }, sheet: 'old-man.png', beard: 'full', top: 'coat', open: true, braces: true, colors: { top: '#6f4e33', under: '#98292c', legs: '#4a403a', boots: '#2e2a28' }, skin: '#e6ab92'
}
