// Kestrel Mk. IV | dimensions in metres
const parts=[], rad=Math.PI/180, {sin,cos,PI}=Math
const armor='#717961',light='#919578',mid='#606950',dark='#444e40',edge='#a1a38a',seam='#303730',
 rubber='#343739',iron='#515354',steel='#838483',bare='#a8a99c',rust='#735b48',glass='#29586a',white='#efe9ce',red='#bf492d',canvas='#877958'
let out=parts, serial=0
function add(name,shape,at,color,opts={}){
 out.push({name:name+" "+(++serial),shape,at,color,material:color==rubber?'rubber':[iron,steel,bare,rust].includes(color)?'satin':'matte',wire:'none',...opts})
}
function group(name,at,turn,f){const save=out; out=[];f();save.push({name,at,turn,group:out});out=save}
const box=(n,a,size,c,r=0,t=[0,0,0],extra={})=>add(n,'box',a,c,{size,round:r,turn:t,...extra})
const cyl=(n,a,r,h,c,axis='y',extra={})=>add(n,'cylinder',a,c,{radius:r,height:h,axis,...extra})
const ring=(n,a,r,i,h,c,axis='y',extra={})=>add(n,'pipe',a,c,{radius:r,innerRadius:i,height:h,axis,...extra})
const bar=(n,a,b,r,c)=>add(n,'cylinder',undefined,c,{between:[a,b],radius:r})
const tube=(n,path,r,c,closed=false)=>add(n,'tube',undefined,c,{path,radius:r,closed})
const loft=(n,rows,c)=>add(n,'loft',undefined,c,{smooth:false,sections:rows.map(([x,w,b,t,taper=1,round=0])=>({x,width:w,height:t-b,y:(b+t)/2, taper:1-taper,round}))})
const sides=[-1,1]
function circle(num,f,start=0){for(let i=0;i<num;i++)f(cos(i*2*PI/num+start),sin(i*2*PI/num+start),i)}
function grab(x,y,z,l,axis='z',c=steel,h=.09){
 const p=(v,u)=>[x+(axis=='x'?v:0),y+u,z+(axis=='z'?v:0)]
 tube('Grab iron',[p(-l/2,-.01),p(-l/2,h*.73),p(-l*.37,h),p(l*.37,h),p(l/2,h*.73),p(l/2,-.01)],.015,c)
}
// Chassis and glacis
loft('Welded lower tub',[[-3.4,2.22,.84,1.46],[-2.93,2.22,.45,1.46],[2.74,2.22,.45,1.46],[3.51,2.22,1.11,1.21]],dark)
loft('Upper hull',[[-3.43,2.38,1.41,1.64],[-3.12,2.94,1.44,1.76],[1.91,2.94,1.44,1.76],[2.85,2.36,1.41,1.47],[3.56,2.36,1.115,1.25]],armor)
box('Chin stiffener',[3.5,1.167,0],[.135,.15,2.366],mid,.022)
for(let s of sides){
 // tangent line from ground run to end wheel
 const X=2.99,Y=.797,R=.524,B=2.4,H=.073
 const a=Math.acos(R/Math.hypot(X-B,Y-H))-Math.atan2(X-B,Y-H)
 const arc=R*(PI-a), ramp=(X-B)*cos(a)+(Y-H)*sin(a), half=X+arc+ramp+B
 const count=90, pitch=half*2/count,z=s*1.525
 function point(d){
   if(d<X)return [d,Y+R,0]
   if(d<X+arc){let q=(d-X)/R;return [X+R*sin(q),Y+R*cos(q),-q]}
   if(d<half-B){let t=half-B-d;return [B+t*cos(a),H+t*sin(a),a-PI]}
   return [half-d,H,-PI]
 }
 for(let i=0;i<count;i++){
   const k=i<count/2?1:-1,[x,y,q]=point(k==1?i*pitch:(count-i)*pitch)
   group('Shoe '+s+' / '+i,[k*x,y,z],[0,0,k*q/rad],()=>{
     box('Track casting',[0,0,0],[pitch*.91,.089,.622],i%3==0?'#494a46':iron,.009)
     for(let j of sides)box('Traction block',[0,.055,j*.145],[pitch*.71,.038,.253],rubber,.007)
     cyl('Hinge',[pitch/2,0,0],.036,.66,steel,'z')
     cyl('Pin cap',[pitch/2,0,s*.333],.022,.016,iron,'z')
     box('Guide tooth',[0,-.085,0],[.083,.1,.048],iron,.009)
   })
 }
 for(let i=-3;i<=3;i++){
   const x=i*.731,y=.476
   bar('Swing arm',[x-.22,.76,1.1*s],[x,y,1.23*s],.097,mid)
   cyl('Axle',[x,y,s*1.38],.13,.6,iron,'z')
   for(let j of sides){
     const Z=z+.151*j
     cyl('Tyre',[x,y,Z],.36,.208,rubber,'z')
     cyl('Wheel web',[x,y,Z],.326,.222,mid,'z')
   }
   const face=z+s*.265
   ring('Bead',[x,y,face],.325,.294,.031,light,'z')
   ring('Dished rim',[x,y,face],.264,.239,.02,armor,'z')
   cyl('Boss',[x,y,face+s*.022],.164,.064,armor,'z')
   cyl('Hub cover',[x,y,face+s*.067],.1,.048,light,'z',{round:.01})
   cyl('Oil plug',[x,y,face+s*.096],.045,.024,mid,'z')
   circle(8,(u,v)=>cyl('Stud',[x+.134*u,y+.134*v,face+s*.06],.015,.023,bare,'z'))
 }
 for(let i=-2;i<=2;i++){
   const x=i*1.12
   cyl('Roller spindle',[x,1.12,1.405*s],.055,.672,steel,'z')
   for(let j of sides)cyl('Return roller',[x,1.12,z+.14*j],.156,.18,rubber,'z')
   cyl('Roller hub',[x,1.12,z+s*.235],.104,.035,light,'z')
 }
 for(let k of sides){
   const x=k*X,y=Y
   cyl('Final drive shaft',[x,y,s*1.412],.215,.68,dark,'z')
   for(let j of sides){
     const Z=z+.191*j
     if(k<0)add('Drive sprocket','gear',[x,y,Z],steel,{radius:.48,teeth:19,depth:.127,toothDepth:.055,holeRadius:.15,bevel:.004})
     else cyl('Tension idler',[x,y,Z],.478,.128,iron,'z')
     cyl('Core',[x,y,Z],.364,.15,mid,'z')
   }
   const f=z+s*.27
   ring('Wheel lip',[x,y,f],.369,.33,.04,light,'z')
   circle(9,(u,v)=>cyl('Recess',[x+.268*u,y+.268*v,f],.052,.014,seam,'z'))
   cyl('Wheel flange',[x,y,f],.204,.079,armor,'z')
   cyl('Cap',[x,y,f+.06*s],.135,.072,mid,'z',{round:.012})
   circle(9,(u,v)=>cyl('Flange stud',[x+.167*u,y+.167*v,f+s*.047],.018,.027,bare,'z'))
 }
 // track guards 
 box('Fender',[0,1.438,s*1.521],[6.61,.084,.81],mid,.014)
 for(let k of sides){
   box('Mudguard nose',[3.449*k,1.355,s*1.53],[.39,.074,.79],armor,.013,[0,0,-26*k])
   box('Mud flap',[3.642*k,1.096,s*1.53],[.054,.37,.76],rubber,.01,[0,0,6*k])
   box('Clamp',[3.667*k,1.231,s*1.53],[.03,.059,.76],steel,.005)
   for(let j=-2;j<=2;j++)cyl('Rivet',[3.685*k,1.237,s*1.53+.15*j],.014,.023,bare,'x')
 }
 for(let i=-3;i<=3;i++){
   const x=i*.845,h=(Math.abs(i)==3?.4:.55)
   box('Skirt backing',[x,1.51-h/2,s*1.899],[.841,h,.069],dark,.009)
   box('Skirt panel',[x,1.517-h/2,s*1.949],[.819,h-.022,.078],[mid,armor,armor,mid,armor,mid,armor][i+3],.014)
   for(let k of sides){
     box('Skirt hanger',[x+k*.285,1.442,s*1.993],[.118,.137,.031],light,.007)
     cyl('Hinge pin',[x+k*.285,1.505,s*1.999],.032,.153,dark,'x')
     cyl('Skirt nut',[x+k*.285,1.416,s*2.013],.022,.023,steel,'z')
     cyl('Skirt nut',[x+k*.32,1.574-h,s*1.994],.018,.02,bare,'z')
   }
 }
}

