// Field routes 2026-12. World-space control points, in metres. Keep each
// flight inside one terrain tile so its height samples include the snapped edge.
const campusFlights = [
  // Bottom, top, width, number of treads, metal rails.
  [-4021,2204,-4035,2220,4.6,30,true],    // pond path to the car park
  [-4098,2136,-4109,2134.5,17,16,false],   // lower flight below the main road
  [-4099,2190,-4115,2184,4.1,24,true],    // passage exit to Gowun entrance
  [-4137,2175,-4155,2172,4.4,26,false],   // toward the stadium
  // The DEM smooths away the retaining walls. Reconstruct the elevated route
  // with two landings and finish six storeys above Engineering's first floor.
  [-4100,2227,-4116,2227,4,34,true,null,41],
  [-4118,2229,-4118,2255,4,58,true,41,51],
  [-4116,2257,-4104,2257,4,24,true,51,55],
].map(([x,z,u,v,width,count,rails,bottom,top])=>{
  const length=Math.hypot(u-x,v-z);
  return {x,z,u,v,length,ax:(u-x)/length,az:(v-z)/length,half:width/2,count,rails,bottom,top};
});
const campusLandings=[[-4118,2227,41],[-4118,2257,51],[-4102,2257,55]];
const gateArmOffset = -11;

function overlapsCampusPath(x,z) {
  return (x>=-4135 && x<=-4119 && z>=2069 && z<=2090) ||
    (x>=-4125 && x<=-4082 && z>=2187 && z<=2264) ||
    (x>=-4082 && x<=-4033 && z>=2210 && z<=2238) ||
    (x>=-4040 && x<=-4000 && z>=2179 && z<=2224 && Math.abs(x+z+1815)<12) ||
    (x>=-3997 && x<=-3970 && z>=2105 && z<=2131);
}

function campusPathBlocked(x,z) {
  if (x < -4160 || x > -3960 || z < 2109 || z > 2260) return false;
  const dx=x+3981, dz=z-2123;
  const r=dx*gateCos-dz*gateSin, f=dx*gateSin+dz*gateCos;
  if (Math.abs(r)<5.35 && Math.abs(f)<2.55) return true;
  if (Math.abs(r+8)<1.98 && Math.abs(f)<.49) return true;
  if (Math.abs(r+7.85)<2.55 && Math.abs(f-gateArmOffset)<.46) return true;
  if (x>=-4121 && x<=-4099 && z>=2224) {
    if (x>=-4100.4 && z>=2255 && z<=2259) return true;
    if (Math.abs(x+4120)<.34 && z>2224.7 && z<2259.3) return true;
    if (Math.abs(z-2225)<.34 && x< -4116) return true;
    if (Math.abs(z-2259)<.34 || (Math.abs(z-2255)<.34 && x>=-4104)) return true;
  }
  for (const s of campusFlights) {
    if (!s.rails) continue;
    const a=(x-s.x)*s.ax+(z-s.z)*s.az;
    const b=(z-s.z)*s.ax-(x-s.x)*s.az;
    // Include the end posts. The walking radius must overlap the adjacent
    // landing guard even when a diagonal step crosses the joint.
    const reach=walkerRadius+.04;
    if (a>=-reach && a<=s.length+reach && Math.abs(Math.abs(b)-s.half)<=reach) return true;
  }
  return false;
}

// The walking lens interpolates the treads on the same tile mesh used to
// generate them. No cached heights survive LOD swaps or a city reset.
function campusPathHeight(x,z,y) {
  if (x < -4160 || x > -4016 || z < 2125 || z > 2260) return y;
  // The lower hall stair's approach extends a metre over the eastern tile seam.
  const tile=tiles.get(key(x < -4094 && z < 2150 ? -9 : Math.floor(x/tileSize),Math.floor(z/tileSize)));
  const stairs=tile?.ground?.userData.flights;
  if (!stairs) return y;
  if (z>=2184 && z<=2227 && x>=-4096 && x<=-4080)
    return Math.max(y,passageFloor(x,z));
  for (const [u,v,h] of campusLandings) {
    if (Math.abs(x-u)<=2 && Math.abs(z-v)<=2) return h;
  }
  for (const {s,levels} of stairs) {
    const a=(x-s.x)*s.ax+(z-s.z)*s.az;
    const apron=s.top ? 0 : 1.8;
    if (a < -apron || a>s.length+apron) continue;
    const b=(z-s.z)*s.ax-(x-s.x)*s.az;
    if (Math.abs(b)>s.half) continue;
    const k=clamp(a/s.length,0,1)*s.count, i=Math.min(s.count-1,Math.floor(k));
    const h=lerp(levels[i],levels[i+1],k-i);
    const edge=s.rails ? 1 : clamp((s.half-Math.abs(b))/1.6,0,1);
    const weight=apron ? clamp(1+Math.min(a,s.length-a)/apron,0,1) : 1;
    return lerp(y,Math.max(h,y),edge*weight);
  }
  return y;
}

