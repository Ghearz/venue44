/**
 * A draped cloth of navy sequins with champagne glints, lit by one warm lamp that drifts slowly.
 * The web draws this live. Phones use frames rendered from the same code (scripts/shimmer.mjs).
 */
export const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
export const FRAG = `precision highp float;
uniform vec2 size;uniform float t;uniform vec2 lamp;uniform float dpr;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
// How far the cloth stands out from the wall: hanging folds that lean, split and close up.
float cloth(vec2 p){
  float w=p.x*7.6+p.y*1.5+2.3*ns(vec2(p.x*1.5,p.y*.8+t*.01))+.8*ns(p*vec2(2.6,1.5)+4.);
  float a=.5+.5*sin(w*1.55),b=.5+.5*sin(w*3.3+2.*ns(p*vec2(1.2,.8)+7.));
  return pow(a,1.5)*.125+b*.03*(1.-a*.6);
}
void main(){
  vec2 px=gl_FragCoord.xy/dpr;
  // Round sequins sewn in rows, each one lapping the row below it.
  vec2 s=vec2(4.8,3.3);vec2 id=vec2(0.),d=vec2(0.);float hit=0.,row=floor(px.y/s.y);
  for(int k=-1;k<=1;k++){if(hit>.5)continue;float r=row+float(k),off=mod(r,2.)*.5;float c=floor(px.x/s.x-off);vec2 o=px-vec2((c+off+.5)*s.x,(r+.5)*s.y);if(length(o)<2.95){id=vec2(c,r);d=o/2.95;hit=1.;}}
  vec2 uv=mix(px,(id+.5)*s,hit)/900.;
  float e=.003,c0=cloth(uv);vec2 gr=vec2(c0-cloth(uv+vec2(e,0)),c0-cloth(uv+vec2(0,e)))/e;
  vec2 j=vec2(h1(id+.7),h1(id+19.3))-.5;float pick=h1(id+5.1);
  vec3 n=normalize(vec3(gr*1.1,1.)),m=normalize(vec3(gr*1.1+j*.95+d*.10,1.));
  vec2 P=px/size;float asp=min(size.x/size.y,2.2);
  vec3 L=normalize(vec3((lamp-P)*vec2(asp,1.),.62)),H=normalize(L+vec3(0,0,1)),F=normalize(vec3(-.75,.25,.6)),G=normalize(F+vec3(0,0,1));
  float fall=1./(1.+2.2*dot(P-lamp,P-lamp)*asp);
  float body=pow(max(dot(n,H),0.),9.),face=pow(max(dot(m,H),0.),30.),flash=pow(max(dot(m,H),0.),900.),cool=pow(max(dot(m,G),0.),40.);
  float deep=smoothstep(.0,.12,c0),rim=1.-.45*smoothstep(.55,1.,length(d));
  vec3 navy=vec3(.0100,.0168,.0420),blue=vec3(.050,.083,.175),gold=vec3(.92,.62,.30),pale=vec3(1.,.93,.80);
  vec3 col=navy*(.35+.85*deep)+blue*(.16+.55*body*fall)*deep+blue*face*.75*fall+blue*cool*.55*deep;
  col+=gold*face*face*.30*fall*step(.5,pick);
  col+=mix(gold,pale,step(.86,pick))*flash*(.7+2.6*step(.9,pick))*fall;
  col*=mix(.42,rim,hit);
  col=col/(1.+col*.3);
  gl_FragColor=vec4(pow(col,vec3(.4545)),1.);
}`;
/** Where the lamp hangs at a given second. */
export const lampAt = (s: number): [number, number] => [0.62 + 0.3 * Math.sin(s * 0.19), 0.72 + 0.16 * Math.cos(s * 0.143)];