cyl('Turret race',[-.16,1.79,0],1.24,.09,seam)
cyl('Turret collar',[-.16,1.845,0],1.285,.075,mid)
// The cheek edges wrap around the elevation axis. Cut both armour courses
// with the same socket so the gap continues across the horizontal seam.
// Keep the original barrel origin [1.74, 2.3, 0] on the same line at 3 degrees.
const pivotX=1.425, gunOffset=(1.74-pivotX)/cos(3*rad)
const pivotY=2.3-gunOffset*sin(3*rad)
const drum=.374, halfSpan=.398, gap=.016
// A circular seat with radial returns at the brow and sill.
const seat=[]
for(let a=60;a<=300;a+=4)seat.push([(drum+gap)*cos(a*rad),(drum+gap)*sin(a*rad)])
seat.push([.3,-.52],[.5,-.52],[.5,.52],[.3,.52])
const socket={shape:'extrude',outline:seat,at:[pivotX,pivotY,0],
 depth:2*(halfSpan+gap),bevel:0,rim:.003,color:seam}
// x, width, underside, armour split, brow, top width fraction
const nose=[
 [1.425,1.598,1.856,2.18,2.711,.811],
 [1.593,1.407,1.9,2.18,2.667,.84],
 [1.709,1.297,1.997,2.18,2.57,.876],
 [1.775,1.235,2.101,2.197,2.466,.929],
 [1.808,1.189,2.205,2.266,2.362,.966]
]
// Set the chin slightly back and widen its pocket where the two courses overlap.
loft('Turret chin',[[-2.11,2.13,2.05,2.18],[-1.54,2.86,1.865,2.18],[.81,2.9,1.865,2.18],
 ...nose.map(([x,w,b,h])=>[x-.004,w-.012,b,h])],mid)