// Even out the crossfall under the shop. Blend into the downhill road at
// the north end and into the parking area at the opposite end.
function passageFloor(x,z) {
  const slope=31.38+.13*(z-2200);
  return slope - Math.max(2195-z,0)*.68 - Math.max(z-2220,0)*.52
    - Math.max(x+4089,0)*.68 - Math.max(-4094-x,0)*.65;
}

function pavePassage(batch) {
  const point=(x,z)=>[x,passageFloor(x,z),z];
  for (const [x,u] of [[-4096,-4094],[-4094,-4089],[-4089,-4080]]) {
    for (let z=2184;z<2227;z++) {
      const tint=z%2?0xaba498:0xb5ae9f;
      batch.tri(...point(x,z),...point(x,z+1),...point(u,z),tint);
      batch.tri(...point(u,z),...point(x,z+1),...point(u,z+1),tint);
    }
  }
}

function addCampusFlight(batch,s,ground) {
  const step=s.length/s.count, levels=[];
  const point=(i,r)=>[s.x+s.ax*i*step-s.az*r,s.z+s.az*i*step+s.ax*r];
  for(let i=0;i<=s.count;i++) {
    // Limit crossfall compensation so that the top steps don't run downhill.
    const center=ground(...point(i,0));
    const edge=Math.max(center,ground(...point(i,-s.half)),ground(...point(i,s.half)));
    levels.push(s.top ? lerp(s.bottom ?? levels[0] ?? center,s.top,i/s.count)
      : Math.max(levels.at(-1) ?? center,Math.min(center+.28,edge+.09)));
  }
  for(let i=0;i<s.count;i++) {
    const a=point(i,-s.half), b=point(i,s.half);
    const c=point(i+1,-s.half), d=point(i+1,s.half);
    const y=levels[i+1];
    const stone=i%2?0xb7b3a9:0xc3bfb6;
    batch.tri(a[0],y,a[1],b[0],y,b[1],c[0],y,c[1],stone);
    batch.tri(c[0],y,c[1],b[0],y,b[1],d[0],y,d[1],stone);
    batch.face(...b,...a,levels[i]-.1,y,0x827e79);
    for (const side of [-1,1]) {
      const left=side<0;
      batch.face(...(left?a:d),...(left?c:b),s.top?32:Math.min(levels[i],y)-2,y,0x969286);
    }
  }
  if (s.rails) for (const side of [-1,1]) {
    const rail=0x716454, yaw=-Math.atan2(s.az,s.ax);
    for (let i=0;i<=s.count;i=Math.min(s.count,i+4)) {
      const [x,z]=point(i,side*s.half);
      batch.box(x,levels[i]-.16,z,.15,1.26,.15,yaw,rail);
      if (i===s.count) break;
      const j=Math.min(s.count,i+4);
      const [u,v]=point(j,side*s.half);
      for (const h of [.53,1.02]) {
        const y=levels[i]+h, top=levels[j]+h;
        const a=[x,y,z], b=[u,top,v], c=[x,y+.09,z], d=[u,top+.09,v];
        batch.tri(...a,...b,...c,rail);
        batch.tri(...c,...b,...d,rail);
        batch.tri(...a,...c,...b,rail);
        batch.tri(...c,...d,...b,rail);
      }
    }
  }
  return {s,levels};
}

