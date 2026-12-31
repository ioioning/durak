(() => {
  const container = document.getElementById('whiskey-mount');
  if (!container || !window.THREE) return;
  const THREE = window.THREE;
  const w = container.clientWidth || 180;
  const h = container.clientHeight || 220;
  const scene = new THREE.Scene();
  scene.background = null;
  const camera = new THREE.PerspectiveCamera(30, w / h, 0.1, 100);
  camera.position.set(-6, 9.5, 12);
  camera.lookAt(0, 1.3, 0);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h);
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 0.8);
  sun.position.set(-4, 7, 3);
  scene.add(sun);

  function add(geo, params, order, y = 0) {
    const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial(
      Object.assign({ transparent: true, depthWrite: false }, params)));
    m.renderOrder = order;
    m.position.y = y;
    scene.add(m);
    return m;
  }
  const cyl = (top, bottom, hh, open) => new THREE.CylinderGeometry(top, bottom, hh, 64, 1, open);
  const glass = { color: 0xffffff, specular: 0xffffff, shininess: 160, opacity: 0.2, side: THREE.DoubleSide };

  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 20, 64, 64, 64);
  grad.addColorStop(0, 'rgba(90,55,20,.35)');
  grad.addColorStop(1, 'rgba(90,55,20,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.4, -0.01, -0.2);
  scene.add(shadow);

  add(cyl(1.26, 1.2, 0.4), { ...glass, opacity: 0.45 }, 1, 0.2);
  add(cyl(1.24, 1.21, 0.95), { color: 0xc46a0c, emissive: 0x4a2000, shininess: 90, opacity: 0.82 }, 2, 0.89);

  [[-0.45, 1.3, 0.2, 0.4], [0.45, 1.42, -0.3, 1.1]].forEach(([x, y, z, r]) => {
    const geo = new THREE.BoxGeometry(0.72, 0.72, 0.72);
    const ice = add(geo, { color: 0xeaf6ff, specular: 0xffffff, shininess: 120, opacity: 0.4 }, 3, y);
    ice.position.set(x, y, z);
    ice.rotation.set(r * 0.4, r, 0.2);
    ice.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })));
  });

  add(cyl(1.38, 1.26, 2.8, true), glass, 4, 1.4);
  const rim = add(new THREE.TorusGeometry(1.38, 0.03, 12, 80), { color: 0xffffff, shininess: 200, opacity: 0.85 }, 5, 2.8);
  rim.rotation.x = Math.PI / 2;

  [[-0.75, 0.12], [0.95, 0.05]].forEach(([angle, width]) => {
    add(new THREE.CylinderGeometry(1.39, 1.275, 2.5, 8, 1, true, angle, width),
      { color: 0xffffff, emissive: 0xffffff, opacity: 0.35 }, 6, 1.4);
  });

  function resize() {
    const ww = container.clientWidth || 180;
    const hh = container.clientHeight || 220;
    renderer.setSize(ww, hh);
    camera.aspect = ww / hh;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  renderer.render(scene, camera);
})();
