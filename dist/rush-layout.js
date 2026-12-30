// Metres and m/s. The attack travels toward +X. Each row is [x, z, vx, vz].
// The same initial lanes drive the practice session and the AI scenario tests.
export function rushLayout(attackers,defenders){
 if(![1,2,3].includes(attackers)||![0,1,2,3].includes(defenders))throw RangeError('Invalid rush size');
 return {
  attack:[[5.4,-3.6,6.6,0],[5.1,3.8,6.4,0],[2,0,6,0]].slice(0,attackers),
  defense:defenders===1?[[13,-.7,1.4,0]]:[[13,-2.7,1.3,0],[13.5,3.4,1.5,0],[10.5,0,1.1,0]].slice(0,defenders)
 };
}
