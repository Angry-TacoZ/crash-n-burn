import * as T from "three";

// One bounded point cloud serves the field. Emission is driven by simulation
// time, so pausing freezes existing smoke and never creates extra particles.
export class TireSmoke extends T.Points {
  constructor() {
    const capacity = 1536,
      geometry = new T.BufferGeometry();
    const pos = new T.Float32BufferAttribute(new Float32Array(capacity * 3), 3);
    const data = new T.Float32BufferAttribute(
      new Float32Array(capacity * 3),
      3,
    );
    geometry.setAttribute("position", pos);
    geometry.setAttribute("puff", data);
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock: { value: 0 }, pixels: { value: 500 } },
      vertexShader: `attribute vec3 puff; uniform float clock,pixels; varying float age,seed,density;
      void main(){age=clock-puff.x;density=puff.y;seed=puff.z;
        vec3 p=position+vec3(sin(seed)*age*.45,age*(.48+density*.5),cos(seed)*age*.45);
        vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(pixels*(.72+max(age,0.)*1.65)/max(1.,-v.z),1.,220.);}`,
      fragmentShader: `varying float age,seed,density;
      void main(){if(age<0.||age>1.65||density<=0.)discard;
        vec2 p=gl_PointCoord*2.-1.;float r=length(p);
        float noise=.08*sin(p.x*7.+seed)*cos(p.y*7.-age*2.)+.05*sin(p.y*13.+seed);
        float a=(1.-smoothstep(.02,.98,r+noise))*(1.-age/1.65)*density*.32;
        gl_FragColor=vec4(.80,.81,.82,a);
        #include <colorspace_fragment>
      }`,
    });
    super(geometry, material);
    this.frustumCulled = false;
    this.cursor = 0;
    this.emitted = 0;
    this.lastTime = 0;
    this.nextEmission = new Float64Array(43 * 4);
  }
  update(race, models, height) {
    const now = race.time;
    this.material.uniforms.clock.value = now;
    this.material.uniforms.pixels.value = height;
    if (now === this.lastTime) return;
    this.lastTime = now;
    if (race.phase !== "green" && race.phase !== "yellow") return;
    const { position, puff } = this.geometry.attributes;
    let changed = false;
    for (const c of race.cars)
      for (let i = 0; i < 4; i++) {
        const skid = c.tires[i].skid,
          key = c.i * 4 + i;
        if (skid < 0.08 || now < this.nextEmission[key]) continue;
        const wheel = models[c.i].userData.wheels[i];
        const p = wheel.position.clone();
        p.y -= 0.25;
        p.applyMatrix4(models[c.i].matrix);
        const slot = this.cursor;
        position.setXYZ(slot, p.x, p.y, p.z);
        puff.setXYZ(slot, now, skid, (this.emitted++ * 2.39996) % 6.283);
        this.cursor = (slot + 1) % puff.count;
        this.nextEmission[key] = now + 0.015 + 0.085 * (1 - skid);
        changed = true;
      }
    if (changed) position.needsUpdate = puff.needsUpdate = true;
  }
  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
