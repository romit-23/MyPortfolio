#version 300 es
precision highp float;
uniform vec2 R;uniform float L,O,D,CY,T;const int K=3;uniform int PART;out vec4 o;
#define PI 3.14159265
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ext(float d,float z,float h,float r){vec2 w=vec2(d+r,abs(z)-h+r);return min(max(w.x,w.y),0.)+length(max(w,0.))-r;}
float tri(float x){return abs(fract(x)-.5)*4.-1.;}
float jag(float y){return .13*tri(y*.83+.25)+.06*tri(y*2.3+.61)+.022*tri(y*6.1+.2)-.055;}
float arch(vec2 p){return p.y>.1?length(p-vec2(0,.1))-.62:abs(p.x)-.62;}
float key(vec2 p){float c=length(p-vec2(0,.17))-.23;float w=.085+.11*clamp((.17-p.y)/.62,0.,1.);float b=max(abs(p.x)-w,max(p.y-.17,-.45-p.y));return min(c,b);}
float sep(){return O*O*1.9;}
vec3 ringp(vec3 p){float a=1.-L;a=a*a*(3.-2.*a);p.xz=rot(a*1.45)*p.xz;p.yz=rot(a*.35)*p.yz;return p;}
float map(vec3 p){
 if(K==0){float a=arch(p.xy);return max(ext(abs(a-.14)-.14,p.z,.24,.045),-.95-p.y);}
 if(K==1){p=ringp(p);return length(vec2(length(p.xy)-.95,p.z))-.155;}
 if(K==2){float d=9.;for(float s=-1.;s<2.;s+=2.){vec3 q=p;q.x-=s*sep();q.xz=rot(-s*min(sep(),1.)*.5)*q.xz;
   vec2 b=abs(q.xy)-.78;float f=length(max(b,0.))+min(max(b.x,b.y),0.)-.14;
   float cut=s*(jag(q.y)-q.x)*.72+.0055*smoothstep(-1.,.2,L*2.2-1.1+q.y);
   d=min(d,ext(max(f,cut),q.z,.1,.012));}return d;}
 if(K==3)return ext(abs(length(p.xy)-1.)-.1,p.z,.13,.05);
 return ext(max(length(p.xy)-1.,-key(p.xy)),p.z,.12,.035);
}
vec3 nor(vec3 p){vec2 e=vec2(.0012,0);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
float march(vec3 ro,vec3 rd,float far,out float near){float t=0.;near=9.;for(int i=0;i<110;i++){float d=map(ro+rd*t);near=min(near,d/max(t,.1));if(d<.0007)return t;t+=d*.9;if(t>far)break;}return -1.;}
float shade1(vec3 p,vec3 l){float t=.03,r=1.;for(int i=0;i<26;i++){float d=map(p+l*t);r=min(r,7.*d/t);t+=clamp(d,.02,.16);if(r<.005||t>3.)break;}return smoothstep(0.,1.,clamp(r,0.,1.));}
vec3 keyl(){float a=mix(2.35,.72,L);return normalize(vec3(-.62*sin(a),.78*sin(a),cos(a)));}
vec3 clay(vec3 p,vec3 n,vec3 v,float sh){
 vec3 l=keyl();float nl=dot(n,l);
 float ao=0.;for(float i=1.;i<5.;i++){float h=.06*i;ao+=(h-map(p+n*h))/i;}ao=clamp(1.-ao*2.1,0.,1.);
 float lit=pow(clamp((nl+.14)/1.14,0.,1.),1.2)*mix(.12,1.,sh);
 vec3 r=reflect(-v,n);float f=dot(r,l);vec3 u=normalize(cross(vec3(0,1,0),l)),w=cross(l,u);
 vec2 q=abs(vec2(dot(r,u),dot(r,w))/max(f,.05));float pane=f>0.?smoothstep(.42,.26,q.x)*smoothstep(.6,.42,q.y):0.;
 float fr=.05+.95*pow(1.-max(dot(n,v),0.),5.);
 float fall=mix(1.08,.42,smoothstep(-1.1,1.5,dot(p.xy,normalize(vec2(.62,-.78)))));vec3 c=vec3(.94,.915,.875)*(lit*.8*fall+.02*ao*L);
 c+=vec3(.9,.42,.2)*exp(-pow((nl+.02)/.16,2.))*.010*ao;
 c+=pane*(.34+fr)*.75*mix(.2,1.,sh);
 c+=pow(max(f,0.),12.)*.08;
 c+=vec3(.72,.82,1.)*pow(max(dot(n,normalize(vec3(.75,-.1,-.6)))+.12,0.),1.5)*.22*ao;
 return c*smoothstep(0.,.14,L)*mix(.65,1.,ao);
}
//BLADES
void main(){
 vec2 uv=(gl_FragCoord.xy*2.-R)/min(R.y,R.x)*T;vec3 ro=vec3(0,CY,D),rd=normalize(vec3(uv,-1.));float yw=1.-L;yw=yw*yw*(3.-2.*yw)*(K==1?0.:.72);ro.xz=rot(-yw)*ro.xz;rd.xz=rot(-yw)*rd.xz;
 float near,t=march(ro,rd,9.,near);vec3 c=vec3(.0006);float al=1.;
 float show=smoothstep(.55,.95,L);
 float tp=-ro.z/rd.z;vec3 pp=ro+rd*tp;float px=1.5*tp*2.*T/min(R.x,R.y),port=0.;
 if(K==0)port=pp.y>-.95?smoothstep(px,-px,arch(pp.xy)):0.;
 if(K==1){vec3 a=ringp(ro),b=ringp(ro+rd)-a;vec3 q=a-b*a.z/b.z;port=smoothstep(px,-px,length(q.xy)-.95);show=smoothstep(.72,1.,L);}
 if(K==2){port=smoothstep(px,-px,abs(pp.x-jag(pp.y))-sep())*(sep()>.01?1.:0.)*mix(smoothstep(.95,.9,abs(pp.y)),1.,smoothstep(.3,.6,O));}
 if(K==4)port=smoothstep(px,-px,key(pp.xy));
 float tf=(-.95-ro.y)/rd.y;
 float cov0=0.;
 if(t<0.&&length(pp.xy)<1.05){float seam;vec2 dir;float h=blades(pp.xy,O,seam,dir);c=bladeColour(pp.xy,rd,keyl(),L,h,seam,dir);cov0=PART==0?1.:0.;}
 if(t>0.){vec3 p=ro+rd*t,n=nor(p),l=keyl(),v=-rd;float r=length(p.xy),sh=shade1(p+n*.01,l);
  // Brushed steel, turned on a lathe: the light spreads in rays across the fine circles.
  float g=grain(r*150.)*.5+grain(r*390.+3.)*.5;vec3 tg=normalize(vec3(-p.y,p.x,0.));vec3 l2=normalize(vec3(.75,-.35,.7));
  float a1=dot(tg,normalize(l+v)),a2=dot(tg,normalize(l2+v)),nl=clamp((dot(n,l)+.14)/1.14,0.,1.);
  c=vec3(.34,.35,.375)*(nl*mix(.15,1.,sh)*.62+.02*L)*(.72+.56*g);
  c+=vec3(.95,.97,1.)*pow(max(1.-a1*a1,0.),34.)*nl*mix(.2,1.,sh)*.62*(.55+.9*g);
  c+=vec3(.80,.88,1.)*pow(max(1.-a2*a2,0.),60.)*max(dot(n,l2),0.)*.20*(.5+g)*L;
  c+=vec3(.72,.82,1.)*pow(max(dot(n,normalize(vec3(.75,-.1,-.6)))+.12,0.),1.5)*.20;
  c+=pow(max(dot(reflect(rd,n),l),0.),10.)*.30*sh;
  c*=smoothstep(0.,.14,L);c=mix(c*vec3(.10),c,smoothstep(.925,.945,r));cov0=1.;}
 c=encode(c);
 c+=(hash(dot(gl_FragCoord.xy,vec2(.1298,.782)))-.5)/255.;o=vec4(c*cov0,cov0);
}