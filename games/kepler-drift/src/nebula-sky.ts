/** Directional, blended planar projections have no latitude poles or UV seam. */
export const NebulaSkyShader = {
  vertexShader: `varying vec3 vDirection;
    void main(){
      vDirection=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `uniform sampler2D panorama;
    uniform vec3 tint;
    varying vec3 vDirection;
    vec3 projectedClouds(vec2 direction){
      // Stay within the illustrated cloud band; the image's flattened polar
      // rows are not suitable for a planar sky projection.
      // The source is 2:1: halve horizontal UV density to keep stars round.
      vec2 uv=vec2(.5,.575)+direction*vec2(.19,.38);
      return texture2D(panorama,uv).rgb;
    }
    void main(){
      vec3 d=normalize(vDirection);
      vec3 weight=pow(abs(d),vec3(8.));
      weight/=weight.x+weight.y+weight.z;
      vec3 clouds=projectedClouds(d.zy)*weight.x
        +projectedClouds(d.xz)*weight.y
        +projectedClouds(d.xy)*weight.z;
      gl_FragColor=vec4(clouds*tint,1.);
      #include <colorspace_fragment>
    }`,
};
