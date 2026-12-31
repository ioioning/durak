(() => {
  const container = document.getElementById('cigar-mount');
  if (!container || !window.THREE) return;
  const THREE = window.THREE;
  const w = container.clientWidth || 180;
  const h = container.clientHeight || 260;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, w / h, 0.1, 100);
  camera.position.set(0, 16.33, 11.75);
  camera.lookAt(0, 1.47, -1.63);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h);
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a6a58, 0.8));
  const sun = new THREE.DirectionalLight(0xffffff, 0.7);
  sun.position.set(-4, 7, 3);
  scene.add(sun);

  function texture(base, dots, count, lines) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < count; i++) {
      g.fillStyle = dots[i % dots.length];
      g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 5);
    }
    if (lines) {
      g.strokeStyle = 'rgba(40,18,6,.45)';
      g.lineWidth = 3;
      for (let y = -512; y < 512; y += 120) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(512, y + 330); g.stroke();
      }
      g.lineWidth = 1;
      for (let i = 0; i < 260; i++) {
        let x = Math.random() * 512, y = Math.random() * 512;
        g.strokeStyle = i % 3 ? 'rgba(35,15,5,.35)' : 'rgba(190,130,80,.3)';
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 4; k++) g.lineTo(x += Math.random() * 18 - 4, y += Math.random() * 22);
        g.stroke();
      }
    }
    return new THREE.CanvasTexture(c);
  }

  const cigar = new THREE.Group();
  cigar.rotation.y = 0.42;
  cigar.position.y = 0.55;
  scene.add(cigar);

  function part(profile, params, rough = 0) {
    const geo = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), 96, Math.PI);
    const v = geo.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i), y = v.getY(i), z = v.getZ(i), a = Math.atan2(x, z);
      const k = 1 + rough * (Math.sin(a * 7 + y * 9) + Math.sin(a * 3 - y * 17)) / 2;
      v.setXYZ(i, x * k, y, z * k);
    }
    geo.computeVertexNormals();
    geo.rotateX(-Math.PI / 2);
    cigar.add(new THREE.Mesh(geo, new THREE.MeshPhongMaterial(params)));
  }
  const leaf = texture('#633518', ['#8a5128', '#43200e', '#754322'], 14000, true);
  const ash = texture('#aaa6a0', ['#4f4b47', '#e2dfd9', '#88847f'], 16000);
  const body = [[0, -3.1], [0.25, -3.07], [0.43, -2.95], [0.52, -2.7]];
  for (let y = -2.4; y <= 2.61; y += 0.1) body.push([0.55, y]);
  part(body, { map: leaf, bumpMap: leaf, bumpScale: 0.025, shininess: 14, specular: 0x332218 }, 0.008);
  part([[0.55, 2.6], [0.53, 2.7], [0.55, 2.8], [0.525, 2.9], [0.535, 3], [0.47, 3.12], [0.25, 3.15], [0, 3.19]],
    { map: ash, bumpMap: ash, bumpScale: 0.06, shininess: 2 }, 0.03);
  part([[0.556, 2.55], [0.56, 2.64]], { color: 0x3a1004, emissive: 0xd2480c }, 0.015);

  const label = document.createElement('canvas');
  label.width = 1024; label.height = 320;
  const l = label.getContext('2d');
  l.fillStyle = '#8c1c1c';
  l.fillRect(0, 0, 1024, 320);
  l.fillStyle = l.strokeStyle = '#e4c46c';
  l.fillRect(0, 0, 1024, 22); l.fillRect(0, 298, 1024, 22);
  l.lineWidth = 4;
  l.strokeRect(-5, 36, 1034, 248);
  l.textAlign = 'center';
  l.textBaseline = 'middle';
  l.font = 'bold 66px Georgia, serif';
  l.fillText('CARD', 512, 122);
  l.font = 'bold 54px Georgia, serif';
  l.fillText('EDITION', 512, 204);
  const labelMap = new THREE.CanvasTexture(label);
  labelMap.anisotropy = 8;
  part([[0.568, -1.9], [0.568, -0.8]], { map: labelMap, shininess: 40, specular: 0x554422 });

  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,.4)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 7.6),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.2, -0.54, 0);
  cigar.add(shadow);

  const tip = new THREE.Vector3(0, 0.45, -2.9);
  cigar.updateMatrixWorld();
  cigar.localToWorld(tip);
  const smokeGeo = new THREE.PlaneGeometry(4, 4.7);
  smokeGeo.translate(0, 1.95, 0);

  camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const bases = [[0, -3.15], [-0.3, -3.05], [0.3, -2.98], [0, -2.9], [-0.33, -2.78], [0.33, -2.7], [0, -2.63]]
    .map(([x, z]) => {
      const d = cigar.localToWorld(new THREE.Vector3(x, 0.45, z)).sub(tip);
      return new THREE.Vector2(d.dot(right), d.dot(up));
    });
  const smoke = new THREE.Mesh(smokeGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    uniforms: { time: { value: 0 }, bases: { value: bases } },
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      uniform vec2 bases[7];
      varying vec2 p;
      float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 q) {
        vec2 i = floor(q), f = fract(q);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 q) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(q); q *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        float h = clamp(p.y / 4.3, 0.0, 1.0);
        float density = 0.0;
        for (int i = 0; i < 7; i++) {
          float k = float(i);
          float y = p.y - bases[i].y;
          float t = clamp(y / 4.3, 0.0, 1.0);
          float sway = (fbm(vec2(y * 0.9 - time * 0.55, k * 7.3 + time * 0.08)) - 0.47) * 2.8 * t
                     + sin(y * (2.2 + k * 0.23) - time * (1.3 + k * 0.08) + k * 2.1) * (0.05 + 0.25 * t);
          float width = 0.075 + 0.3 * t * t;
          float d = (p.x - bases[i].x * (1.0 - 0.6 * t) - sway) / width;
          density += exp(-d * d) * 0.27 * smoothstep(-0.08, 0.12, y);
        }
        vec2 warp = vec2(fbm(p * 1.6 - vec2(0, time * 0.5)), fbm(p * 1.6 + vec2(5, -time * 0.6)));
        density *= 0.3 + 1.4 * fbm(p * 2.4 + warp * 2.0 - vec2(0, time * 0.9));
        float fade = pow(max(1.0 - h, 0.0), 1.1)
                   * smoothstep(2.0, 1.4, abs(p.x));
        gl_FragColor = vec4(vec3(0.43, 0.43, 0.45), clamp(density * fade, 0.0, 0.75));
      }`
  }));
  smoke.position.copy(tip);
  smoke.quaternion.copy(camera.quaternion);
  scene.add(smoke);

  function resize() {
    const ww = container.clientWidth || 180;
    const hh = container.clientHeight || 260;
    renderer.setSize(ww, hh);
    camera.aspect = ww / hh;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  renderer.setAnimationLoop(ms => {
    smoke.material.uniforms.time.value = ms / 1000;
    renderer.render(scene, camera);
  });
})();
