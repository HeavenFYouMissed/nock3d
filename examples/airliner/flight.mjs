// The three flights through the build. T: the moment of the model's clock each one starts at; what falls between two of
// them happens while nobody looks. The waves of the model run at the speed the camera has here.
export const T = [0,11.4,20.6]
const key = (at,from,fov,look,more) => ({at,from,fov,look,...more})
export const shots = [
 {name:'The ribs close',time:T[0],seconds:8.9,rail:{ahead:3,bank:9},keys:[
  key(0,[16.6,1.5,1.9],58,[8.5,.5,-.3]),
  key(1.3,[9.75,.62,.4],68,[3,1.15,-.1]),
  key(3.2,[3.1,1.05,-.5],74,[-3.5,1.3,.25]),
  key(5.2,[-3.9,.6,.42],72,[-9,1,-.05]),
  key(6.7,[-8,.72,0],62,[-13,.65,0]),
  key(8.9,[-9.6,.6,0],56,[-13.6,.6,0])
 ]},
 {name:'The cabin closes',time:T[1],seconds:8.7,rail:{ahead:1.25,bank:5},keys:[
  key(0,[-11.4,1.62,0],72,[-7.6,.85,0]),
  key(1.7,[-5.11,1.62,.1],74,[-1.3,.95,.05]),
  key(3.1,[.07,1.58,-.14],76,[2.8,1.15,.85]),
  key(4,[3.4,1.58,-.12],76,[6.3,1.12,.9]),
  key(4.95,[6.92,1.58,.05],70,[10.5,1.1,.1]),
  key(6.05,[11,1.42,0],64,[15,1.2,0]),
  key(7,[13.75,1.36,0],66,[17,1.25,0]),
  key(8.7,[14.45,1.36,0],64,[17.6,1.2,0])
 ]},
 {name:'First light',time:T[2],seconds:11,rail:{ahead:2,bank:5},keys:[
  key(0,[17.5,2.4,7.6],50,[4,.5,2.4]),
  key(1.9,[11.4,1.1,7.7],50,[2,-.3,3.6]),
  key(3.4,[8.6,-.7,9.2],40,[3.1,-1.7,5.86]),
  key(4.9,[7.7,-1.35,8.2],41,[3.3,-1.8,5.85]),
  key(6.3,[10,-1.3,7],42,[3.4,-1.6,5.4]),
  key(7.5,[17.6,-1.9,9.6],42,[4.4,.1,2]),
  key(8.7,[25.1,-2.5,11.2],44,[4.6,.8,.6]),
  key(11,[25.5,-2.5,11.5],44,[4.6,.8,.6])
 ]}
]