function campusGateOffice(batch,ground) {
  const point=(r,f)=>[-3981+gateCos*r+gateSin*f,2123-gateSin*r+gateCos*f];
  const box=(r,f,y,w,h,d,tint)=>{
    const [x,z]=point(r,f);
    batch.box(x,y,z,w,h,d,gateYaw,tint);
  };
  const y=ground(...point(0,-2.2)), trim=0xbdbdb5;
  box(0,0,y-3,10,6.1,4.4,0x72838a);
  box(0,-.38,y+3.1,11.1,.43,5.75,trim);
  batch.face(...point(-4.6,-2.25),...point(4.6,-2.25),y+.65,y+2.79,0x72a4bc,3,8);
  for (const r of [-4.78,4.78]) box(r,-2.24,y-.8,.36,4,.45,0xb4c2c9);
  box(0,-2.64,y+2.76,9.2,.52,.22,0x1d383c);
  batch.face(...point(-3.3,-2.79),...point(3.3,-2.79),y+2.8,y+3.23,0xffffff,25);
  const base=ground(...point(-8,0));
  for (const r of [-9.55,-6.45]) box(r,0,base-.6,.12,3.18,.12,0x68767a);
  box(-8,0,base+.61,3.1,1.96,.15,0xf2ebd8);
  box(-8,-.088,base+.61,3.1,.36,.06,0x567753);
  // Plan view of the actual four building footprints on the wayfinding panel.
  for (const [r,h,w,d] of [[-8.96,1.55,.36,.45],[-8.27,1.86,.24,.76],
    [-7.7,1.44,.75,.17],[-7.12,1.71,.44,.49]]) box(r,-.095,base+h,w,d,.06,0x758897);
  const arm=ground(...point(-10,gateArmOffset));
  box(-10,gateArmOffset,arm-1,.52,2.3,.55,0x556174);
  box(-7.85,gateArmOffset,arm+1.03,4.3,.15,.16,0xe7e1d4);
  for (let i=0;i<5;i++) box(-9.64+i*.82,gateArmOffset,arm+1,.41,.21,.18,0xbd433e);
}

function buildCampusPaths(batch,t) {
  if (t.z!==2048 || (t.x!==-4096 && t.x!==-4608)) return;
  const geo=t.ground.geometry;
  const ground=(x,z)=>campusMeshHeight(t,geo.attributes.position,geo.parameters.widthSegments,x,z);
  if (t.x===-4096) {
    campusGateOffice(batch,ground);
    pavePassage(batch);
  }
  if (t.x===-4608) {
    for (const [x,z,y] of campusLandings) {
      batch.box(x,32,z,4,y-32,4,0,0x969286,0xc3bfb6);
      batch.box(x,y,z+(z===2227?-1.9:1.9),4,1.02,.2,0,0x706654);
      if (x===-4118) batch.box(x-1.9,y,z,.2,1.02,4,0,0x706654);
      else batch.box(x,y,z-1.9,4,1.02,.2,0,0x706654);
    }
  }
  t.ground.userData.flights=campusFlights.filter(s=>s.x>=t.x && s.x<t.x+tileSize)
    .map(s=>addCampusFlight(batch,s,ground));
}

function paintCampusPaths(g,t,hi) {
  if (t.z!==2048 || (t.x!==-4096 && t.x!==-4608)) return;
  g.save();
  const paths=[
    [-3966,2125,-3981,2119,-3990,2117,-3973,2118],
    [-4006,2164,-4007,2182,-4021,2204,-4035,2220,-4055,2225,-4070,2224,-4091,2221,-4091,2236],
    [-4091,2221,-4091,2192,-4085,2182,-4074,2170],
    [-4091,2192,-4099,2190,-4115,2184,-4125,2183],
    [-4091,2227,-4118,2227,-4118,2257,-4102,2257],
    [-4134,2176,-4155,2172,-4178,2171],
  ];
  for (const path of paths) {
    line(g,path,5.4,'#8b8883');
    line(g,path,4.9,'#c4bbae');
  }
  g.translate(-4069,2222);
  g.rotate(.24);
  g.fillStyle='#68686b';
  g.fillRect(-10,-6,29,15);
  if (hi) {
    g.fillStyle='#f5eed7';
    for(let i=0;i<=10;i++)g.fillRect(-9+i*2.7,3.3,.36,5.2);
    g.fillRect(-9,8.2,27,.34);
    g.fillStyle='#df8b41';
    for(let i=0;i<9;i++)g.fillRect(-9+i*3,-3,.7,.7);
  }
  g.restore();
}
