// Halvane 38. Metres. X forward, passenger deck at y=0, right wing +Z.
import { shots, T } from './flight.mjs'
const list = (n, fn) => Array.from({length:n}, (_,i) => fn(i))
const grey = '#8ea6b8', ice = '#e8f1f3', blue = '#103353', ink = '#142333', jade = '#70a78a'
const orange = '#ff7432', warm = '#ffb866', cool = '#adf3ff', teal = '#008798'
const al = 'brushed-metal', st = 'steel', glow = 'glow'
const box = (size,at,color=grey,material='satin',opts) => ({shape:'box',round:0,size,at,color,material,...opts})
const rod = (a,b,r,color=grey,material=st,opts) => ({shape:'cylinder',between:[a,b],radius:r,color,material,...opts})
const pipe = (radius,innerRadius,height,at,color=grey,axis='x',material=al) => ({shape:'pipe',round:0,axis,radius,innerRadius,height,at,color,material})
const drum = (radius,height,at,color=grey,axis='x',material=st,opts) => ({shape:'cylinder',axis,radius,height,at,color,material,...opts})
const patch = (rows,color,material='satin',shell=.014) => ({shape:'patch',rows,color,material,shell,smooth:false})
const row = (count,x=0,y=0,z=0) => ({repeat:{count,step:[x,y,z]}})
const wheel = (count,axis='x') => ({around:{count,axis}})
const fit = (start,duration,from,opts) => ({assemble:{start,duration,from,...opts}})
// How a part comes to its place depends on what it is (nock3d guide build-up).
const seat = (start,duration,from,gap,opts) => ({assemble:{way:'seat',start,duration,from,gap,...opts}})
const hinge = (start,duration,line,angle,opts) => ({assemble:{way:'hinge',start,duration,line,angle,...opts}})
const grow = (start,duration,line,opts) => ({assemble:{way:'grow',start,duration,line,...opts}})
const unroll = (start,duration,line,roll,opts) => ({assemble:{way:'unroll',start,duration,line,roll,...opts}})
// The work runs along the hull just ahead of the camera. A wave says how far ahead a kind of part is in its place.
// aft: the first flight, nose to tail. fore: the second, tail to nose. T: the moment each shot starts.
const [aft,fore] = [{at:14.3,v:-3.5},{at:-11.4,v:3.7}]
const wave = (way,ahead,duration,opts) => ({start:T[way===aft?0:1]+(-way.at)/way.v+(-ahead)/Math.abs(way.v)-duration,duration,axis:'x',pace:1/way.v,...opts})
const along = (way,ahead,[a,b]) => {
 const duration = Math.abs(b-a)/Math.abs(way.v)/.88
 return [T[way===aft?0:1]+(a-way.at)/way.v-ahead/Math.abs(way.v)-.06*duration,duration]
}
const both = {mirror:'z'}
const group = (name,group,at,opts) => ({name,group,at,...opts})
const parts = []
const add = (...items) => parts.push(...items)
const pi = Math.PI
const round = (x,r,a,mid=.6) => [x,mid+r*Math.sin(a),r*Math.cos(a)]
const arc = (x,r,a,b,n,mid) => list(n+1,i=>round(x,r,a+(b-a)*i/n,mid))
const skin = (x1,x2,a,b,color,r=2,n=14) => patch([x1,x2].map(x=>arc(x,r,a,b,n)),color)
const line = (a,b,w,color,opts) => ({shape:'box',round:0,size:[w,1,w],between:[a,b],color,material:al,...opts})