out.at(-1).cut=[{...socket,depth:socket.depth+.001}]
loft('Faceted turret',[[-2.11,2.13,2.171,2.66,.86],[-1.54,2.86,2.171,2.785,.78],[.81,2.90,2.171,2.785,.78],
 ...nose.map(([x,w,,h,t,k])=>[x,w,h-.009,t,k])],armor)
out.at(-1).cut=[socket]
box('Roof plate',[-.375,2.79,0],[2.318,.039,2.18],light,.018)
group('Elevation cradle',[pivotX,pivotY,0],[0,0,3],()=>{
 cyl('Trunnion shaft',[0,0,0],.109,1.044,seam,'z')
 cyl('Mantlet',[0,0,0],drum,2*halfSpan,mid,'z',{round:.008})
 group('L7 gun',[gunOffset,0,0],[0,0,0],()=>{
  const gun=(x1,x2,r,c,r2=r)=>cyl('Gun',[ (x1+x2)/2,0,0],r,x2-x1,c,'x',{radiusTop:r2})
  cyl('Collar flange',[.009,0,0],.273,.224,armor,'x',{round:.012})
  cyl('Flange stud',[.128,.24,0],.017,.024,steel,'x',{around:{count:10,axis:'x'},round:.003})
  add('Cast collar','lathe',[0,0,0],armor,{axis:'x',smooth:false,
    profile:[[.212,.105],[.212,.142],[.204,.163],[.177,.418],[.177,.471]]})
  ring('Retainer seat',[.432,0,0],.19,.165,.035,dark,'x')
  ring('Retaining nut',[.495,0,0],.204,.158,.111,light,'x')
  ring('Barrel gland',[.535,0,0],.165,.137,.091,iron,'x')
  gun(.55,4.29,.141,iron,.098)
  gun(.635,1.68,.156,mid,.146)
  gun(1.68,2.26,.195,armor,.192)
  gun(2.26,3.18,.139,armor,.124)
  gun(3.18,3.985,.124,mid,.115)
  for(let [x,r] of [[.637,.17],[1.11,.164],[1.683,.2],[2.245,.2],[2.71,.15],[3.18,.14],[3.98,.127]])gun(x-.027,x+.027,r,dark)
  gun(3.61,3.692,.124,white)
  gun(3.73,3.812,.123,white)
  gun(4.13,4.285,.122,iron,.171)
  cyl("Bore shadow",[4.289,0,0],.082,.012,rubber,"x")
  ring('Brake',[4.611,0,0],.176,.079,.654,iron,'x',{cut:[-.18,0,.18].map(y=>({shape:'box',at:[y,0,0],size:[.109,.193,.53]}))})
  ring('Muzzle lip',[4.947,0,0],.18,.08,.057,steel,'x')
 })
})
export default { title:'Kestrel Mk. IV',parts }


