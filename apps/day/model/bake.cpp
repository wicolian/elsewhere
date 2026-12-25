// Orthographic studio renderer. A stratified dome of depth maps supplies diffuse
// occlusion and a large key. Export registered pigments with shared coverage.
#include <cmath>
#include <algorithm>
#include <cstdio>
#include <vector>
#include <string>
#include <webp/encode.h>
using namespace std;
struct V {
  float x=0,y=0,z=0;
  V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
  V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
  V operator*(float k)const{return {x*k,y*k,z*k};}
  float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
  V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
  V unit()const{return (*this)*(1.f/sqrtf(max(dot(*this),1.e-12f)));}
};
struct Vertex {V p,n;};
struct Triangle {Vertex a,b,c;V color;float emit;};
vector<Triangle> obj;
struct View {
  V dir,right,down; float ox,oy,zoom;
  View(V d,float x,float y,float s):dir(d.unit()),ox(x),oy(y),zoom(s) {
    right=V{0,1,0}.cross(dir).unit(); down=right.cross(dir);
  }
  V q(V p)const{return {ox+p.dot(right)*zoom,oy+p.dot(down)*zoom,p.dot(dir)};}
};
struct Sample { V p,n,albedo; float sun=0,ao=0; bool hit=false; float emit=0; };
template<bool mainPass> void raster(View v,int size,vector<float>& depth,vector<Sample>& image) {
  fill(depth.begin(),depth.end(),-50.f);
  for(auto& t:obj) {
    V a=v.q(t.a.p), b=v.q(t.b.p), c=v.q(t.c.p);
    V u=b-a,w=c-a;
    float det=u.x*w.y-w.x*u.y;
    if(abs(det)<.0001f)continue;
    int l=max(0,(int)ceilf(min({a.x,b.x,c.x}))), r=min(size-1,(int)floorf(max({a.x,b.x,c.x})));
    int top=max(0,(int)ceilf(min({a.y,b.y,c.y}))), bot=min(size-1,(int)floorf(max({a.y,b.y,c.y})));
    for(int y=top;y<=bot;y++)for(int x=l;x<=r;x++){
      float f=((x-a.x)*w.y-(y-a.y)*w.x)/det;
      float g=(u.x*(y-a.y)-u.y*(x-a.x))/det;
      if(f<-.00001f||g<-.00001f||f+g>1.00001f)continue;
      float z=a.z+u.z*f+w.z*g;
      int i=y*size+x;
      if(z<=depth[i])continue;
      depth[i]=z;
      if(mainPass){
        auto& s=image[i]; s.hit=true;
        s.p=t.a.p*(1-f-g)+t.b.p*f+t.c.p*g;
        s.n=(t.a.n*(1-f-g)+t.b.n*f+t.c.n*g).unit();
        if(s.n.dot(v.dir)<0)s.n=s.n*(-1);
        s.albedo=t.color;s.emit=t.emit;
      }
    }
  }
}
int main(int argc,char** argv){
  Triangle tri;
  while(fread(&tri,sizeof tri,1,stdin))obj.push_back(tri);
  int unit=atoi(argv[2]), size=unit*3, ss=2, n=size*ss;
  float scale=unit*ss;
  View cam({0,.55,1},n*.5f-.5f,scale*2-.5f,scale);
  vector<Sample> image(n*n);
  vector<float> depth(n*n);
  raster<true>(cam,n,depth,image);
  for(int y=0;y<n;y++)for(int x=0;x<n;x++){
    auto& s=image[y*n+x]; if(s.hit)continue;
    s.p={(x-cam.ox)/scale,0,(y-cam.oy)/(cam.down.z*scale)};
    s.n={0,1,0};
  }
  const int tex=400, sky=52, rays=36;
  depth.resize(tex*tex);
  V key=V{-.72,1.3,.45}.unit();
  for(int k=0;k<sky+rays;k++){
    bool direct=k>=sky;
    float a=k*2.399963f,h=direct?sqrtf((k-sky+.5f)/rays)*.38f:(k+.5f)/sky;
    float rad=direct?h:sqrtf(1-h*h);
    V light=direct?(key+V{cosf(a)*rad,0,sinf(a)*rad}).unit():V{cosf(a)*rad,h,sinf(a)*rad};
    View v(light,tex*.5f,tex*.59f,tex/3.35f);
    raster<false>(v,tex,depth,image);
    for(auto& s:image){
      float cosine=s.n.dot(light);
      if(cosine<=0) continue;
      V q=v.q(s.p+s.n*.008f);
      int x=int(q.x+.5f),y=int(q.y+.5f);
      float delta=(x<0||y<0||x>=tex||y>=tex)?-1:depth[y*tex+x]-q.z;
      if(direct){
        if(delta<.002f)s.sun+=cosine/rays;
      }else if(delta>.002f) s.ao+=2*cosine/sky*min(1.f,.3f/delta);
    }
  }
  vector<unsigned char> rgba(size*size*4*4);
  auto byte=[](float c){return (unsigned char)roundf(clamp(c,0.f,1.f)*255);};
  for(int y=0;y<size;y++)for(int x=0;x<size;x++){
    V rgb[3]; float alpha=0,em=0;
    for(int j=0;j<ss;j++)for(int i=0;i<ss;i++){
      auto& s=image[(y*ss+j)*n+x*ss+i];
      if(!s.hit){
        float edge=clamp((1.48f-fabs(s.p.x))*4,0.f,1.f)*clamp((1.96f-abs(s.p.z))*3,0.f,1.f);
        float a=min(.72f,.65f*s.ao+.225f*(key.y-s.sun))*edge;
        for(auto& col:rgb)col=col+V{.11,.09,.08}*a;
        alpha+=a;continue;
      }
      alpha+=1;em+=s.emit;
      float bounce=clamp(1.f-1.08f*s.ao,.29f,1.f);
      float base=(.505f+.085f*s.n.y+.048f*s.n.x)*bounce;
      float rim=powf(1.f-max(0.f,s.n.dot(cam.dir)),3)*.105f;
      float fill=clamp(base+.53f*s.sun+rim,.08f,1.08f);
      float sheen=.115f*powf(max(0.f,s.n.dot((cam.dir+key).unit())),13)*s.sun;
      V pigment=s.albedo;
      float value=pigment.dot({.25f,.57f,.18f});
      V colors[]={pigment, V{.968,.968,.961}*(.9f+.12f*value),V{1,.295,.122}*(.5f+.65f*value)};
      for(int l=0;l<3;l++){
        auto p=colors[l];
        float light=sqrtf(fill);
        rgb[l]=rgb[l]+V{p.x*(light+.038f*s.sun)+sheen,p.y*light+sheen,p.z*(light+.037f*base-.046f*s.sun)+sheen};
      }
    }
    if(alpha<=.001f)continue;
    if(em>0){
      auto e=&rgba[((size*3+y)*size+x)*4];
      e[0]=255;e[1]=222;e[2]=130;e[3]=byte(em/(ss*ss));
    }
    for(int k=0;k<3;k++){
      auto o=&rgba[((size*k+y)*size+x)*4];
      V col=rgb[k]*(1.f/alpha);
      o[0]=byte(col.x); o[1]=byte(col.y);o[2]=byte(col.z);o[3]=byte(alpha/(ss*ss));
    }
  }
  unsigned char* bytes;
  auto count=WebPEncodeRGBA(rgba.data(),size,size*4,size*4,94,&bytes);
  auto file=fopen(argv[1],"wb");fwrite(bytes,1,count,file);fclose(file); WebPFree(bytes);
}
