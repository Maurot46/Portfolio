/* ==========================================================================
   Mauro Tedesco — Portfolio scripts
   ========================================================================== */

(function () {
  "use strict";

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  /* ---------------------------------------------------------------------
     1. Starfield (2D canvas, twinkling + subtle parallax drift)
     --------------------------------------------------------------------- */
  function initStarfield() {
    const canvas = document.getElementById("starfield");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let stars = [];
    let w, h, dpr;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
    }

    function buildStars() {
      const count = Math.min(420, Math.floor((w * h) / 2600));
      stars = [];
      for (let i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: Math.random() * 1.3 + 0.2,
          base: Math.random() * 0.5 + 0.3,
          tw: Math.random() * 0.02 + 0.004,
          phase: Math.random() * Math.PI * 2,
          hue: Math.random() > 0.85 ? 265 : 0 // occasional violet star
        });
      }
    }

    let t = 0;
    function draw() {
      ctx.clearRect(0, 0, w, h);
      t += 1;
      for (const s of stars) {
        const alpha = s.base + Math.sin(t * s.tw + s.phase) * 0.35;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        if (s.hue) {
          ctx.fillStyle = `rgba(179,136,255,${Math.max(0, alpha)})`;
        } else {
          ctx.fillStyle = `rgba(255,255,255,${Math.max(0, alpha)})`;
        }
        ctx.fill();
      }
      requestAnimationFrame(draw);
    }

    resize();
    window.addEventListener("resize", resize);
    if (prefersReducedMotion) {
      // draw one static frame
      for (const s of stars) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fill();
      }
    } else {
      draw();
    }
  }

  /* ---------------------------------------------------------------------
     2. 3D rotating planet (Three.js) with graceful fallback
     --------------------------------------------------------------------- */
  function initPlanet() {
    const canvas = document.getElementById("planet-canvas");
    if (!canvas) return;

    if (typeof THREE === "undefined") {
      cssPlanetFallback(canvas);
      return;
    }

    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 6);

    // Planet group so we can tilt it
    const planetGroup = new THREE.Group();
    planetGroup.rotation.z = 0.35; // axial tilt
    scene.add(planetGroup);

    const geometry = new THREE.SphereGeometry(1.9, 64, 64);
    const loader = new THREE.TextureLoader();

    const material = new THREE.MeshStandardMaterial({
      color: 0x8899aa,
      roughness: 0.9,
      metalness: 0.05
    });

    loader.load(
      "assets/img/pexels-alesia-kozik-7911712.jpg",
      function (tex) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        material.map = tex;
        material.color.set(0xffffff);
        material.needsUpdate = true;
      }
    );

    const planet = new THREE.Mesh(geometry, material);
    planetGroup.add(planet);

    // Atmospheric glow (back-side shell)
    const glowGeo = new THREE.SphereGeometry(2.05, 64, 64);
    const glowMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(0x8a3ffc) } },
      vertexShader:
        "varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);}",
      fragmentShader:
        "varying vec3 vN; uniform vec3 c; void main(){ float i = pow(0.72 - dot(vN, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(c, 1.0) * i; }"
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    planetGroup.add(glow);

    // Ring (Saturn-like nod to the original)
    const ringGeo = new THREE.RingGeometry(2.4, 3.4, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xb388ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2.1;
    planetGroup.add(ring);

    // Lights
    scene.add(new THREE.AmbientLight(0x404060, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(5, 2, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8a3ffc, 1.4);
    rim.position.set(-5, -1, -3);
    scene.add(rim);

    // Layout: keep the planet on the right on wide screens,
    // lower/centered on small screens.
    function layout() {
      const wide = window.innerWidth >= 992;
      planetGroup.position.x = wide ? 2.3 : 0;
      planetGroup.position.y = wide ? -0.2 : -2.6;
      const scale = wide ? 1 : 0.72;
      planetGroup.scale.setScalar(scale);
    }

    function resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      layout();
    }

    // Gentle pointer parallax
    let targetX = 0, targetY = 0, curX = 0, curY = 0;
    window.addEventListener("pointermove", function (e) {
      targetX = (e.clientX / window.innerWidth - 0.5) * 0.3;
      targetY = (e.clientY / window.innerHeight - 0.5) * 0.3;
    });

    resize();
    window.addEventListener("resize", resize);

    const speed = prefersReducedMotion ? 0 : 0.0016;
    function animate() {
      planet.rotation.y += speed + 0.0004;
      ring.rotation.z += speed * 0.5;
      curX += (targetX - curX) * 0.05;
      curY += (targetY - curY) * 0.05;
      planetGroup.rotation.x = 0.05 + curY;
      planetGroup.rotation.y = curX;
      renderer.render(scene, camera);
      requestAnimationFrame(animate);
    }
    animate();
  }

  // Pure-CSS fallback planet if WebGL / Three.js is unavailable
  function cssPlanetFallback(canvas) {
    const div = document.createElement("div");
    div.className = "planet-fallback";
    div.style.cssText =
      "position:absolute;border-radius:50%;width:min(46vmin,460px);height:min(46vmin,460px);" +
      "right:6%;top:50%;transform:translateY(-50%);" +
      "background:url('assets/img/pexels-alesia-kozik-7911712.jpg') center/cover;" +
      "box-shadow:inset -40px -20px 90px rgba(0,0,0,0.85),0 0 70px rgba(138,63,252,0.5);" +
      "animation:spinPlanet 40s linear infinite;z-index:0;";
    const style = document.createElement("style");
    style.textContent =
      "@keyframes spinPlanet{to{background-position:-1200px 0}}" +
      "@media(max-width:991px){.planet-fallback{right:50%!important;transform:translate(50%,60%)!important;opacity:.5}}";
    document.head.appendChild(style);
    canvas.parentElement.appendChild(div);
    canvas.style.display = "none";
  }

  /* ---------------------------------------------------------------------
     3. Scroll reveal (IntersectionObserver)
     --------------------------------------------------------------------- */
  function initReveal() {
    const sections = document.querySelectorAll(".scroll-section");
    if (!("IntersectionObserver" in window)) {
      sections.forEach((s) => s.classList.add("appear"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("appear");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    sections.forEach((s) => io.observe(s));
  }

  /* ---------------------------------------------------------------------
     4. Scroll progress bar + navbar state + active link
     --------------------------------------------------------------------- */
  function initScrollUI() {
    const bar = document.getElementById("scrollProgress");
    const navbar = document.querySelector(".navbar");
    const links = Array.from(document.querySelectorAll(".navbar-nav .nav-link"));
    const sections = links
      .map((l) => document.querySelector(l.getAttribute("href")))
      .filter(Boolean);

    function onScroll() {
      const scrollTop = window.scrollY;
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      if (bar) bar.style.width = (docH > 0 ? (scrollTop / docH) * 100 : 0) + "%";
      if (navbar) navbar.classList.toggle("scrolled", scrollTop > 40);

      // active link
      let current = "";
      const offset = window.innerHeight * 0.35;
      sections.forEach((sec) => {
        if (sec.getBoundingClientRect().top <= offset) current = "#" + sec.id;
      });
      links.forEach((l) =>
        l.classList.toggle("active", l.getAttribute("href") === current)
      );
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* --------------------------------------------------------------------- */
  document.addEventListener("DOMContentLoaded", function () {
    initStarfield();
    initPlanet();
    initReveal();
    initScrollUI();
  });
})();