// Before dawn. The great door stands open on the first light; the high windows are dusk, no two alike.
const hash = i => { const v = Math.sin(i*12.9898)*43758.5453; return v-Math.floor(v) }
const dusk = ['#0a1c29','#0d2636','#123347','#19465c','#256078','#3b8299']
const panes = (count,put) => list(count*3,i=>{
 const [bay,line] = [Math.floor(i/3),i%3], h = hash(i+7), tone = h>.955 ? '#8a5c33' : dusk[Math.min(5,Math.floor(h*4.2)+(line===0?2:line===1?1:0))]
 return put(bay,line,tone)
})
const dawn = ['#fff0cc','#ffdc9f','#ffc07a','#f59d62','#d87a5a','#a95c62','#74506f','#48446c','#2d3a5c','#1b2a45']
add(group('Bay six',[
  box([104,.18,92],[0,-3.59,0],'#1a242d','matte'),
  box([.3,33,94],[-43,12,0],'#0d1b28'),
  ...dawn.map((c,i)=>box([.3,1.55,38],[47.62,-2.7+i*1.55,0],c,glow)),
  box([.6,22,.434],[47.2,6,-21],blue,al,row(15,0,0,3)),
  box([.63,.297,66],[47.16,-1.2,0],blue,al,row(6,0,2.1)),
  box([.3,33,27],[47.4,12,-32.6],'#132436','satin',both),
  box([.3,18,40],[47.4,21.3,0],'#132436'),
  box([96,31,.3],[2,12,39],'#0f1f2d','satin',both),
  box([98,.3,88],[2,23,0],ink),
  box([.42,27,.6],[-42.6,10,-36],'#24435a',al,row(13,0,0,6)),
  ...panes(12,(bay,line,c)=>box([.28,1.24,5.2],[-42.6,4.9+line*1.36,-33+bay*6],c,glow)),
  box([.28,.17,80],[-42.4,2,0],'#3a5264'),
  box([.28,26,.7],[-40,9,-38],'#46606f',al,{...row(15,6),...both}),
  ...[-1,1].flatMap(side=>panes(14,(bay,line,c)=>box([5.2,1.24,.3],[-37+bay*6,4.9+line*1.36,38*side],side>0?c:dusk[(bay*3+line)%4],glow))),
  box([87,.14,.1],[0,3.4,-37.8],ink,st,both),
  box([.59,.42,82],[-40,16.46,0],'#4b6373',al,row(15,6)),
  group('Lattice',[
   line([0,16.6,0],[0,19,3],.143,'#4b6373',row(13,0,0,6)),
   line([0,19,3],[0,16.6,6],.143,'#4b6373',row(13,0,0,6))
  ],[-40,0,-39],row(15,6)),
  box([.42,1,82],[-40,19,0],'#3b5160',st,row(15,6)),
  box([86,.012,.086],[0,-3.49,4.4],'#a8763f','satin',both),
  box([.07,.012,62],[-32,-3.49,0],'#34444f','satin',row(16,4)),
  box([83,.012,.034],[0,-3.49,-30],'#34444f','satin',row(16,0,0,4)),
  box([1.1,.01,.11],[-24,-3.487,0],'#a8763f','satin',row(30,1.8))
],undefined,{backdrop:true}))
// Work lamps: low on stands beside the hull, warm on the floor and on whatever has just landed.
add(group('Inspection floodlights',[
  box([.75,.09,.66],[0,-3.45,0],ink),
  drum(.042,1.9,[0,-2.5,0],orange,'y'),
  box([.98,.62,.18],[0,-1.4,0],ink,st),
  box([.86,.5,.24],[0,-1.4,-.14],warm,glow),
  box([.85,.03,.04],[0,-1.5,-.28],ink,al,row(3,0,.13))
],[-20.5,0,10.75],{...both,...row(4,8.5)}))
add({name:'Cool mist',effect:'fog',between:[[-26,-3.4,-20],[-26,-3.4,21]],size:11,amount:.3,color:'#4d6f8c'})
add({name:'Welding light',effect:'sparks',at:[-20,-2.6,-8],size:.6,amount:.33})
add(group('High bays',[
 box([3,.16,.43],[0,0,0],'#a9dbe6',glow,row(8,0,0,5))
],[-20,16,-18],{...row(8,6),...fit(T[2]+7.4,.4,[0,.5,0],{axis:'x',pace:.03})}))
// Assembly jigs under the keel. Amber hazard stripes and lamps mark the clamp faces.
add(group('Jigs',[
 box([.68,.116,1.48],[0,-3.431,0],ink),
 box([.194,1.95,.214],[0,-2.405,0],orange),
 box([.407,.108,.373],[0,-1.466,0],grey,st),
 ...[-1,1].map(s=>line([0,-3.41,.621*s],[0,-2.609,0],.094,grey)),
 box([.209,.066,.223],[0,-1.876,0],ink,'satin',row(3,0,-.13)),
 box([.21,.094,.243],[0,-1.585,0],warm,glow)
],[-12,0,0],{...row(6,5),...fit(0,1.11,[0,-2.24,0],{reverse:T[2]+6.4,over:0})}))
add(group('Lower keel',[
 box([28,.28,.055],[1,-1.18,0],jade,al),
 box([28,.042,.348],[1,-1.33,0],grey,st,row(2,0,.28)),
 box([.044,.24,.26],[-12.5,-1.18,0],grey,al,row(55,.5)),
 box([.125,.045,.143],[-12,-1.006,0],warm,glow,row(14,2))
]))
// Port and starboard half rings seat against the keel and meet at the crown.
// Two flanges, a pierced-looking web and a clip under each longitudinal.
const flange = (r,w,t,c,mat) => patch([-w,w].map(x=>arc(x,r,-1.49,pi/2,36)),c,mat,t)
// The rib cage stands open on the keel. Each pair turns shut on its keel joint and a splice locks the crown.
const keel = [[0,-1.35,0],[1,-1.35,0]]
const rib = [
 flange(1.908,.014,.091,jade,'satin'),
 flange(1.856,.039,.015,ice,al),
 flange(1.954,.034,.012,grey,al),
 group('Clips',[box([.052,.047,.066],[0,1.902,0],grey,st,{around:{axis:'x',count:17,arc:166}})],[0,.6,0])
]
add(group('Barrel frames',rib,[12.5,0,0],{...both,...row(52,-.5),assemble:{way:'hinge',line:keel,angle:64,...wave(aft,3.1,1.15)}}))
add(group('Crown splices',[
 box([.2,.035,.34],[0,2.425,0],orange,st),
 box([.13,.03,.07],[0,2.4,.09],ice,st,{mirror:'z'}),
 box([.1,.04,.1],[0,2.385,0],warm,glow)
],[12.5,0,0],{...row(52,-.5),assemble:{way:'seat',from:[.1,-.62,0],gap:.17,onto:'Barrel frames',...wave(aft,1.9,.75)}}))
// Longitudinal stiffeners run out from the nose along the crowns that have just closed.
const run = [13,-12.6]
const runs = (name,ahead,items,opts) => { const [start,duration] = along(aft,ahead,run); add(group(name,items,[.2,0,0],{...opts,...grow(start,duration,[[run[0],0,0],[run[1],0,0]])})) }
runs('Barrel stringers',2.2,[group('Stringer ring',[
 box([25.6,.017,.039],[0,1.962,0],ice,al,{...both,around:{axis:'x',count:8,arc:65}}),
 box([25.6,.017,.039],[0,-1.962,0],ice,al,{...both,around:{axis:'x',count:10,arc:89}})
],[0,.6,0])])
// Air ducts come in lengths, each to the coupling of the one before.
add(group('Crown supply and return',[
 drum(.106,1.99,[0,2.12,.76],grey,'x',al),
 pipe(.12,.104,.09,[.98,2.12,.76],orange),
 pipe(.116,.104,.04,[0,2.12,.76],ink),
 drum(.046,1.99,[0,2.22,.47],ice),
 drum(.022,1.99,[0,2.3,.26],orange)
],[12.2,0,0],{...both,...row(13,-2),assemble:{way:'seat',from:[-2.4,-.55,0],via:[[-.7,0,0]],gap:.24,onto:'Barrel frames',...wave(aft,1.2,1.05)}}))
runs('Cable trays',2.7,[box([25.6,.032,.185],[0,.361,1.7],grey,st)],both)
{
 const [start,duration] = along(aft,2,[13,-12.5])
 add(group('Cable runs',[
  drum(.019,.19,[0,.397,1.642],orange,'x','rubber',row(2,0,0,.088)),
  drum(.019,.19,[0,.397,1.686],cool,'x','rubber')
 ],[12.915,0,0],{...both,...row(150,-.17),...unroll(start,duration,[[13,.38,1.686],[-12.5,.38,1.686]],.31,{onto:'Cable trays'})}))
}
runs('Hydraulic manifold',2.4,[drum(.026,25.6,[0,-.56,.69],grey,'x',st,row(3,0,0,.088))],both)
add(group('Deck beams',[
 box([.042,.146,3.37],[0,-.134,0],jade),
 box([.088,.024,3.42],[0,-.067,0],grey,al),
 box([.048,.55,.05],[0,-.47,1.09],grey,al,both)
],[-12.5,0,0],{...row(52,.5),assemble:{way:'grow',line:[[-12.5,0,-1.7],[-12.5,0,1.7]],onto:'Barrel frames',...wave(aft,.9,.6)}}))
// The end of the first flight: twelve petals on a ring turn shut and a hub plate locks them.
const petal = (r,a) => [-.5*(1-(r/1.86)**2),r*Math.sin(a),r*Math.cos(a)]
const petals = [1.86,1.5,1.1,.7,.3].map(r=>list(5,i=>petal(r,pi/2-pi/12+i*pi/24)))
add(group('Aft pressure dome',[
 pipe(1.93,1.84,.13,[.02,0,0],grey),
 pipe(1.9,1.82,.03,[.11,0,0],orange),
 group('Dome petals',[
  patch(petals,jade,'satin',.03),
  patch([1.8,1.4,1,.6,.32].map(r=>[-.02,.02].map(d=>{const [x,y,z]=petal(r,pi/2);return [x+.045,y,z+d]})),grey,al,.03),
  box([.05,.05,.3],[.03,1.8,0],ice,st),
  box([.03,.05,.09],[-.26,1.18,0],warm,glow)
 ],undefined,{...wheel(12),...hinge(T[0]+6.9,1.5,[[0,1.84,0],[0,1.84,1]],-104,{axis:'y',pace:.05})}),
 group('Dome hub',[
  drum(.36,.05,[-.44,0,0],ice,'x',al),
  pipe(.37,.3,.03,[-.4,0,0],orange),
  drum(.045,.05,[-.4,.2,0],grey,'x',st,wheel(8)),
  drum(.12,.04,[-.4,0,0],warm,'x',glow)
 ],undefined,seat(T[0]+7.4,1.25,[1.1,-.9,0],.24,{via:[[.6,0,0]]}))
],[-13.2,.6,0],seat(T[0]+4.6,1.5,[-3.4,0,0],.3)))
// Decks and cabin follow the camera back to the nose.
add(group('Honeycomb deck',[
 box([.994,.056,3.41],[0,-.028,0],'#33424f'),
 ...[.47,1.35].map(z=>box([.994,.014,.048],[0,.007,z],grey,al,both)),
 box([.12,.014,.02],[.37,.008,.372],warm,glow,both)
],[-12,0,0],{...row(26,1),assemble:{way:'seat',from:[1.5,.75,0],gap:.12,turn:[0,0,-9],onto:'Deck beams',...wave(fore,4.2,1.4)}}))
{
 const ends = [-12.1,12.5], [start,duration] = along(fore,2,ends)
 add(group('Aisle carpet',[
  box([.204,.009,.66],[0,.012,0],'#1d5568','cloth'),
  box([.204,.006,.66],[0,.004,0],'#d8c39a','cloth'),
  box([.204,.016,.025],[0,.009,.3],orange,'cloth',both)
 ],[ends[0]+.1,0,0],{...row(123,.2),...unroll(start,duration,[[ends[0],.002,0],[ends[1],.002,0]],.36,{onto:'Honeycomb deck'})}))
}

