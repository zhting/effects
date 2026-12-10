export const glowLimit = 6
export const paintLimit = 22

export const surfaceVertex = /* glsl */`
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    vUv=uv;
    vNormal=normal;
    vWorld=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`

export const surfaceFragment = /* glsl */`
  uniform sampler2D photo, geometryMap, segmentation;
  uniform mat4 sourceView, sourceProjection;
  uniform vec3 keyDirection, torchOrigin, torchDirection;
  uniform float brightness, torch, farDepth, elapsed;
  uniform int mode, glowCount, paintCount;
  uniform vec4 glowPosition[${glowLimit}], paintPosition[${paintLimit}];
  uniform vec3 glowColor[${glowLimit}], paintNormal[${paintLimit}];
  uniform vec4 paintColor[${paintLimit}];
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorld;

  float readDepth(vec4 sampleValue) { return dot(sampleValue.rg,vec2(65280.,255.))*farDepth/65535.; }
  vec3 readNormal(vec2 oct) {
    vec2 f=oct*2.-1.;
    vec3 n=vec3(f,1.-abs(f.x)-abs(f.y));
    n.xy-=sign(n.xy)*clamp(-n.z,0.,1.);
    return normalize(n);
  }

  float visibility(vec3 p, vec3 n, vec3 dir) {
    float shadow=1.;
    for(int i=0;i<10;i++){
      float t=float(i)+1.;
      vec4 view=sourceView*vec4(p+n*.065+dir*(.075*t+.024*t*t),1.);
      vec4 projected=sourceProjection*view;
      vec2 uv=projected.xy/projected.w*.5+.5;
      if(projected.w<=0.||any(lessThan(uv,vec2(.003)))||any(greaterThan(uv,vec2(.997)))) continue;
      float dist=readDepth(texture2D(geometryMap,uv));
      float gap=-view.z-dist;
      shadow=min(shadow,1.-smoothstep(.08,.26,gap)*(1.-smoothstep(.64,1.5,gap))*step(.001,dist)*.66);
    }
    return shadow;
  }

  vec3 painted(vec3 base, vec3 n) {
    for(int i=0;i<${paintLimit};i++) {
      if(i>=paintCount) break;
      vec3 diff=vWorld-paintPosition[i].xyz;
      float size=paintPosition[i].w;
      vec3 normal=paintNormal[i];
      if(abs(dot(diff,normal))>.095 || dot(n,normal)<.43 || length(diff)>size*2.4) continue;
      vec3 side=normalize(cross(abs(normal.y)>.93?vec3(0.,0.,1.):vec3(0.,1.,0.),normal));
      vec2 p=vec2(dot(diff,side),dot(diff,cross(normal,side)))/size;
      float ang=atan(p.y,p.x);
      float timeSince=elapsed-paintColor[i].w;
      float phase=paintColor[i].w*5.47;
      float radius=.59+.11*sin(ang*9.+phase)+.13*cos(ang*5.+phase*2.)+.11*pow(abs(sin(ang*13.-phase)),7.);
      float dist=length(p);
      float specks=smoothstep(.86,.93,sin(ang*23.+phase)*sin(dist*34.+phase))*smoothstep(.72,1.2,dist)*(1.-smoothstep(1.32,1.7,dist));
      float run=(1.-smoothstep(.02,.075,abs(p.x+.19+.027*sin(11.*p.y))))*step(p.y,-.27);
      float tip=-.35-min(timeSince,1.3)*1.06;
      run*=step(abs(normal.y),.42)*smoothstep(tip-.1,tip+.15,p.y);
      float mask=max(1.-smoothstep(radius-.025,radius+.027,dist),max(run,specks));
      base=mix(base,paintColor[i].rgb*(.55+.27*max(n.y,.0)),mask*.86);
    }
    return base;
  }

  void main() {
    vec4 data=texture2D(geometryMap,vUv);
    if(mode==1){
      float f=1./(1.+pow(readDepth(data)/4.5,1.65));
      gl_FragColor=vec4(vec3(f),1.);
    } else if(mode==2) {
      gl_FragColor=vec4(readNormal(data.ba)*.5+.5,1.);
    } else if(mode==3) {
      gl_FragColor=vec4(texture2D(segmentation,vUv).rgb,1.);
    } else {
      vec3 n=normalize(vNormal);
      vec3 base=painted(texture2D(photo,vUv).rgb,n);
      // At the default controls, keep the photographed exposure and baked lighting.
      vec3 homeLight=normalize(vec3(-.587785,.54,.809017));
      float change=smoothstep(.001,.55,length(keyDirection-homeLight));
      float face=max(0.,dot(n,keyDirection));
      float lit=face>.01 && change>.001?face*visibility(vWorld,n,keyDirection):face;
      float exposure=exp2((brightness-.55)*3.4);
      float shading=1.+(lit-max(0.,dot(n,homeLight)))*change*brightness*1.12;
      vec3 segment=texture2D(segmentation,vUv).rgb;
      float glazing=1.-step(.014,distance(segment,vec3(.06125,.27468,.521)));
      vec3 col=base*mix(exposure*shading,mix(1.,exposure,.15),glazing*.8);
      for(int i=0;i<${glowLimit};i++){
        if(i>=glowCount) break;
        vec3 delta=glowPosition[i].xyz-vWorld;
        float ds=dot(delta,delta);
        float lambert=.13+max(0.,dot(n,normalize(delta)));
        float power=glowPosition[i].w/(1.+ds*1.65)*exp(-ds*.055);
        col+=glowColor[i]*power*lambert*(.12+base*.7);
      }
      if(torch>.01){
        vec3 toSurface=vWorld-torchOrigin;
        float ds=dot(toSurface,toSurface);
        vec3 dir=normalize(toSurface);
        float beam=smoothstep(.927,.992,dot(dir,torchDirection));
        col+=vec3(.83,.92,1.)*(.10+base)*beam*max(.18,dot(n,-dir))*torch*3./(1.+ds*.065);
      }
      gl_FragColor=vec4(col,1.);
    }
    #include <colorspace_fragment>
  }
`