// Crew stations
function scope(x,y,z,w=.22){
 box('Periscope housing',[x,y+.065,z],[.19,.145,w],mid,.015)
 box('Optical gasket',[x+.098,y+.078,z],[.021,.091,w-.023],seam,.008)
 box('Prism glass',[x+.111,y+.078,z],[.01,.061,w-.049],glass,.004)
 box('Glint',[x+.118,y+.096,z],[.005,.007,w-.059],'#88b7bb')
 box('Visor',[x+.036,y+.144,z],[.226,.022,w+.019],armor,.004)
}
for(let s of sides){
 const x=s>0?-.48:-.8,z=s*.563,y=s>0?3.049:2.866
 cyl('Coaming',[x,2.828,z],.454,.065,mid)
 if(s>0){
   cyl('Cupola',[x,2.94,z],.414,.186,dark)
   circle(10,(u,v,i)=>group('Vision block '+i,[x+.399*u,2.859,z+.399*v],[0,-36*i,0],()=>scope(0,0,0,.222)))
   cyl('Sight ring',[x,3.04,z],.488,.049,light)
 }
 cyl('Seal',[x,y,z],.372,.053,seam)
 cyl('Hatch',[x,y+.055,z],.354,.082,armor,'y',{round:.014})
 cyl('Hatch centre',[x,y+.098,z],.274,.019,light)
 grab(x+.125,y+.105,z,.224,'z',dark,.067)
 for(let j of sides){
   box('Hinge plate',[x-.321,y+.069,z+j*.113],[.177,.049,.084],mid,.008)
   cyl('Pintle',[x-.39,y+.056,z+j*.113],.048,.11,steel,'z')
   box('Pivot pad',[x-.39,y+.01,z+j*.113],[.094,.096,.105],mid,.008)
 }
 for(let i=0;i<6;i++)cyl('Roof fastener',[-1.403+i*.407,2.815,1.01*s],.021,.025,steel)
 grab(s>0?.202:-.177,2.806,s*.978,.298,'x',dark)
 cyl('Antenna plinth',[-1.373,2.84,s*.901],.095,.102,mid)
 cyl('Aerial base',[-1.373,2.937,s*.901],.056,.13,rubber)
 for(let i=0;i<4;i++)cyl('Insulator',[-1.373,2.903+.033*i,s*.901],.064,.015,iron)
 const tip=[-1.65,s>0?4.34:3.95,s*1.02]
 bar('Whip',[-1.373,2.99,s*.901],tip,.009,dark)
 add('End cap','sphere',tip,iron,{radius:.016})
}
scope(.523,2.804,.602,.35)
scope(.537,2.804,.279,.17)
box('Gunner sight',[.253,2.948,-.534],[.489,.309,.489],mid,.031)
box('Sight brow',[.298,3.103,-.534],[.543,.054,.545],armor,.014)
box('Recess',[.499,2.953,-.534],[.047,.209,.399],seam,.009)
for(let j of sides){
 cyl('Lens ring',[.531,2.953,-.534+j*.093],.082,.03,steel,'x')
 cyl('Optic',[.548,2.953,-.534+j*.093],.066,.023,glass,'x')
}
cyl('Air vent',[-1.182,2.884,0],.16,.167,dark)
cyl('Vent cap',[-1.182,2.962,0],.193,.062,armor,'y',{round:.018})
for(let i=0;i<5;i++)box('Vent grille',[-.835+.075*i,2.812,-.057],[.048,.02,.196],dark,.004)
// Turret cheek applique, unit markings and smoke launchers
for(let s of sides){
 group('Turret flank '+s,[-.368,2.47,s*1.284],[-s*27.3,0,0],()=>{
   for(let j=-1;j<=1;j++){
     const x=.736*j
     box('Applique',[x,0,0],[.724,.594,.119],j==-1?mid:armor,.016)
     for(let k of sides)for(let m of sides)cyl('Anchor',[x+.304*k,.235*m,s*.064],.02,.022,edge,'z')
   }
   // numeral 27
   const stripe=(x,y,w,h,c=white,t=0)=>box('Paint stencil',[x*s,y,s*.061],[w,h,.006],c,0,[0,0,s*t])
   for(let y of [-.148,0,.148])stripe(-.115,y,.178,.039)
   stripe(-.046,.074,.04,.115)
   stripe(-.184,-.074,.04,.115)
   stripe(.123,.148,.18,.039)
   stripe(.134,-.011,.042,.305,white,-22)
   stripe(-s*.807,0,.093,.58,white)
   stripe(-s*.681,0,.147,.58,red)
   stripe(-s*.555,0,.05,.58,white)
 })
 box('Discharger mount',[.657,2.29,s*1.436],[.668,.187,.218],dark,.019)
 for(let j=0;j<4;j++){
   let x=.392+j*.161
   const p=t=>[x+t*(.1+j*.138),2.31+.75*t,s*(1.485+t*(.65-j*.084))]
   bar('Smoke tube',p(-.074),p(.34),.068,mid)
   bar('Collar',p(.23),p(.269),.073,steel)
   bar('Cap',p(.33),p(.366),.069,rubber)
 }
}
// Bustle basket
box('Stowage shelf',[-2.374,2.129,0],[.608,.068,2.22],dark,.018)
for(let i=-3;i<=3;i++)bar('Rack upright',[-2.656,2.13,i*.364],[-2.656,2.638,i*.364],.02,mid)
for(let y of [2.235,2.412,2.625]){
 bar('Rack rail',[-2.655,y,-1.11],[-2.655,y,1.11],.023,armor)
 for(let s of sides)bar('Rack side',[-2.65,y,s*1.093],[-1.66,y,s*1.093],.023,armor)
}
for(let j=0;j<3;j++){
 const z=-.897+.304*j
 box('Jerry can',[-2.366,2.389,z],[.373,.471,.279],j==1?canvas:mid,.035)
 for(let k of sides)bar('Pressed rib',[-2.552,2.235,z+.1*k],[-2.552,2.543,z-.1*k],.012,light)
 grab(-2.327,2.622,z,.187,'x',dark,.059)
 cyl('Fuel cap',[-2.486,2.644,z],.049,.049,iron)
}
for(let i=0;i<2;i++){
 const x=-2.371,y=2.293+i*.263
 cyl('Bedroll',[x,y,.565],.14,.996,canvas,'z',{round:.024})
 for(let k of sides)cyl('Web strap',[x,y,.565+k*.342],.145,.056,'#564737','z')
 for(let r of [.045,.085,.116])ring('Cloth fold',[x,y,1.063],r,r-.009,.006,'#67583d','z')
}