// Two three-place seat units on each pair of tracks. Seat backs lean aft.
const chair = [
 box([.454,.113,.398],[.035,.466,0],'#236074','satin',{round:.04}),
 group('Seat backs',[
  box([.095,.682,.407],[-.169,.803,0],'#164059','satin',{round:.042,turn:[0,0,8]}),
  box([.116,.193,.354],[-.205,1.12,0],teal,'satin',{round:.036}),
  box([.018,.147,.277],[-.27,1.142,0],ice,'satin',{round:.008}),
  box([.021,.214,.316],[-.225,.775,0],'#8199a7','satin',{turn:[0,0,8]}),
  box([.024,.035,.082],[-.256,.897,0],grey,al)
 ],undefined,{assemble:{way:'hinge',line:[[-.1,.55,0],[-.1,.55,1]],angle:-88,...wave(fore,.55,.6)}}),
 box([.397,.05,.041],[.017,.667,-.214],grey,'satin',{round:.012}),
 box([.2,.018,.034],[.087,.696,-.214],orange),
 box([.05,.176,.034],[-.08,.58,-.214],grey,st)
]
add(group('Traveller triples',[
 group('Seat and tray',chair,[0,0,.552],row(3,0,0,.438)),
 box([.062,.062,1.27],[.145,.38,.989],grey,al,row(2,-.28)),
 ...[.47,1.35].flatMap(z=>[box([.46,.052,.047],[.024,.04,z],grey,al),
  box([.046,.375,.046],[.12,.219,z],grey,al,{turn:[0,0,14],...row(2,-.245)})])
],[-9.6,0,0],{...both,...row(27,.8),assemble:{way:'seat',from:[9,.75,0],via:[[1,.3,0]],gap:.16,turn:[0,0,-14],onto:'Honeycomb deck',...wave(fore,1.3,1.6)}}))
add(group('Luggage lockers',[
 box([.984,.38,.505],[0,1.716,1.064],ice,'satin',{round:.092}),
 box([.9,.25,.03],[0,1.725,.808],ink,'satin',{turn:[-20,0,0]}),
 group('Locker lids',[
  box([.07,.31,.943],[0,1.728,.797],'#9db3c2','satin',{turn:[-20,90,0],round:.031}),
  box([.163,.033,.028],[0,1.665,.738],orange)
 ],undefined,{assemble:{way:'hinge',line:[[0,1.875,.86],[1,1.875,.86]],angle:84,...wave(fore,.5,.7)}}),
 box([.96,.03,.07],[0,1.505,.962],'#5b7a84',glow),
 box([.98,.056,.754],[0,2.045,.378],grey),
 box([.953,.016,.045],[0,2.009,.62],warm,glow)
],[-10.5,0,0],{...row(23,1),...both,assemble:{way:'seat',from:[7.5,-.55,-.1],via:[[.9,-.36,0]],gap:.16,turn:[14,0,0],...wave(fore,.9,1.6)}}))

