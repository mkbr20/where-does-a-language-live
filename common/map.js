// Small canvas map engine: pre-projected paths (Path2D), pan/zoom, hit testing.
const W0=930,H0=880;
async function getJSON(url,onp){
  const r=await fetch(url);const rd=r.body.getReader();let got=0,parts=[];
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;onp&&onp(got)}
  const b=new Uint8Array(got);let o=0;for(const p of parts){b.set(p,o);o+=p.length}
  return JSON.parse(new TextDecoder().decode(b));
}
async function loadAll(files,el){
  const got={};const tot=()=>Object.values(got).reduce((a,b)=>a+b,0);
  const out={};await Promise.all(Object.entries(files).map(async([k,u])=>{out[k]=await getJSON(u,n=>{got[k]=n;if(el)el.textContent='Loading the map '+(tot()/1e6).toFixed(1)+' MB'})}));
  return out;
}
function prep(shapes){for(const s of shapes){s.p=new Path2D(s.d);const b=s.b;s.cx=(b[0]+b[2])/2;s.cy=(b[1]+b[3])/2;delete s.d}return shapes}
function centroid(s){return [s.cx,s.cy]}
class MapView{
  constructor(canvas,draw){
    this.c=canvas;this.x=canvas.getContext('2d');this.draw=draw;this.k=1;this.tx=0;this.ty=0;this.dirty=true;
    this.ptrs=new Map();
    const ro=new ResizeObserver(()=>this.resize());ro.observe(canvas);this.ro=ro;
    canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();this.zoomAt(e.clientX-r.left,e.clientY-r.top,Math.exp(-e.deltaY*0.0015))},{passive:false});
    canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);this.ptrs.set(e.pointerId,[e.clientX,e.clientY]);this.moved=0});
    canvas.addEventListener('pointermove',e=>{
      if(!this.ptrs.has(e.pointerId)){this.onhover&&this.onhover(this.toMap(e));return}
      const prev=this.ptrs.get(e.pointerId);const now=[e.clientX,e.clientY];
      if(this.ptrs.size===1){this.tx+=now[0]-prev[0];this.ty+=now[1]-prev[1];this.moved+=Math.abs(now[0]-prev[0])+Math.abs(now[1]-prev[1]);this.dirty=true}
      else if(this.ptrs.size===2){const [a,b]=[...this.ptrs.values()];const o=a===prev?b:a;const d0=Math.hypot(prev[0]-o[0],prev[1]-o[1]),d1=Math.hypot(now[0]-o[0],now[1]-o[1]);const r=canvas.getBoundingClientRect();this.zoomAt((now[0]+o[0])/2-r.left,(now[1]+o[1])/2-r.top,d1/(d0||1));this.moved+=99}
      this.ptrs.set(e.pointerId,now)});
    const up=e=>{if(this.ptrs.has(e.pointerId)){this.ptrs.delete(e.pointerId);if(this.moved<6&&this.onclick)this.onclick(this.toMap(e))}};
    canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',e=>this.ptrs.delete(e.pointerId));
    const loop=()=>{if(this.dirty){this.dirty=false;this.render()}requestAnimationFrame(loop)};requestAnimationFrame(loop);
  }
  resize(){const r=this.c.getBoundingClientRect(),d=devicePixelRatio||1;this.w=r.width;this.h=r.height;this.c.width=r.width*d;this.c.height=r.height*d;this.dpr=d;if(!this.fitted){this.fit([0,0,W0,H0]);this.fitted=1}this.dirty=true}
  fit(b,pad=0.06){const w=b[2]-b[0],h=b[3]-b[1];const padL=this.padL||0,padR=this.padR||0,padB=this.padB||0,padT=this.padT||0;const aw=this.w-padL-padR,ah=this.h-padT-padB;this.k=Math.min(aw/w,ah/h)*(1-pad*2);this.tx=padL+aw/2-(b[0]+w/2)*this.k;this.ty=padT+ah/2-(b[1]+h/2)*this.k;this.dirty=true}
  zoomAt(px,py,f){const k=Math.max(0.3,Math.min(400,this.k*f));f=k/this.k;this.tx=px-(px-this.tx)*f;this.ty=py-(py-this.ty)*f;this.k=k;this.dirty=true}
  flyTo(b,pad=0.15){const cx=()=>((this.padL||0)/2-(this.padR||0)/2+this.w/2),cy=()=>this.h/2;const s={k:this.k,x:(cx()-this.tx)/this.k,y:(cy()-this.ty)/this.k};this.fit(b,pad);const e={k:this.k,x:(cx()-this.tx)/this.k,y:(cy()-this.ty)/this.k};const t0=performance.now(),D=matchMedia('(prefers-reduced-motion: reduce)').matches?1:800;
    const step=t=>{let u=Math.min(1,(t-t0)/D);u=u<.5?2*u*u:1-(-2*u+2)**2/2;this.k=Math.exp(Math.log(s.k)+(Math.log(e.k)-Math.log(s.k))*u);const X=s.x+(e.x-s.x)*u,Y=s.y+(e.y-s.y)*u;this.tx=cx()-X*this.k;this.ty=cy()-Y*this.k;this.dirty=true;if(u<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
  toMap(e){const r=this.c.getBoundingClientRect();const px=e.clientX-r.left,py=e.clientY-r.top;return {px,py,x:(px-this.tx)/this.k,y:(py-this.ty)/this.k}}
  render(){const x=this.x;x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,this.c.width,this.c.height);x.setTransform(this.k*this.dpr,0,0,this.k*this.dpr,this.tx*this.dpr,this.ty*this.dpr);this.draw(x,this)}
  hit(shapes,m){const x=this.x;x.setTransform(1,0,0,1,0,0);for(let i=shapes.length-1;i>=0;i--){const s=shapes[i],b=s.b;if(m.x<b[0]||m.x>b[2]||m.y<b[1]||m.y>b[3])continue;if(x.isPointInPath(s.p,m.x,m.y))return s}return null}
  visible(b){const x0=-this.tx/this.k,y0=-this.ty/this.k,x1=x0+this.w/this.k,y1=y0+this.h/this.k;return !(b[2]<x0||b[0]>x1||b[3]<y0||b[1]>y1)}
}
// colour ramps by lightness (Bertin: value for quantity)
function mix(a,b,t){const p=h=>h[0]==='#'?[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)):h.match(/[\d.]+/g).slice(0,3).map(Number);const A=p(a),B=p(b);return 'rgb('+A.map((v,i)=>Math.round(v+(B[i]-v)*t)).join(',')+')'}
function ramp(stops){return t=>{t=Math.max(0,Math.min(1,t));const n=stops.length-1,i=Math.min(n-1,Math.floor(t*n));return mix(stops[i],stops[i+1],t*n-i)}}