// Driver, spare track and bow rigging. Local Y normal to glacis.
group('Bow',[2.73,1.507,0],[0,0,-17.18],()=>{
 box('Driver surround',[-.47, .021,.49],[.68,.058,.76],mid,.024)
 box('Driver hatch',[-.48,.067,.49],[.615,.051,.704],light,.023)
 for(let i=-1;i<=1;i++)scope(-.312,.089,.49+i*.212,.176)
 grab(-.62,.091,.49,.229,'z',dark,.055)
 for(let k of sides)cyl('Hinge',[-.777,.089,.49+.2*k],.045,.152,steel,'z')
 for(let i=0;i<4;i++){
   const x=-.729+.174*i
   box('Spare link',[x,.045,-.484],[.152,.094,.62],iron,.009)
   for(let j of sides)box('Rubber pad',[x,.103,-.484+.147*j],[.121,.038,.258],rubber,.006)
   cyl('Replacement pin',[x+.087,.052,-.484],.036,.65,steel,'z')
 }
 for(let j of sides){
   box('Spare track retainer',[-.462,.104,-.484+j*.293],[.787,.048,.056],armor,.008)
   for(let x of [-.842,-.078])box('Retainer foot',[x,.058,-.484+j*.293],[.046,.123,.065],mid,.005)
   box('Bow rub strip',[.131,.022,.52*j],[.078,.054,1.039],mid,.008)
   for(let i=0;i<5;i++)cyl('Rub strip stud',[.131,.053,j*(.1+i*.21)],.016,.015,steel)
 }
 for(let j of sides){
   const x=.452+.114*j
   tube('Tow cable',[[x-.106,.057,-.8],[x-.061,.058,-.627],[x+.023,.052,0],[x-.061,.058,.627],[x-.106,.057,.8]],.026,iron)
   for(let k of sides){
     const z=.923*k
     cyl('Cleat',[x-.146,.05,z],.046,.112,mid)
     cyl('Cleat flange',[x-.146,.103,z],.076,.02,steel)
     tube('Cable eye',[[x-.106,.057,.797*k],[x-.07,.057,z],[x-.146,.057,z+.078*k],[x-.222,.057,z],[x-.106,.057,.797*k]],.024,iron)
     bar('Swage',[x-.112,.057,.822*k],[x-.079,.057,.716*k],.036,steel)
   }
 }
 for(let j of sides){
    box('Cable tie',[.46,.092,j*.295],[.352,.043,.056],armor,.008)
    for(let x of [.29,.63])box('Tie support',[x,.05,.295*j],[.038,.102,.056],mid,.003)
 }
})
for(let s of sides){
 const z=s*1.568
 // Driving lamp and marker protected by steel cage
 box('Headlight bracket',[3.034,1.516,z],[.456,.094,.594],mid,.016)
 cyl('Lamp body',[3.06,1.69,z-.082*s],.139,.274,dark,'x',{round:.018})
 ring('Lamp rim',[3.198,1.69,z-.082*s],.143,.112,.069,steel,'x')
 cyl('Reflector',[3.215,1.69,z-.082*s],.112,.029,'#ffe4a2','x')
 cyl('Lens',[3.232,1.69,z-.082*s],.087,.011,'#fff6da','x')
 cyl('Marker',[3.102,1.634,z+.156*s],.083,.19,iron,'x')
 cyl('Amber lens',[3.21,1.634,z+.156*s],.064,.034,'#f39a39','x')
 for(let x of [2.924,3.264])grab(x,1.549,z,.552,'z',dark,.345)
 for(let j of sides)bar('Cage rail',[2.926,1.89,z+j*.197],[3.267,1.89,z+j*.197],.017,dark)
 for(let j of [-1,0,1])bar('Brush guard',[3.261,1.691+j*.073,z-.272],[3.261,1.691+j*.073,z+.272],.011,dark)
 // lockers, strapped tools
 for(let i=0;i<5;i++){
   const x=-2.442+i*1.13
   box('Fender locker',[x,1.603,1.679*s],[1.112,.26,.404],i%2==0?mid:armor,.022)
   box('Lid seam',[x,1.715,1.679*s],[1.116,.028,.414],seam,.006)
   box('Lid',[x,1.762,1.679*s],[1.118,.073,.434],armor,.012)
   for(let j of sides){
     box('Hasp',[x+.327*j,1.713,s*1.901],[.071,.135,.039],steel,.006)
     box('Latch',[x+.327*j,1.689,s*1.926],[.062,.041,.029],dark,.005)
   }
 }
 for(let x of [-2.423,-1.37,.937,1.689]){
   box('Tool clips',[x,1.823,s*1.685],[.064,.053,.286],dark,.005)
   box('Keeper',[x,1.865,s*1.685],[.05,.059,.12],mid,.009)
 }
 if(s>0){
 cyl('Shovel handle',[1.374,1.854,1.683],.034,1.382,'#ac8052','x')
 box('Spade',[2.209,1.83,1.683],[.418,.05,.286],steel,.024)
 cyl('Socket',[2.059,1.858,1.683],.046,.211,iron,'x')
 tube('D grip',[[.723,1.848,1.683],[.566,1.848,1.593],[.539,1.848,1.683],[.566,1.848,1.773],[.723,1.848,1.683]],.023,iron)
 }else{
 cyl('Axe shaft',[1.398,1.852,-1.683],.037,1.493,'#a57a47','x')
 box('Axe head',[2.126,1.858,-1.684],[.159,.101,.31],iron,.017)
 box('Cutting edge',[2.128,1.86,-1.845],[.222,.04,.056],bare,.009)
 }
 for(let j of sides)cyl('Cleaning rod',[-1.899,1.85,s*1.685+j*.043],.026,1.967,iron,'x')
 for(let x of [-2.85,-.963])box('End clamp',[x,1.846,s*1.685],[.079,.084,.164],steel,.013)
 // Engine deck and fuel filler
 box('Radiator frame',[-2.613,1.785,s*.595],[.961,.063,1.134],mid,.016)
 box('Intake',[-2.613,1.816,s*.595],[.869,.023,1.038],seam)
 for(let i=-5;i<=5;i++)box('Slat',[-2.618+i*.078,1.839,s*.595],[.046,.052,1.036],armor,.005,[0,0,22])
 for(let j of sides)box('Grille strap',[-2.615,1.873,s*.595+j*.316],[.917,.023,.037],light,.003)
 cyl('Filler',[-2.821,1.785,1.297*s],.121,.071,dark)
 cyl('Filler cap',[-2.821,1.832,1.297*s],.098,.044,light)
 box('Filler grip',[-2.821,1.863,1.297*s],[.158,.036,.026],iron,.003)
 // Rear lights and exhaust
 box('Lamp housing',[-3.223,1.556,s*1.662],[.174,.167,.377],mid,.014)
 box('Tail light',[-3.319,1.565,s*1.72],[.044,.092,.144],red,.015)
 box('Signal',[-3.319,1.565,s*1.577],[.044,.092,.092],'#ffb441',.015)
 box('Exhaust shield',[-3.43,1.362,.866*s],[.247,.481,.542],mid,.025)
 for(let j of sides){
   const z=s*.866+j*.123
   cyl('Exhaust flange',[-3.571,1.372,z],.122,.087,iron,'x')
   ring('Exhaust',[-3.687,1.372,z],.098,.076,.209,rust,'x')
   cyl('Carbon',[-3.646,1.372,z],.078,.01,seam,'x')
   ring('Rolled lip',[-3.796,1.372,z],.104,.075,.027,iron,'x')
 }
 box('Heat guard',[-3.582,1.588,s*.866],[.328,.045,.587],armor,.009)
 for(let end of sides){
   const x=end>0?3.384:-3.399
   box('Towing point',[x,1.024,.824*s],[.23,.2,.184],armor,.02)
   cyl('Shackle pin',[x+.086*end,1.016,.824*s],.052,.286,steel,'z')
   tube('Shackle',[[x+.086*end,1.016,.824*s-.114],[x+.249*end,.945,.824*s-.098],[x+.286*end,.922,.824*s],[x+.249*end,.945,.824*s+.098],[x+.086*end,1.016,.824*s+.114]],.032,iron)
 }
}
box('Engine access',[-3.421,1.273,0],[.111,.692,1.127],mid,.021)
box('Cooling outlet',[-3.48,1.328,0],[.037,.448,.997],seam,.007)
for(let j=-2;j<=2;j++)box('Louvre',[-3.53,1.335+j*.083,0],[.119,.044,1.012],armor,.006,[0,0,21])
box('Hitch plate',[-3.364,.891,0],[.225,.278,.391],armor,.014)
for(let j of sides)box('Jaw',[-3.55,.892+j*.081,0],[.267,.052,.225],iron,.019)
cyl('Tow pin',[-3.622,.902,0],.046,.296,steel)