// Each bay spans two frames. Apertures have a stepped reveal and a separate pane.
const oval = (w,h) => list(24,i=>{
 const a=i*pi/12, f=x=>Math.sign(x)*Math.abs(x)**.72
 return [w*f(Math.cos(a)),h*f(Math.sin(a))]
})
const belt = (outline,holes,depth,z,color,material='satin') => ({
 shape:'extrude',outline,holes,depth,at:[0,1.022,z],turn:[-12,0,0],color,material
})
const pane = [
 belt([[-.249,-.305],[.249,-.305],[.249,.305],[-.249,.305]],[oval(.169,.246)],.048,1.936,ice),
 belt(oval(.169,.246),[oval(.142,.218)],.086,1.935,grey,al),
 belt(oval(.142,.218),[oval(.131,.205)],.084,1.935,ink),
 belt(oval(.131,.205),[],.014,1.915,'#27485a','tinted-glass'),
 belt(oval(.162,.232),[oval(.143,.214)],.009,1.887,grey,al),
 box([.017,.019,.013],[.213,.813,2.003],grey,st,{turn:[-12,0,0],...row(6,0,.083,-.0176)})
]
add(group('Window lining',[
 skin(-.498,.498,.374,.57,'#bcc7cc',1.822,6),
 box([.989,.042,.082],[0,1.266,1.726],'#c9d2d6'),
 box([.989,.014,.036],[0,1.285,1.664],ice,al)
],[-10.5,0,0],{...both,...row(23,1),assemble:{way:'seat',from:[5,0,-.8],via:[[.5,0,-.3]],gap:.14,turn:[-22,0,0],...wave(fore,.8,1.5)}}))
add(group('Window cassettes',pane,[-10.75,0,0],{...both,...row(46,.5),assemble:{way:'seat',from:[0,.2,1.9],gap:.2,...wave(fore,1.5,1.5)}}))
add(group('Panel bays',[
 skin(-.498,.498,.363,pi/2,ice),
 skin(-.498,.498,-.14,.06,ice,2,4),
 skin(-.498,.498,-.18,-.14,orange,2,2),
 skin(-.498,.498,-.375,-.18,teal,2,4),
 skin(-.498,.498,-pi/2,-.375,blue),
 group('Flush fasteners',[box([.015,.012,.015],[.46,2.009,0],grey,st,{around:{axis:'x',count:38,arc:176}})],[0,.6,0])
],[-10.5,0,0],{...both,...row(23,1),assemble:{way:'seat',from:[0,.35,2.1],gap:.24,onto:'Barrel frames',start:T[2]+1.25,duration:1.15,axis:'x',pace:.1}}))
// Cabin lights: some readers, some sleepers, some empty rows. They come up last, a few at a time.
const lit = [['Reading lights','#ffdca6'],['Row lights','#d99b5b'],['Sleepers','#6b5a52']]
lit.forEach(([name,color],k)=>add(group(name,list(46,i=>i).filter(i=>Math.floor(hash(i+31)*4)===k).map(i=>({
 ...belt(oval(.131,.205),[],.004,1.965,color,glow),at:[-10.75+i*.5,1.022,1.985]
})),undefined,{...both,...fit(T[2]+7.6+k*.35,.1,[0,0,0])})))
for(const [name,x] of [['Stern',-12],['Forward',13]]) {
 const door = x>0 ? T[2]+7.5 : T[2]+3.2
 add(group(name+' entry bays',[
   skin(-.998,.998,-pi/2,-.313,blue),
   skin(-.998,.998,.74,pi/2,ice),
   ...[[-1,-.501],[.501,1]].map(([a,b])=>skin(a,b,-.313,.74,ice)),
   group(name+' door',[
    {...skin(-.49,.49,-.3,.72,'#d3e3ea',2.012),name:name+' door leaf'},
    skin(-.44,.44,-.27,.69,'#5c7180',1.95),
    box([.26,.036,.041],[0,.718,2.034],orange,st),
    drum(.135,.03,[0,1.283,1.918],blue,'z','tinted-glass',{turn:[-20,0,0]})
   ],undefined,hinge(door,1.4,[[.49,0,1.96],[.49,1,1.96]],100))
 ],[x,0,0],{...both,...seat(x>0?T[2]+3.4:T[2]+.9,1.15,[0,.2,2.1],.24)}))
}
// Aft pressure dome, upswept cone, forebody and the sloping flight deck windows.
const tail = [[-13,2,.6],[-14.5,1.84,.716],[-16,1.47,.91],[-17.5,.982,1.16],[-18.7,.46,1.4],[-19,.225,1.45]]
const nose = [[14,2,.6],[15.1,1.94,.57],[16.08,1.76,.47],[16.94,1.4,.298],[17.62,1.046,.154],[18.24,.825,.075],[18.71,.523,.035],[18.94,.25,.021],[19,.012,.02]]
const fair = (profile,a,b,color,n=14,mat) => patch(profile.map(([x,r,y])=>arc(x,r,a,b,n,y)),color,mat)
add(group('Tail cone',[
 fair(tail,-pi/2,-.2,blue),fair(tail,-.2,.13,teal,5),fair(tail,.13,pi/2,ice),
 drum(.226,.1,[-18.96,1.45,0],ink),pipe(.184,.16,.21,[-19,1.45,0],grey)
],undefined,{...both,...seat(T[2]-.2,1.9,[-4.5,0,0],.5)}))
add(group('Nose fairing',[
 fair(nose.slice(0,5),-pi/2,-.158,blue),fair(nose.slice(0,5),-.158,.385,ice,9),
 fair(nose.slice(4),-pi/2,pi/2,ice,32),
 fair(nose.slice(0,2),.385,pi/2,ice),
 fair(nose.slice(1,3),.837,pi/2,ice),
 fair(nose.slice(1,3),.385,.837,blue,6),
],undefined,{...both,...seat(T[1]+5.9,1.7,[3.6,0,0],.36)}))
add(group('Windscreen',[group('Windscreen frame',[
 fair(nose.slice(2,5),.385,pi/2,'#3f7488',15,'glass'),
 ...[.385,.79,1.566].map(a=>({shape:'tube',radius:.034,path:nose.slice(2,5).map(([x,r,y])=>round(x,r,a,y)),color:ink,material:st}))
],undefined,hinge(T[1]+6.8,1.5,[[16.08,2.2,0],[16.08,2.2,1]],50))],undefined,{...both,...seat(T[1]+5.5,1.2,[1.4,1.5,0],.12)}))
add(group('Galley',[
 box([.902,1.735,.708],[0,.872,.914],grey),
 box([.366,.516,.038],[-.21,.403,.548],ink,'satin',{...row(2,.42)}),
 box([.385,.646,.042],[-.21,1.32,.548],ice,'satin',row(2,.42)),
 box([.255,.038,.067],[-.21,1.14,.515],grey,st,row(2,.42)),
 box([.912,.067,.784],[0,.871,.91],ice)
],[12.18,0,0],{...both,...seat(T[1]+4.1,.9,[0,.5,0],.08)}))
add(group('Cockpit doorway surround',[
 box([.096,1.82,.94],[0,.91,.88],blue,'satin',both),
 box([.13,1.86,.046],[0,.93,.414],grey,al,both),
 box([.118,.235,2.02],[0,1.972,0],blue),
 box([.214,.033,.384],[-.005,1.838,0],warm,glow),
 box([2.65,.073,2.54],[1.4,-.037,0],ink)
],[13.88,0,0],seat(T[1]+4.1,1,[.9,0,0],.14)))
// Left and right flight instruments flank the shared systems and engine displays.
const screen = (name,z,count,graphics,at) => group(name,[
 box([.055,.286,.298],[0,0,0],ink,'satin',{round:.02}),
 box([.012,.234,.25],[-.03,0,0],'#060f1b'),
 group(name+' power',graphics,undefined,fit(at,.15,[0,0,0]))
],[15.69,.91,z],{...(count>1?row(count,0,0,-2*z):{}),turn:[0,0,-9]})
const attitude = screen('Attitude',-.648,2,[
  box([.012,.094,.214],[-.04,.052,0],'#218dd3',glow),
  box([.012,.091,.214],[-.04,-.042,0],'#954727'),
  box([.013,.007,.023],[-.051,-.08,.08],cool,glow,row(10,0,.018)),
  box([.014,.003,.049],[-.05,-.08,-.02],ice,glow,row(6,0,.035)),
  box([.016,.007,.073],[-.056,0,0],warm,glow)
],T[1]+6.05)
const dial = (y,z,r,c) => pipe(r,r-.005,.006,[-.045,y,z],c,'x',glow)
const navigation = screen('Course',-.324,2,[
 dial(0,0,.094,'#269a9c'),dial(0,0,.054,'#269a9c'),
 box([.01,.156,.006],[-.05,0,0],'#ff69da',glow,{turn:[-32,0,0]}),
 box([.01,.008,.045],[-.055,0,0],ice,glow),
 box([.01,.042,.009],[-.056,0,0],ice,glow),
 box([.01,.008,.022],[-.05,.096,-.09],warm,glow,row(2,0,-.19))
],T[1]+6.3)
const engines = screen('Spool speeds',0,1,[
 ...[-.056,.056].flatMap(z=>[dial(.054,z,.042,cool),dial(-.049,z,.035,'#37f199'),
  box([.01,.039,.008],[-.055,.067,z+.011],warm,glow,{turn:[42,0,0],...row(2,0,-.103)})])
],T[1]+6.55)
const status = screen('System status',-.972,2,[
 box([.01,.009,.153],[-.044,.094,0],cool,glow),
 box([.01,.013,.033],[-.044,.066,.077],'#59ffae',glow,row(7,0,-.024)),
 ...list(7,i=>box([.01,.007,.046+.016*(i*5%6)],[-.044,.066-.024*i,-.041],i===3?warm:ice,glow))
],T[1]+6.7)
add(group('Avionics',[
 group('Pilots',[
   box([.51,.148,.472],[0,.483,0],blue,'satin',{round:.05}),
   box([.135,.749,.456],[-.21,.85,0],blue,'satin',{round:.055}),
   box([.136,.26,.33],[-.23,1.283,0],ink,'satin',{round:.064}),
   drum(.115,.443,[0,.218,0],grey,'y')
 ],[14.91,0,.64],both),
 box([.617,.82,2.37],[16.015,.481,0],ink),
 box([.639,.088,2.43],[15.99,1.118,0],ink,'satin',{round:.034}),
 attitude,navigation,engines,status,
 box([1.07,.584,.379],[15.145,.292,0],ink),
 box([.94,.015,.04],[15.13,.596,-.124],grey,st,row(4,0,0,.082)),
 drum(.048,.088,[15.21,.711,-.066],orange,'z','rubber',both),
 rod([15.23,.59,.061],[15.21,.71,.061],.022,grey,st,both),
 drum(.029,.063,[15.643,1.113,-.906],grey,'x',st,row(14,0,0,.14)),
 box([1.014,.095,1.242],[15.431,1.936,0],ink),
 box([.056,.042,.927],[15.681,1.879,0],grey,st,row(3,-.214)),
 drum(.027,.058,[15.58,1.87,-.36],grey,'y',st,row(9,0,0,.09)),
 box([.44,.083,.512],[15.192,.991,1.086],grey,'satin',both),
 drum(.034,.195,[15.222,1.119,1.074],ink,'y','rubber',both),
 box([.069,.075,.051],[15.232,1.206,1.074],orange,'satin',both),
 box([.114,.023,.052],[14.93,.603,-.13],warm,glow,row(4,0,0,.085)),
 group('Annunciators',[
 box([.022,.018,.041],[15.652,1.127,-.845],warm,glow,row(13,0,0,.14)),
 box([.02,.037,.064],[15.639,.728,-.901],ink,'satin',row(17,0,0,.115)),
 box([.021,.012,.019],[15.62,.728,-.912],warm,glow,row(17,0,0,.115)),
 box([.025,.014,.055],[15.421,1.876,-.5],cool,glow,row(11,0,0,.1)),
 box([.022,.017,.051],[15.65,.71,-.916],cool,glow,row(23,0,0,.082))
 ],undefined,fit(T[1]+5.8,.15,[0,0,0]))
],undefined,seat(T[1]+4.3,1.1,[1.6,0,0],.2)))
// Wing stations. Airfoil ordinates are fractions of the local chord.
// The front/rear webs enclose wet bays. Split skins stop short of the hinges.
function foil (z,u,h=0) {
 const chord=6.54-.321*(z-1.75)
 return [4.07-.535*(z-1.75)-u*chord,-.496+.081*(z-1.75)+h*chord,z]
}
const z0=1.7, z1=17.42
const panel = (a,b,section,c,mat,w=.018) => patch([a,b].map(z=>section.map(([u,h])=>foil(z,u,h))),c,mat,w)
// The spars and stringers run out from the root, ribs drop between them, tanks, covers and slats follow outboard.
const W = T[2], outward = (u,h) => [foil(z0,u,h),foil(z1,u,h)]
const landing = (name,items,start,from,gap,opts) => group(name,items,undefined,seat(start,1.1,from,gap,opts))
const wing = [
 ...[.18,.661].map((u,i)=>group('Spar '+i,[panel(z0,z1,[[u,-.036],[u,.048]],jade,al,.04)],undefined,grow(W+.1+i*.12,1.6,outward(u,0)))),
 ...list(8,i=>group('Wing stringer '+i,[line(foil(z0,.214+.058*i,.048),foil(z1,.214+.058*i,.048),.028,grey)],undefined,grow(W+.45+i*.05,1.6,outward(.214+.058*i,.048)))),
 ...list(24,i=>landing('Wing rib '+i,[patch([-.034,.047].map(h=>[foil(1.85+.667*i,.18,h),foil(1.85+.667*i,.66,h)]),jade,al,.028)],W+.8+i*.05,[0,1.5,0],.2)),
 ...list(15,i=>landing('Tank bay '+i,[panel(1.898+.667*i,2.469+.667*i,[[.206,-.022],[.633,-.022],[.633,.033],[.206,.033],[.206,-.022]],'#bca262',al,.012)],W+1.15+i*.07,[0,1.7,0],.24)),
 ...list(8,i=>[
  panel(1.72+i*1.96,3.673+i*1.96,[[.14,.037],[.32,.062],[.53,.058],[.72,.039]],ice),
  panel(1.72+i*1.96,3.673+i*1.96,[[.14,-.033],[.32,-.041],[.54,-.036],[.72,-.024]],grey),
  panel(1.72+i*1.96,3.673+i*1.96,[[.135,.037],[.055,.025],[.006,.01],[0,-.006],[.026,-.019],[.135,-.033]],grey,al)
 ].map((skin,j)=>landing(['Upper cover ','Lower cover ','Slat '][j]+i,[skin],W+1.8+i*.17+j*.12,[[0,1.6,.3],[0,-1.3,.3],[1.5,-.3,0]][j],.22,{turn:[[8,0,0],[-8,0,0],[0,0,-14]][j]}))).flat(),
 ...[1.879,5.65,9.78,13.05].map((a,i)=>{const b=[5.61,9.74,13.01,17.4][i]
  return landing('Flap '+i,[group('Flap panel '+i,[panel(a,b,[[.73,.038],[1,0],[.73,-.024],[.73,.038]],i===3?teal:'#adbfc9')],undefined,hinge(W+6.2+i*.12,1.5,[foil(a,.73,.007),foil(b,.73,.007)],i===3?14:30))],W+2.6+i*.2,[-1.4,-.4,0],.25)}),
 landing('Flap fairings',[4,7.2,10.63,12.8].map(z=>{const [x,y]=foil(z,.78,-.04);return {shape:'loft',at:[x,y,z],sections:[[-1.2,.03,.05],[-.44,.235,.32],[.44,.252,.31],[1,.072,.065]].map(([x,width,height])=>({x,width,height})),color:grey,material:'satin'}}),W+3,[0,-.9,0],.2),
 landing('Winglet',[
  patch([[foil(17.4,0),foil(17.4,1)],[[-4.69,1.1,17.7],[-5.99,1.1,17.7]],[[-5.77,2.66,18],[-6.19,2.66,18]]],teal,'satin',.123),
  patch([[[-5.63,2.45,17.954],[-6.16,2.45,17.954]],[[-5.77,2.66,18],[-6.19,2.66,18]]],orange,'satin',.128),
  box([.141,.096,.13],[-4.47,.899,17.64],cool,glow)
 ],W+3.2,[0,.5,1.8],.3)
]
add(group('Wing box',wing,undefined,both))
add(group('Carry through spars',[
 box([.102,.512,3.52],[.016,-.51,0],jade,al,row(2,2.436)),
 box([2.32,.316,2.34],[1.236,-.57,0],grey,al)
],undefined,seat(T[2]-1.1,1,[0,-.8,0],.1)))
const fin = (outline,depth,color)=>({shape:'extrude',outline,depth,color,material:'satin'})
add(group('Empennage',[
 fin([[-16.94,2],[-10.36,2.22],[-12.35,3.19],[-15.74,8.82],[-17.3,8.82]],.35,teal),
 fin([[-17,2.06],[-17.36,8.74],[-17.86,8.74],[-18.27,2.01]],.29,blue),
 fin([[-15.67,8.77],[-15.91,9.14],[-17.92,9.14],[-17.86,8.77]],.365,orange)
],undefined,seat(T[2]+.5,2.2,[-.6,4.2,0],.5,{turn:[0,0,9]})))
add(group('Stabilisers',[
 patch([[[-12.25,1.45,.35],[-15.51,1.45,.35]],[[-16.09,2.18,6.64],[-17.23,2.18,6.64]]],ice,'satin',.175),
 patch([[[-15.57,1.45,.35],[-16.72,1.45,.35]],[[-17.27,2.18,6.64],[-17.64,2.18,6.64]]],teal,'satin',.135)
],undefined,{...both,...seat(T[2]+1.2,2,[0,.3,3],.4)}))
// Oleo legs, torque links, vented brake stacks and two tyres per axle.
function bogie (name,x,z,r,y) {
 const h=-3.5+r
 return group(name,[
 drum(.105,y-h,[0,(h+y)/2,0],ice,'y',al),
 drum(.079,.72,[0,h+.36,0],grey,'y','chrome'),
 drum(.113,.774,[0,h,0],grey,'z'),
 rod([-.69,y,0],[0,h+.49,0],.067,grey),
 rod([0,h+.635,0],[.243,h+.373,0],.036,grey),
 rod([.243,h+.373,0],[0,h+.152,0],.034,grey),
 group(name+' wheel pair',[
   {...pipe(r,r*.528,.304,[0,0,0],'#101621','z','rubber'),round:.069},
   drum(r*.528,.276,[0,0,0],grey,'z'),
   drum(r*.372,.292,[0,0,0],ink,'z'),
   drum(r*.164,.313,[0,0,0],grey,'z'),
   drum(.023,.022,[0,r*.26,.156],ice,'z',st,wheel(10,'z')),
   drum(r*.45,.021,[0,0,-.159],grey,'z',st,row(4,0,0,-.026))
 ],[0,h,.249],both)
 ],[x,0,z],hinge(T[2]+(z?2.9:2.5),1.9,z?[[x,y,z],[x+1,y,z]]:[[x,y,z],[x,y,z+1]],z?86:82))
}
// The legs wait folded in the belly, turn down on their trunnions, and only then do the bay doors shut.
add(group('Main gear',[bogie('Main trucks',-1.78,2.91,.565,-.486)],undefined,{...both,...seat(T[2]-1,.5,[0,.2,0],.05)}))
add(group('Nose gear',[bogie('Nose truck',14.84,0,.381,-.93)],undefined,seat(T[2]-1,.5,[0,.2,0],.05)))
const leaf = (name,start,rows,edge,angle) => group(name,[patch(rows,ice,'satin',.03)],undefined,hinge(start,1.3,edge,angle))
add(group('Main gear bay',[
 skin(-2.62,-.94,-1.5,-.98,ink,2.004,8),
 leaf('Main bay leaves',T[2]+4.7,[-2.6,-.96].map(x=>arc(x,2.022,-1.49,-1,8)),[round(-2.6,2.022,-1.49),round(-.96,2.022,-1.49)],80)
],undefined,{...both,...seat(T[2]+1.1,1.1,[0,-.6,.5],.12)}))
const belly = (lift,a,b) => nose.slice(0,3).map(([x,r,y],i)=>arc(x+[.45,0,0][i],r+lift,a,b,6,y))
add(group('Nose gear bay',[
 patch(belly(.004,-pi/2,-1.32),ink),
 leaf('Nose bay leaves',T[2]+4.5,belly(.022,-pi/2,-1.33),[0,2].map(i=>belly(.022,-pi/2,-1.33)[i][6]),-82)
],undefined,{...both,...seat(T[2]-1,.6,[0,-.5,0],.06)}))

