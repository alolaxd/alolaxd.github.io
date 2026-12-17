      document.getElementById("year").textContent = new Date().getFullYear();

      (() => {
        const TTL = 6 * 60 * 60 * 1000;
        const STORAGE_KEY = "alola-github-stars";
        const nodes = Array.from(document.querySelectorAll(".stars[data-repo]"));
        if (!nodes.length) return;

        let cache = {};
        try {
          cache = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
        } catch {
          cache = {};
        }

        const isStale = (entry) =>
          !entry
          || !Number.isFinite(entry.count)
          || !Number.isFinite(entry.time)
          || Date.now() - entry.time > TTL;

        const apply = (node, count) => {
          const target = node.querySelector("[data-star-count]") || node;
          target.textContent = String(count);
          node.setAttribute("aria-label", `${count} GitHub stars`);
        };

        nodes.forEach((node) => {
          const entry = cache[node.dataset.repo];
          if (entry && Number.isFinite(entry.count)) apply(node, entry.count);
        });

        async function refresh(targets) {
          await Promise.all(targets.map(async (node) => {
            const repo = node.dataset.repo;
            const path = repo.split("/").map(encodeURIComponent).join("/");
            try {
              const response = await fetch(`https://api.github.com/repos/${path}`, {
                headers: { Accept: "application/vnd.github+json" },
                cache: "no-store"
              });
              if (!response.ok) return;
              const data = await response.json();
              const count = Number(data.stargazers_count);
              if (!Number.isFinite(count)) return;
              apply(node, count);
              cache[repo] = { count, time: Date.now() };
            } catch {
              // Keep the last known count if GitHub is unavailable.
            }
          }));

          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
          } catch {
            // Cached counts are optional.
          }
        }

        const staleNodes = nodes.filter((node) => isStale(cache[node.dataset.repo]));
        if (staleNodes.length) refresh(staleNodes);
        window.setInterval(() => refresh(nodes), TTL);
      })();

      (() => {
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const rand = (min, max) => min + Math.random() * (max - min);
        const colors = [
          { color: "#d7263d", light: "#ff8fa3", dark: "#5c0a16" },
          { color: "#f2b705", light: "#fff0a8", dark: "#7a5500" },
          { color: "#2f9e44", light: "#8ce99a", dark: "#0b3d1a" },
          { color: "#2f6fdb", light: "#9ec5ff", dark: "#0b2a66" },
          { color: "#c0c8d0", light: "#ffffff", dark: "#59636e" },
          { color: "#e85d9e", light: "#ffc2dd", dark: "#6e173f" }
        ];

        function makeBauble(size, palette) {
          const bauble = document.createElement("div");
          bauble.className = "bauble curtain-bauble";
          bauble.setAttribute("aria-hidden", "true");
          bauble.style.setProperty("--bauble-size", `${size.toFixed(1)}px`);
          bauble.style.setProperty("--bauble-color", palette.color);
          bauble.style.setProperty("--bauble-light", palette.light);
          bauble.style.setProperty("--bauble-dark", palette.dark);
          return bauble;
        }

        const curtain = document.getElementById("ornament-curtain");
        let drops = [];
        let scrollY = window.scrollY;
        let frameId = 0;
        let lastFrame = 0;

        function buildCurtain() {
          curtain.querySelectorAll(".curtain-drop").forEach((drop) => drop.remove());
          drops = [];
          const curtainWidth = curtain.clientWidth;
          const curtainHeight = curtain.clientHeight;
          const count = Math.max(14, Math.min(30, Math.round(curtainWidth / 62)));
          const maxSwing = 28;
          const maxString = Math.max(52, curtainHeight - 34 - maxSwing - 10);
          const minString = Math.max(38, maxString * 0.5);

          for (let i = 0; i < count; i += 1) {
            const x = ((i + 0.5) / count) * 100 + rand(-1.8, 1.8);
            const size = rand(16, 32);
            const stringLength = rand(minString, maxString);
            const palette = colors[Math.floor(Math.random() * colors.length)];
            const drop = document.createElement("div");
            drop.className = "curtain-drop";
            drop.style.left = `${x.toFixed(2)}%`;
            drop.style.setProperty("--string-length", `${stringLength.toFixed(1)}px`);
            drop.style.setProperty("--string-scale", "1");
            drop.style.setProperty("--dangle", "0px");
            drop.style.setProperty("--bauble-size", `${size.toFixed(1)}px`);

            const string = document.createElement("div");
            string.className = "curtain-string";
            const bauble = makeBauble(size, palette);
            drop.appendChild(string);
            drop.appendChild(bauble);
            curtain.appendChild(drop);
            drops.push({
              el: drop,
              stringLength,
              speed: rand(0.45, 1.05),
              phase: rand(0, Math.PI * 2),
              idle: rand(3, 7),
              extra: rand(10, 20)
            });
          }

          if (reduceMotion) setStaticCurtain();
        }

        function setStaticCurtain() {
          drops.forEach((drop) => {
            drop.el.style.setProperty("--dangle", "0px");
            drop.el.style.setProperty("--string-scale", "1");
          });
        }

        function animateCurtain(now) {
          const time = now / 1000;
          const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
          lastFrame = now;
          const progress = Math.min(1, scrollY / 650);

          drops.forEach((drop) => {
            const amplitude = drop.idle + progress * drop.extra;
            const dangle = Math.sin(time * drop.speed + drop.phase) * amplitude;
            drop.el.style.setProperty("--dangle", `${dangle.toFixed(2)}px`);
            drop.el.style.setProperty(
              "--string-scale",
              ((drop.stringLength + dangle) / drop.stringLength).toFixed(4)
            );
          });

          frameId = requestAnimationFrame(animateCurtain);
        }

        const snow = document.getElementById("snow");
        const snowCtx = snow.getContext("2d");
        const pointer = { x: -9999, y: -9999, active: false };
        let flakes = [];
        let snowWidth = 0;
        let snowHeight = 0;
        let snowTime = 0;

        function makeFlake(x, y, burst = false) {
          return {
            x: x ?? Math.random() * snowWidth,
            y: y ?? Math.random() * snowHeight,
            r: burst ? rand(1, 2.6) : rand(0.7, 2.3),
            vx: burst ? rand(-2.6, 2.6) : rand(-0.18, 0.18),
            vy: burst ? rand(-2.6, 1.2) : rand(0.25, 1.15),
            sway: rand(0.2, 0.7),
            phase: rand(0, Math.PI * 2),
            alpha: rand(0.35, 0.9),
            burst,
            life: 1
          };
        }

        function buildFlakes() {
          const count = Math.min(150, Math.max(45, Math.round((snowWidth * snowHeight) / 16000)));
          flakes = Array.from({ length: count }, () => makeFlake());
        }

        function drawFlake(flake) {
          const alpha = flake.burst ? flake.alpha * Math.max(0, Math.min(1, flake.life)) : flake.alpha;
          snowCtx.beginPath();
          snowCtx.fillStyle = `rgba(244, 250, 255, ${alpha})`;
          snowCtx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
          snowCtx.fill();
        }

        function sizeSnowCanvas() {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          snowWidth = window.innerWidth;
          snowHeight = window.innerHeight;
          snow.width = Math.floor(snowWidth * dpr);
          snow.height = Math.floor(snowHeight * dpr);
          snow.style.width = `${snowWidth}px`;
          snow.style.height = `${snowHeight}px`;
          snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          buildFlakes();
          if (reduceMotion) {
            snowCtx.clearRect(0, 0, snowWidth, snowHeight);
            flakes.forEach(drawFlake);
          }
        }

        function addBurst(x, y) {
          for (let i = 0; i < 12; i += 1) {
            flakes.push(makeFlake(x, y, true));
          }
          if (flakes.length > 240) {
            flakes.splice(0, flakes.length - 240);
          }
        }

        function updateSnow() {
          snowTime += 0.016;
          snowCtx.clearRect(0, 0, snowWidth, snowHeight);

          for (let i = flakes.length - 1; i >= 0; i -= 1) {
            const flake = flakes[i];
            flake.phase += 0.01;
            flake.x += flake.vx + Math.sin(snowTime * flake.sway + flake.phase) * 0.35;
            flake.y += flake.vy;

            if (pointer.active) {
              const dx = flake.x - pointer.x;
              const dy = flake.y - pointer.y;
              const dist = Math.hypot(dx, dy);
              const radius = 120;
              if (dist > 0.01 && dist < radius) {
                const push = (radius - dist) / radius;
                flake.x += (dx / dist) * push * 2.4;
                flake.y += (dy / dist) * push * 2.4;
              }
            }

            if (flake.burst) {
              flake.vx *= 0.985;
              flake.vy = flake.vy * 0.985 + 0.04;
              flake.life -= 0.012;
              if (flake.life <= 0) {
                flakes.splice(i, 1);
                continue;
              }
            } else {
              if (flake.y > snowHeight + 8) {
                flake.y = -8;
                flake.x = Math.random() * snowWidth;
              }
              if (flake.x < -8) flake.x = snowWidth + 8;
              if (flake.x > snowWidth + 8) flake.x = -8;
            }

            drawFlake(flake);
          }

          requestAnimationFrame(updateSnow);
        }

        function resetPointer() {
          pointer.active = false;
          pointer.x = -9999;
          pointer.y = -9999;
        }

        window.addEventListener("scroll", () => {
          scrollY = window.scrollY;
        }, { passive: true });

        let resizeTimer = 0;
        window.addEventListener("resize", () => {
          window.clearTimeout(resizeTimer);
          resizeTimer = window.setTimeout(() => {
            cancelAnimationFrame(frameId);
            lastFrame = 0;
            sizeSnowCanvas();
            buildCurtain();
            if (!reduceMotion) frameId = requestAnimationFrame(animateCurtain);
          }, 160);
        });

        sizeSnowCanvas();
        buildCurtain();
        if (!reduceMotion) {
          window.addEventListener("pointermove", (event) => {
            pointer.x = event.clientX;
            pointer.y = event.clientY;
            pointer.active = true;
          });
          window.addEventListener("pointerleave", resetPointer);
          window.addEventListener("pointerup", resetPointer);
          window.addEventListener("pointercancel", resetPointer);
          window.addEventListener("pointerdown", (event) => {
            pointer.x = event.clientX;
            pointer.y = event.clientY;
            pointer.active = true;
            addBurst(event.clientX, event.clientY);
          });

          requestAnimationFrame(updateSnow);
          frameId = requestAnimationFrame(animateCurtain);
        }
      })();