// Paired armoured sight heads and lift fittings
for(let s of sides){
 group('Cheek fitting '+s,[1.213,2.386,s*.965],[0,s*48,0],()=>{
   box('Sight base',[0,0,-s*.045],[.521,.303,.235],mid,.026)
   box('Sight surround',[0,.008,s*.094],[.409,.201,.127],light,.019)
   box('Sight shutter',[0,.009,s*.158],[.337,.128,.019],seam,.005)
   if(s>0){
     cyl('Rangefinder',[0,.011,s*.17],.057,.031,glass,'z')
     ring('Rubber rim',[0,.011,s*.181],.061,.049,.024,iron,'z')
   }else box('Prism',[0,.01,s*.17],[.255,.066,.018],glass,.004)
   for(let k of sides)cyl('Sight bolt',[k*.226,-.092,s*.079],.016,.025,steel,'z')
 })
 for(let x of [-1.162,.696]){
   box('Lug pad',[x,2.823,s*.816],[.158,.043,.123],mid,.006)
   ring('Lift point',[x,2.893,s*.816],.078,.041,.056,mid,'z')
 }
 for(let x of [-1.877,-.747,.383,1.513]){
   box('Locker divider',[x,1.619,s*1.461],[.057,.298,.04],dark,.006)
 }
 bar('Rack corner',[-2.63,2.131,s*1.082],[-2.117,2.58,s*1.082],.014,mid)
}