// Two-spool high bypass turbofan. Mount aft first so each rotor clears the one before it.
const rotor = (name,x,r,count,chord,color,start,speed) => group(name,[
 drum(r*.39,.142,[0,0,0],grey),
 {...patch([
   [[-.047,r*.27,-chord*.15],[.055,r*.27,chord*.12]],
   [[-.082,r*.62,-chord*.14],[.056,r*.62,chord*.474]],
   [[-.088,r*.86,-chord*.179],[.038,r*.86,chord*.58]],
   [[-.071,r*.99,-chord*.42],[.032,r*.99,chord*.395]]
  ],color,al,.019),...wheel(count)},
 {...pipe(r*1.015,r*1.002,.127,[0,0,0],grey),round:0}
],[x,0,0],{...seat(start,.95,[2.1,0,0],.2),move:{type:'spin',axis:'x',speed,delay:T[2]+6.6}})
const E = T[2]+1.2
const cowl = [.05,1.2].map(x=>arc(x,1.292,-pi/2,pi/2,18,0))
const engine=[
 group('Exhaust',[
   drum(.42,.95,[-1.31,0,0],grey,'x','titanium',{radiusBottom:.084}),
   pipe(.656,.605,.73,[-1.099,0,0],grey,'x','dark'),
   pipe(.67,.63,.083,[-1.45,0,0],grey)
 ],undefined,seat(E,1,[-1.9,0,0],.25)),
 ...list(3,i=>rotor('Turbine '+i,-.646+i*.18,.594-i*.025,27,.113,'#b49971',E+.45+i*.17,.392)),
 group('Annular burner',[
   pipe(.527,.351,.415,[0,0,0],'#ca7340','x','hot'),
   drum(.046,.473,[0,.537,0],orange,'x','copper',wheel(20)),
   pipe(.592,.525,.053,[-.203,0,0],grey)
 ],[.035,0,0],seat(E+1.15,.95,[1.9,0,0],.22)),
 ...list(6,i=>rotor('Compressor '+i,.353+.18*i,.508+i*.05,31,.117,ice,E+1.6+i*.19,.483)),
 rotor('Wide chord fan',1.512,1.131,22,.367,'#7494aa',E+3,.392),
 group('Spinner',[
   {shape:'lathe',axis:'x',profile:[[.325,0],[.308,.12],[.215,.319],[.131,.397],[.038,.441]],color:ink,material:'satin'},
   drum(.062,.049,[.428,0,0],ice),
   {shape:'tube',radius:.014,path:list(19,i=>{const r=.042+.013*i;return [.45-3.45*r*r,r*Math.sin(i*.327),r*Math.cos(i*.327)]}),color:ice,material:'satin'},
   box([.056,.021,.087],[.04,.326,0],orange)
 ],[1.6,0,0],{...seat(E+3.45,1,[1.9,-.2,0],.24),move:{type:'spin',axis:'x',speed:.392,delay:T[2]+6.6}}),
 group('Fan nozzle',[
   pipe(1.222,1.166,.711,[-.317,0,0],blue),
   pipe(1.246,1.194,.113,[-.694,0,0],grey)
 ],undefined,seat(E+2.3,1,[-2,0,0],.2)),
 group('Bypass nacelle',[
   pipe(1.292,1.176,.66,[1.53,0,0],teal,'x','satin'),
   {...pipe(1.293,1.167,.218,[1.963,0,0],ice,'x',al),round:.057},
   pipe(1.294,1.285,.062,[1.746,0,0],orange,'x','satin'),
   pipe(1.25,1.18,.05,[1.18,0,0],grey)
 ],undefined,seat(E+3.95,1.6,[2.4,0,0],.34)),
 group('Pylon',[
   box([.285,.655,.238],[-.95,.963,0],grey,st),
   fin([[-1.96,1.24],[-1.55,1.61],[.173,1.764],[1.04,1.297],[.021,1.297],[-.59,1.234]],.368,grey),
   // Both cowl halves hang from the pylon like wings, over the core, until the fan is in.
   group('Cowl halves',[
    patch(cowl,teal,'satin',.045),
    patch([.12,1.13].map(x=>arc(x,1.24,-1.5,1.45,18,0)),grey,al,.02),
    box([.09,.03,.09],[.25,-1.29,.09],ice,st,row(4,.27))
   ],undefined,{...both,...hinge(E+3.5,1.5,[[0,1.29,.06],[1,1.29,.06]],-47)})
 ],undefined,seat(T[2]+.7,1.1,[0,-1.7,0],.2))
]
add(group('Powerplants',engine,[2.28,-1.872,5.85],both))

let serial = 0
function label (parts) {
 for (const part of parts) {
  part.name ??= part.shape+' '+(++serial)
  if (part.group) label(part.group)
 }
}
label(parts)
export { shots }
export const walk = {person:1.75,from:[-10.9,.03,0],look:[13,1,0],ways:['Honeycomb deck'],not:['Wing box','Empennage','Panel bays','Nose fairing','Carry through spars','Tail cone']}
export default {title:'Halvane 38 • First light',person:1.75,light:'dark',detail:'normal',view:{yaw:52,pitch:14},parts,shots}
