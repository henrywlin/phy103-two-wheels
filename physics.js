// Positive angular speeds are counterclockwise on the left and clockwise on the right.
function solve({m,M,r,R,w,F}) {
  const a = 2*F/(m*r), b = 2*F/(M*R);
  const stop = R*w / (r*a + R*b);
  const left = a*stop, right = M*w/(m+M);
  const inertiaL = m*r*r/2, inertiaR = M*R*R/2;
  function state(t) {
    const s = Math.min(t,stop);
    const spinL = a*s, spinR = t >= stop ? right : w-b*s;
    return {
      L: spinL, R: spinR,
      thetaL: a*s*s/2 + left*(t-s),
      thetaR: w*s-b*s*s/2 + right*(t-s),
      angularMomentum: inertiaL*spinL - inertiaR*spinR,
      externalTorque: t < stop ? (r+R)*F : 0
    };
  }
  return {a,b,stop,left,right,state};
}
if (typeof module !== "undefined") module.exports = solve;
