(function () {
      "use strict";

      function el(tag, attrs, children) {
        var node = document.createElement(tag);
        if (attrs) {
          Object.keys(attrs).forEach(function (k) {
            if (k === "className") {
              node.className = attrs[k];
            } else if (k === "textContent") {
              node.textContent = attrs[k];
            } else if (k.indexOf("on") === 0 && typeof attrs[k] === "function") {
              node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
            } else {
              node.setAttribute(k, attrs[k]);
            }
          });
        }
        if (children) {
          children.forEach(function (c) {
            if (typeof c === "string") {
              node.appendChild(document.createTextNode(c));
            } else if (c) {
              node.appendChild(c);
            }
          });
        }
        return node;
      }

      function svgEl(tag, attrs, children) {
        var node = document.createElementNS("http://www.w3.org/2000/svg", tag);
        if (attrs) {
          Object.keys(attrs).forEach(function (k) {
            node.setAttribute(k, String(attrs[k]));
          });
        }
        if (children) {
          children.forEach(function (c) {
            if (typeof c === "string") {
              node.appendChild(document.createTextNode(c));
            } else if (c) {
              node.appendChild(c);
            }
          });
        }
        return node;
      }

      /* Lightbox */
      var lightbox = document.getElementById("lightbox");
      var lightboxImg = document.getElementById("lightbox-img");
      var lightboxCap = document.getElementById("lightbox-caption");
      var lightboxClose = document.getElementById("lightbox-close-btn");

      function openLightbox(src, alt) {
        lightboxImg.setAttribute("src", src);
        lightboxImg.setAttribute("alt", alt || "Figure preview");
        lightboxCap.textContent = alt || "";
        lightbox.classList.add("open");
      }

      function closeLightbox() {
        lightbox.classList.remove("open");
      }

      lightboxClose.addEventListener("click", closeLightbox);
      lightbox.addEventListener("click", function (e) {
        if (e.target === lightbox) closeLightbox();
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeLightbox();
      });

      document.querySelectorAll("img[data-zoom='true']").forEach(function (img) {
        img.addEventListener("click", function () {
          openLightbox(img.getAttribute("src"), img.getAttribute("alt"));
        });
      });

      /* =====================================================================
         1. REDESIGNED HERO FIGURE 1 (CLEAR HIERARCHY + SELF-EXPLANATORY METAPHORS)
         ===================================================================== */
      var teaserSvg = document.getElementById("teaser-svg");
      var paradigmWrap = document.getElementById("paradigm-strip-wrap");
      var paradigmStripHead = document.getElementById("paradigm-strip-head");
      var paradigmSvg = document.getElementById("paradigm-strip-svg");
      var teaserStage = document.getElementById("teaser-stage");
      var beachImg = document.getElementById("teaser-beach-img");
      var beachSrc = beachImg.getAttribute("src");
      var headlineBarEl = document.getElementById("teaser-headline-bar");
      var headlineMainEl = document.getElementById("teaser-headline-main");
      var headlineActionsEl = document.getElementById("teaser-headline-actions");
      var stageCornerActions = document.getElementById("stage-corner-actions");
      var ptabBtns = [
        document.getElementById("ptab-0"),
        document.getElementById("ptab-1"),
        document.getElementById("ptab-2")
      ];

      var clipCounter = 0;
      function nextClipId(prefix) {
        clipCounter += 1;
        return prefix + "_" + clipCounter;
      }

      var currentPtab = 0;
      var AUTO_TAB_MS = [16500, 35500, 21000];
      var timelineState = "playing"; /* "playing" | "paused" | "stopped" */
      var hoverHoldActive = false;
      var timelineRafId = 0;
      var timelineLastNow = 0;
      var timelineElapsedMs = 0;
      var scheduledEvents = [];
      var activeTweens = [];
      var autoToggleBtnRef = null;
      var stopBtnRef = null;
      var teaserCardEl = document.querySelector(".teaser-card");

      var ptabProgRects = ptabBtns.map(function (btn, idx) {
        var holder = btn.querySelector(".ptab-prog");
        var cols = ["#dc2626", "#0284c7", "#16a34a"];
        var r = svgEl("rect", { x: 0, y: 0, width: 0, height: 3, fill: cols[idx] });
        var s = svgEl("svg", { class: "ptab-prog-svg", viewBox: "0 0 1000 3", preserveAspectRatio: "none", "aria-hidden": "true" }, [r]);
        if (holder) holder.replaceChildren(s);
        return r;
      });

      function syncControlsUI() {
        if (autoToggleBtnRef) {
          if (timelineState === "playing") {
            autoToggleBtnRef.textContent = "⏸ Pause";
            autoToggleBtnRef.classList.remove("stage-corner-btn-paused");
          } else if (timelineState === "paused") {
            autoToggleBtnRef.textContent = "▶ Resume";
            autoToggleBtnRef.classList.add("stage-corner-btn-paused");
          } else {
            autoToggleBtnRef.textContent = "▶ Play";
            autoToggleBtnRef.classList.add("stage-corner-btn-paused");
          }
        }
        if (stopBtnRef) {
          if (timelineState === "stopped") {
            stopBtnRef.classList.add("is-disabled");
            stopBtnRef.disabled = true;
          } else {
            stopBtnRef.classList.remove("is-disabled");
            stopBtnRef.disabled = false;
          }
        }
        if (timelineState === "playing") {
          teaserStage.classList.remove("is-paused");
        } else {
          teaserStage.classList.add("is-paused");
        }
      }

      function clearStageTimers() {
        if (timelineRafId) {
          cancelAnimationFrame(timelineRafId);
          timelineRafId = 0;
        }
        timelineElapsedMs = 0;
        timelineLastNow = 0;
        hoverHoldActive = false;
        scheduledEvents = [];
        activeTweens = [];
        teaserStage.classList.remove("is-paused");
        ptabProgRects.forEach(function (r) {
          if (r) r.setAttribute("width", "0");
        });
      }

      function scheduleStage(fn, delayMs) {
        scheduledEvents.push({
          atMs: timelineElapsedMs + delayMs,
          fn: fn,
          fired: false
        });
      }

      function runRafTween(durMs, onUpdate, onDone) {
        activeTweens.push({
          startMs: timelineElapsedMs,
          durMs: Math.max(1, durMs),
          onUpdate: onUpdate,
          onDone: onDone || null,
          done: false
        });
      }

      function advanceTimelineByStep(targetMs) {
        timelineElapsedMs = targetMs;
        for (var i = 0; i < scheduledEvents.length; i++) {
          var ev = scheduledEvents[i];
          if (!ev.fired && timelineElapsedMs >= ev.atMs) {
            ev.fired = true;
            ev.fn();
          }
        }
        for (var j = 0; j < activeTweens.length; j++) {
          var tw = activeTweens[j];
          if (!tw.done) {
            var u = Math.min(1, Math.max(0, (timelineElapsedMs - tw.startMs) / tw.durMs));
            tw.onUpdate(u);
            if (u >= 1) {
              tw.done = true;
              if (tw.onDone) tw.onDone();
            }
          }
        }
      }

      function tickTimeline(now) {
        if (challengeMode || timelineState !== "playing") {
          timelineRafId = 0;
          return;
        }
        var dt = timelineLastNow ? Math.min(100, Math.max(0, now - timelineLastNow)) : 16;
        timelineLastNow = now;

        var totalMs = AUTO_TAB_MS[currentPtab] || 16500;
        var holdForPinHover = hoverHoldActive && currentPtab === 0 && timelineElapsedMs >= 8800;

        if (!holdForPinHover) {
          advanceTimelineByStep(timelineElapsedMs + dt);

          var frac = Math.min(1, Math.max(0, timelineElapsedMs / totalMs));
          if (ptabProgRects[currentPtab]) {
            ptabProgRects[currentPtab].setAttribute("width", String(Math.round(1000 * frac)));
          }

          if (timelineElapsedMs >= totalMs) {
            if (currentPtab < 2) {
              switchToTab(currentPtab + 1, false);
            } else {
              /* Stop cleanly on Tab 3 (Our Method) once the full 3-tab showcase completes */
              timelineState = "stopped";
              timelineRafId = 0;
              if (ptabProgRects[2]) ptabProgRects[2].setAttribute("width", "1000");
              syncControlsUI();
            }
            return;
          }
        }

        timelineRafId = requestAnimationFrame(tickTimeline);
      }

      function startTimeline() {
        timelineState = "playing";
        syncControlsUI();
        timelineLastNow = performance.now();
        if (!timelineRafId) {
          timelineRafId = requestAnimationFrame(tickTimeline);
        }
      }

      function handlePlayPauseResumeClick() {
        if (challengeMode) return;
        if (timelineState === "stopped") {
          switchToTab(currentPtab, false);
          return;
        }
        if (timelineState === "playing") {
          timelineState = "paused";
          if (timelineRafId) {
            cancelAnimationFrame(timelineRafId);
            timelineRafId = 0;
          }
          syncControlsUI();
        } else {
          timelineState = "playing";
          syncControlsUI();
          timelineLastNow = performance.now();
          if (!timelineRafId) {
            timelineRafId = requestAnimationFrame(tickTimeline);
          }
        }
      }

      function stopAndShowAllCurrentTab() {
        if (challengeMode || timelineState === "stopped") return;
        if (timelineRafId) {
          cancelAnimationFrame(timelineRafId);
          timelineRafId = 0;
        }
        var totalMs = AUTO_TAB_MS[currentPtab] || 16500;
        if (teaserCardEl) teaserCardEl.classList.add("no-anim-snap");
        while (timelineElapsedMs < totalMs) {
          advanceTimelineByStep(Math.min(totalMs, timelineElapsedMs + 200));
        }
        if (ptabProgRects[currentPtab]) {
          ptabProgRects[currentPtab].setAttribute("width", "1000");
        }
        if (teaserCardEl) {
          void teaserCardEl.offsetWidth;
          teaserCardEl.classList.remove("no-anim-snap");
        }
        timelineState = "stopped";
        syncControlsUI();
      }

      function pauseAutoForHover() {
        hoverHoldActive = true;
      }

      function resumeAutoFromHover() {
        hoverHoldActive = false;
      }

      function syncTabButtons() {
        ptabBtns.forEach(function (btn, idx) {
          btn.className = "paradigm-tab" + (idx === currentPtab ? " active" : "");
        });
      }

      function makeBadgeGlyph(cx, cy, r, status) {
        var col = status === "hit" ? "#16a34a" : (status === "warn" ? "#d97706" : "#e11d48");
        var sym = status === "hit" ? "✓" : (status === "warn" ? "?" : "✕");
        var cNode = svgEl("circle", { cx: cx, cy: cy, r: r, fill: col, stroke: "#ffffff", "stroke-width": Math.max(2.5, r * 0.18) });
        var tNode = svgEl("text", {
          x: cx, y: cy + r * 0.39, "text-anchor": "middle",
          "font-size": String(Math.round(r * 1.24)), "font-weight": "900",
          fill: "#ffffff", "font-family": "system-ui, -apple-system, sans-serif"
        }, [sym]);
        var gNode = svgEl("g", null, [cNode, tNode]);
        gNode._circle = cNode;
        gNode._text = tNode;
        return gNode;
      }

      /* Circular Magnifying Glass Loupe Component (for Tab 1 Waldo/Hover, Tab 2 Moving Lens, Tab 3 Parallel Batch) */
      function buildCircularLoupe(defs, opts) {
        var r = opts.r || 84;
        var cx = opts.cx || 0;
        var cy = opts.cy || 0;
        var stroke = opts.color || "#16a34a";
        var g = svgEl("g", { class: opts.cls || "svg-fade", opacity: opts.initialOpacity || "0" });

        if (typeof opts.tx === "number" && typeof opts.ty === "number") {
          g.appendChild(svgEl("line", {
            x1: opts.tx, y1: opts.ty, x2: cx, y2: cy,
            stroke: "#ffffff", "stroke-width": 6.5, opacity: "0.82"
          }));
          g.appendChild(svgEl("line", {
            x1: opts.tx, y1: opts.ty, x2: cx, y2: cy,
            stroke: stroke, "stroke-width": 4.2, "stroke-dasharray": "9 6"
          }));
        }

        /* Magnifying glass angled handle */
        var hx1 = cx + r * 0.68, hy1 = cy + r * 0.68;
        var hx2 = cx + r * 1.06, hy2 = cy + r * 1.06;
        g.appendChild(svgEl("line", {
          x1: hx1, y1: hy1, x2: hx2, y2: hy2,
          stroke: "#0f172a", "stroke-width": Math.round(r * 0.24), "stroke-linecap": "round"
        }));
        g.appendChild(svgEl("line", {
          x1: hx1, y1: hy1, x2: hx2, y2: hy2,
          stroke: "#475569", "stroke-width": Math.round(r * 0.12), "stroke-linecap": "round"
        }));

        /* Shadow + Outer & Inner Lens Bezel */
        g.appendChild(svgEl("circle", { cx: cx + 3, cy: cy + 5, r: r + 4, fill: "rgba(15,23,42,0.42)" }));
        g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: r + 4, fill: "#0f172a" }));
        g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: r, fill: "#ffffff", stroke: stroke, "stroke-width": 7 }));

        var cid = nextClipId("loupeClip");
        defs.appendChild(svgEl("clipPath", { id: cid }, [
          svgEl("circle", { cx: cx, cy: cy, r: r - 5 })
        ]));
        var imgNode = svgEl("image", {
          href: opts.crop,
          x: cx - (r - 5), y: cy - (r - 5),
          width: (r - 5) * 2, height: (r - 5) * 2,
          preserveAspectRatio: "xMidYMid slice",
          "clip-path": "url(#" + cid + ")"
        });
        g.appendChild(imgNode);

        /* Subtle glass glare arc */
        g.appendChild(svgEl("path", {
          d: "M " + (cx - r * 0.58).toFixed(1) + "," + (cy - r * 0.35).toFixed(1) +
             " A " + (r * 0.72).toFixed(1) + "," + (r * 0.72).toFixed(1) + " 0 0 1 " +
             (cx + r * 0.25).toFixed(1) + "," + (cy - r * 0.68).toFixed(1),
          fill: "none", stroke: "rgba(255,255,255,0.55)", "stroke-width": 4.5, "stroke-linecap": "round"
        }));

        var badgeG = makeBadgeGlyph(cx + r * 0.72, cy - r * 0.68, opts.badgeR || 24, opts.status || "miss");
        g.appendChild(badgeG);

        /* Attached Pill Label Below Lens */
        var fSize = opts.fontSize || 25;
        var lblW = opts.labelW || Math.max(204, Math.round((opts.label || "").length * (fSize * 0.62) + 42));
        var lblY = cy + r + 10;
        var pillRect = svgEl("rect", {
          x: cx - lblW / 2, y: lblY, width: lblW, height: 48, rx: 11,
          fill: "#0f172a", stroke: stroke, "stroke-width": 3.2
        });
        var pillText = svgEl("text", {
          x: cx, y: lblY + 33, "text-anchor": "middle",
          "font-size": String(fSize), "font-weight": "800",
          fill: opts.status === "hit" ? "#86efac" : "#ffffff",
          "font-family": "system-ui, -apple-system, sans-serif"
        }, [opts.label || ""]);
        g.appendChild(pillRect);
        g.appendChild(pillText);

        return { g: g, img: imgNode, pillText: pillText, pillRect: pillRect, badge: badgeG };
      }

      function setLoupeBadgeStatus(loupeObj, status) {
        if (!loupeObj || !loupeObj.badge) return;
        var col = status === "hit" ? "#16a34a" : (status === "warn" ? "#d97706" : "#e11d48");
        var sym = status === "hit" ? "✓" : (status === "warn" ? "?" : "✕");
        loupeObj.badge._circle.setAttribute("fill", col);
        loupeObj.badge._text.textContent = sym;
      }

      /* Diagram Strip Helpers */
      function drawArrowH(x1, y, x2, col, dashed) {
        var attrs = { x1: x1, y1: y, x2: x2 - 5, y2: y, stroke: col || "#64748b", "stroke-width": 2.2 };
        if (dashed) attrs["stroke-dasharray"] = "4 3";
        return svgEl("g", null, [
          svgEl("line", attrs),
          svgEl("polygon", { points: (x2 - 7) + "," + (y - 4.2) + " " + x2 + "," + y + " " + (x2 - 7) + "," + (y + 4.2), fill: col || "#64748b" })
        ]);
      }

      function drawImageBlock(defs, x, y, queryMode) {
        var cid = nextClipId("pImgClip");
        defs.appendChild(svgEl("clipPath", { id: cid }, [
          svgEl("rect", { x: x + 4, y: y + 4, width: 64, height: 42, rx: 6 })
        ]));
        var items = [
          svgEl("rect", { x: x, y: y, width: 72, height: 50, rx: 9, fill: "#f1f5f9", stroke: "#475569", "stroke-width": 2 }),
          svgEl("image", { href: beachSrc, x: x + 4, y: y + 4, width: 64, height: 42, preserveAspectRatio: "xMidYMid slice", "clip-path": "url(#" + cid + ")" }),
          svgEl("text", { x: x + 36, y: y + 68, "text-anchor": "middle", "font-size": "13", "font-weight": "600", fill: "#334155", "font-family": "system-ui, sans-serif" }, ["Global Image"])
        ];
        if (queryMode === "left") {
          items.push(svgEl("text", { x: x - 14, y: y + 31, "text-anchor": "end", "font-size": "16.5", "font-weight": "700", fill: "#0f172a", "font-family": "system-ui, sans-serif" }, ["“Where is Waldo?”  +"]));
        } else if (queryMode === "top") {
          var tx = x + 36;
          items.push(svgEl("text", { x: tx, y: y - 21, "text-anchor": "middle", "font-size": "12", "font-weight": "700", fill: "#0f172a", "font-family": "system-ui, sans-serif" }, ["“Where is Waldo?”"]));
          items.push(svgEl("text", { x: tx, y: y - 6, "text-anchor": "middle", "font-size": "14", "font-weight": "800", fill: "#0f172a", "font-family": "system-ui, sans-serif" }, ["+"]));
        }
        return svgEl("g", null, items);
      }

      function drawVLMBlock(x, y, turnLbl, actionLbl, actionCol, dashed, stacked, actionLbl2, actionCol2) {
        var items = [];
        if (stacked) {
          items.push(svgEl("rect", { x: x + 7, y: y - 6, width: 64, height: 50, rx: 10, fill: "#eff6ff", stroke: "#93c5fd", "stroke-width": 1.6 }));
          items.push(svgEl("rect", { x: x + 3.5, y: y - 3, width: 64, height: 50, rx: 10, fill: "#dbeafe", stroke: "#60a5fa", "stroke-width": 1.8 }));
        }
        var boxAttrs = { x: x, y: y, width: 64, height: 50, rx: 10, fill: "#dbeafe", stroke: "#2563eb", "stroke-width": 2.2 };
        if (dashed) boxAttrs["stroke-dasharray"] = "5 3";
        items.push(svgEl("rect", boxAttrs));
        items.push(svgEl("text", { x: x + 32, y: y + 31, "text-anchor": "middle", "font-size": "15.5", "font-weight": "800", fill: "#1e40af", "font-family": "system-ui, sans-serif" }, ["VLM"]));
        if (turnLbl) {
          items.push(svgEl("text", { x: x + 32, y: y - 13, "text-anchor": "middle", "font-size": "16.5", "font-weight": "900", fill: "#0f172a", "font-family": "system-ui, sans-serif" }, [turnLbl]));
        }
        if (actionLbl && actionLbl2) {
          items.push(svgEl("text", { x: x + 32, y: y + 66, "text-anchor": "middle", "font-size": "12", "font-weight": "700", fill: actionCol || "#334155", "font-family": "system-ui, sans-serif" }, [actionLbl]));
          items.push(svgEl("text", { x: x + 32, y: y + 81, "text-anchor": "middle", "font-size": "12", "font-weight": "800", fill: actionCol2 || "#0284c7", "font-family": "system-ui, sans-serif" }, [actionLbl2]));
        } else if (actionLbl) {
          items.push(svgEl("text", { x: x + 32, y: y + 68, "text-anchor": "middle", "font-size": "13.5", "font-weight": "800", fill: actionCol || "#15803d", "font-family": "system-ui, sans-serif" }, [actionLbl]));
        }
        return svgEl("g", null, items);
      }

      function drawParadigmCrop(defs, x, y, size, imgHref, strokeCol, subLbl) {
        var stroke = strokeCol || "#0284c7";
        var cid = nextClipId("pCropClip");
        defs.appendChild(svgEl("clipPath", { id: cid }, [
          svgEl("rect", { x: x + 2.5, y: y + 2.5, width: size - 5, height: size - 5, rx: 6 })
        ]));
        var items = [
          svgEl("rect", { x: x, y: y, width: size, height: size, rx: 8, fill: "#ffffff", stroke: stroke, "stroke-width": 2.2 }),
          svgEl("image", { href: imgHref, x: x + 2.5, y: y + 2.5, width: size - 5, height: size - 5, preserveAspectRatio: "xMidYMid slice", "clip-path": "url(#" + cid + ")" })
        ];
        if (subLbl) {
          items.push(svgEl("text", { x: x + size / 2, y: y + size + 16, "text-anchor": "middle", "font-size": "12.5", "font-weight": "800", fill: "#334155", "font-family": "system-ui, sans-serif" }, [subLbl]));
        }
        return svgEl("g", null, items);
      }

      function drawAnswerBlock(x, y, w, title, sub, isHit) {
        var stroke = isHit ? "#16a34a" : "#e11d48";
        var bg = isHit ? "#f0fdf4" : "#fff1f2";
        var titleCol = isHit ? "#14532d" : "#881337";
        return svgEl("g", null, [
          svgEl("rect", { x: x, y: y, width: w, height: 52, rx: 10, fill: bg, stroke: stroke, "stroke-width": 2.2 }),
          svgEl("text", { x: x + w / 2, y: y + 22, "text-anchor": "middle", "font-size": "14.5", "font-weight": "800", fill: titleCol, "font-family": "system-ui, sans-serif" }, [title]),
          svgEl("text", { x: x + w / 2, y: y + 40, "text-anchor": "middle", "font-size": "12", "font-weight": "600", fill: "#334155", "font-family": "system-ui, sans-serif" }, [sub])
        ]);
      }

      /* Dominant Headline Bar Updater */
      var gameTimeHudEl = null;
      var gameMissHudEl = null;
      var gameHintHudEl = null;
      var gameTitleHudEl = null;
      var activeInsightEl = null;
      var activeBarRevealCls = "teaser-headline-bar";

      function revealInsightSentence() {
        if (activeInsightEl) {
          activeInsightEl.classList.add("is-revealed");
        }
        headlineBarEl.className = activeBarRevealCls;
      }

      function setParadigmHeader(idx) {
        var configs = [
          {
            barCls: "teaser-headline-bar",
            kickerCls: "th-kicker k-bad",
            kicker: "Single-Pass VQA · No Local Search",
            parts: [
              "Off-the-shelf VLMs guess from one blurry global view — ",
              el("span", { className: "th-em-bad", textContent: "0 / 6 models find Waldo." })
            ]
          },
          {
            barCls: "teaser-headline-bar",
            kickerCls: "th-kicker k-warn",
            kicker: "Sequential Search · 1 Region / Turn",
            parts: [
              "Existing methods roll out ",
              el("span", { className: "th-dash-warn", textContent: "open-ended" }),
              " sequential search — ",
              el("span", { className: "th-em-warn", textContent: "difficult to optimize." })
            ]
          },
          {
            barCls: "teaser-headline-bar theme-ours",
            kickerCls: "th-kicker k-good",
            kicker: "Our Method · 3-Turn Parallel Search",
            parts: [
              "Proposing local regions in parallel makes search ",
              el("span", { className: "th-dash-good", textContent: "deterministic" }),
              " — ",
              el("span", { className: "th-em-good", textContent: "effective and easy to optimize." })
            ]
          }
        ];
        var c = configs[idx];
        activeBarRevealCls = c.barCls;
        headlineBarEl.className = "teaser-headline-bar";
        if (paradigmStripHead) {
          paradigmStripHead.replaceChildren(
            el("span", { className: c.kickerCls, textContent: c.kicker })
          );
        }
        activeInsightEl = el("h3", { className: "th-title th-insight-anim" }, c.parts);
        headlineMainEl.replaceChildren(activeInsightEl);

        headlineActionsEl.replaceChildren();

        autoToggleBtnRef = el("button", {
          type: "button",
          className: "stage-corner-btn",
          textContent: "⏸ Pause",
          onClick: function (e) {
            e.stopPropagation();
            handlePlayPauseResumeClick();
          }
        });

        stopBtnRef = el("button", {
          type: "button",
          className: "stage-corner-btn",
          textContent: "■ Stop",
          onClick: function (e) {
            e.stopPropagation();
            stopAndShowAllCurrentTab();
          }
        });

        var actBtns = [autoToggleBtnRef, stopBtnRef];
        if (stageCornerActions) {
          stageCornerActions.classList.remove("is-hidden");
          stageCornerActions.replaceChildren.apply(stageCornerActions, actBtns);
        }
      }

      /* ---------------- TAB 0: OFF-THE-SHELF VLMs (SELF-EXPLANATORY PINS, NO CROP BOXES!) ---------------- */
      function buildModelGuessPin(defs, p) {
        var g = svgEl("g", { class: "svg-fade guess-pin-group", opacity: "0" });

        /* Red target ring + pin dot at exact guessed point (tx, ty) */
        g.appendChild(svgEl("circle", {
          cx: p.tx, cy: p.ty, r: 22,
          fill: "rgba(225, 29, 72, 0.25)", stroke: "#ffffff", "stroke-width": 3.5
        }));
        g.appendChild(svgEl("circle", {
          cx: p.tx, cy: p.ty, r: 9,
          fill: "#e11d48", stroke: "#ffffff", "stroke-width": 2.5
        }));

        /* Clean leader line from pin point (tx, ty) to compact single-line model tag */
        var cardCx = p.px + p.pw / 2;
        var cardCy = p.py + 29;
        g.appendChild(svgEl("line", {
          x1: p.tx, y1: p.ty, x2: cardCx, y2: cardCy,
          stroke: "#ffffff", "stroke-width": 6, opacity: "0.85"
        }));
        g.appendChild(svgEl("line", {
          x1: p.tx, y1: p.ty, x2: cardCx, y2: cardCy,
          stroke: "#e11d48", "stroke-width": 3.8
        }));

        /* Larger Single-Line Model Tag (hover reveals distractor loupe) */
        g.appendChild(svgEl("rect", {
          x: p.px + 3, y: p.py + 5, width: p.pw, height: 58, rx: 12,
          fill: "rgba(15, 23, 42, 0.45)"
        }));
        g.appendChild(svgEl("rect", {
          x: p.px, y: p.py, width: p.pw, height: 58, rx: 12,
          fill: "#0f172a", stroke: "#fb7185", "stroke-width": 3.2
        }));
        g.appendChild(makeBadgeGlyph(p.px + 30, p.py + 29, 18, "miss"));
        g.appendChild(svgEl("text", {
          x: p.px + 58, y: p.py + 38,
          "font-size": "27", "font-weight": "800", fill: "#ffffff",
          "font-family": "system-ui, -apple-system, sans-serif"
        }, [p.model]));

        /* Top-layer Hover Loupe with Matching Larger Text */
        var hoverLoupe = buildCircularLoupe(defs, {
          cx: p.lx, cy: p.ly, r: 84,
          tx: p.tx, ty: p.ty,
          color: "#e11d48", status: "miss", badgeR: 23,
          crop: p.crop, label: p.what, fontSize: 26,
          cls: "pin-hover-loupe", initialOpacity: "0"
        });
        g.addEventListener("mouseenter", function () {
          hoverLoupe.g.classList.add("is-visible");
          pauseAutoForHover();
        });
        g.addEventListener("mouseleave", function () {
          hoverLoupe.g.classList.remove("is-visible");
          resumeAutoFromHover();
        });

        return { pinG: g, hoverG: hoverLoupe.g };
      }

      function runTab0() {
        var defs = svgEl("defs");
        var pDefs = svgEl("defs");

        var pins = [
          { tx: 52,   ty: 220, px: 82,   py: 112, pw: 224, lx: 280,  ly: 310, model: "Gemma 4B",       what: "Boat on water",         crop: "assets/teaser_crops/model_1.jpg" },
          { tx: 1024, ty: 176, px: 735,  py: 68,  pw: 220, lx: 1024, ly: 335, model: "LLaVA-OV",       what: "Swimmer in sea",        crop: "assets/teaser_crops/model_4.jpg" },
          { tx: 525,  ty: 443, px: 235,  py: 350, pw: 224, lx: 525,  ly: 240, model: "Qwen3-VL",       what: "Red beach robe",        crop: "assets/teaser_crops/model_3.jpg" },
          { tx: 933,  ty: 488, px: 625,  py: 575, pw: 242, lx: 933,  ly: 300, model: "Gemma 26B",      what: "Striped umbrella",      crop: "assets/teaser_crops/model_2.jpg" },
          { tx: 1112, ty: 521, px: 965,  py: 660, pw: 302, lx: 1112, ly: 325, model: "Gemini 3.1 Pro", what: "Swimmer (no hat)",      crop: "assets/teaser_crops/model_6.jpg" },
          { tx: 1581, ty: 520, px: 1625, py: 580, pw: 202, lx: 1581, ly: 325, model: "GPT-5.5",        what: "Wenda look-alike",      crop: "assets/teaser_crops/model_7.jpg" }
        ];

        var pinsLayer = svgEl("g");
        var topHoverLayer = svgEl("g");
        var pinNodes = pins.map(function (p) {
          var pair = buildModelGuessPin(defs, p);
          pinsLayer.appendChild(pair.pinG);
          topHoverLayer.appendChild(pair.hoverG);
          return pair.pinG;
        });

        /* Top-Left Legend Badge ("Model Predictions", fades in after diagram finishes) */
        var modelPredHud = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          svgEl("rect", { x: 24, y: 16, width: 324, height: 52, rx: 11, fill: "rgba(15, 23, 42, 0.9)", stroke: "#fb7185", "stroke-width": 2.8 }),
          svgEl("circle", { cx: 56, cy: 42, r: 14, fill: "rgba(225, 29, 72, 0.3)", stroke: "#ffffff", "stroke-width": 2.4 }),
          svgEl("circle", { cx: 56, cy: 42, r: 6.5, fill: "#e11d48", stroke: "#ffffff", "stroke-width": 1.8 }),
          svgEl("text", {
            x: 84, y: 50, "font-size": "24", "font-weight": "800", fill: "#f8fafc",
            "font-family": "system-ui, -apple-system, sans-serif"
          }, ["Model Predictions"])
        ]);

        /* Vivid Full-Color Spotlight + Circular Loupe on Actual Waldo */
        var gtSpotClip = nextClipId("gtSpot");
        defs.appendChild(svgEl("clipPath", { id: gtSpotClip }, [
          svgEl("circle", { cx: 1267, cy: 473, r: 54 })
        ]));
        var actualWaldoLoupe = buildCircularLoupe(defs, {
          cx: 1330, cy: 176, r: 86,
          tx: 1267, ty: 425,
          color: "#22c55e", status: "hit", badgeR: 25,
          crop: "assets/supp/waldo_crop3.jpg",
          label: "★ Actual Waldo", labelW: 266, fontSize: 26,
          initialOpacity: "1"
        });
        var gtGroup = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          svgEl("image", {
            href: beachSrc,
            x: 0, y: 0, width: 2048, height: 834,
            "clip-path": "url(#" + gtSpotClip + ")"
          }),
          svgEl("circle", { cx: 1267, cy: 473, r: 64, fill: "none", stroke: "#fde047", "stroke-width": 7, "stroke-dasharray": "12 8", class: "waldo-beacon-ring" }),
          svgEl("circle", { cx: 1267, cy: 473, r: 52, fill: "none", stroke: "#4ade80", "stroke-width": 7, class: "waldo-flash-box" }),
          actualWaldoLoupe.g
        ]);

        teaserSvg.replaceChildren(defs, gtGroup, pinsLayer, modelPredHud, topHoverLayer);

        /* Step-by-Step Top Diagram Animation First, THEN Beach Model Predictions */
        var pModel = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          drawArrowH(384, 59, 442, "#64748b", false),
          svgEl("rect", { x: 446, y: 34, width: 190, height: 50, rx: 10, fill: "#dbeafe", stroke: "#2563eb", "stroke-width": 2.2 }),
          svgEl("text", { x: 541, y: 65, "text-anchor": "middle", "font-size": "15.5", "font-weight": "800", fill: "#1e40af", "font-family": "system-ui, sans-serif" }, ["Off-the-Shelf VLM"])
        ]);
        var pDirectAns = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          svgEl("text", { x: 711, y: 47, "text-anchor": "middle", "font-size": "12.5", "font-weight": "700", fill: "#475569", "font-family": "system-ui, sans-serif" }, ["Direct Answering"]),
          drawArrowH(642, 59, 780, "#64748b", false),
          svgEl("rect", { x: 784, y: 34, width: 220, height: 50, rx: 10, fill: "#f8fafc", stroke: "#64748b", "stroke-width": 2.2 }),
          svgEl("text", { x: 894, y: 65, "text-anchor": "middle", "font-size": "15", "font-weight": "700", fill: "#0f172a", "font-family": "system-ui, sans-serif" }, ["“Waldo is at [X, Y].”"])
        ]);
        paradigmSvg.replaceChildren(
          pDefs,
          drawImageBlock(pDefs, 304, 34, "left"),
          pModel,
          pDirectAns
        );

        /* 1. Animate Diagram Left-to-Right First (Unhurried) */
        scheduleStage(function () {
          pModel.setAttribute("opacity", "1");
        }, 1200);

        scheduleStage(function () {
          pDirectAns.setAttribute("opacity", "1");
        }, 2900);

        /* 2. After Diagram Completes, Show ALL Model Predictions Together in One Action */
        scheduleStage(function () {
          beachImg.classList.add("search-active");
          modelPredHud.setAttribute("opacity", "1");
          pinNodes.forEach(function (pn) {
            pn.setAttribute("opacity", "1");
          });
        }, 4800);

        /* 3. Reveal Actual Waldo, Then Fade In Full Insight Sentence */
        scheduleStage(function () {
          gtGroup.setAttribute("opacity", "1");
        }, 7600);

        scheduleStage(function () {
          revealInsightSentence();
        }, 8600);
      }

      /* ---------------- SHARED LOCAL-REGION VIEWFINDER & SCANNER HELPERS (TABS 2 & 3) ---------------- */
      function cornerBracketsPath(x, y, w, h, L) {
        var x2 = x + w, y2 = y + h;
        return (
          "M " + x + "," + (y + L) + " L " + x + "," + y + " L " + (x + L) + "," + y + " " +
          "M " + (x2 - L) + "," + y + " L " + x2 + "," + y + " L " + x2 + "," + (y + L) + " " +
          "M " + x + "," + (y2 - L) + " L " + x + "," + y2 + " L " + (x + L) + "," + y2 + " " +
          "M " + (x2 - L) + "," + y2 + " L " + x2 + "," + y2 + " L " + x2 + "," + (y2 - L)
        );
      }

      function computeFrustumEndpoints(rx, ry, rw, rh, vx, vy, vw, vhTotal) {
        /* Connect the two nearest facing edges between beach region [rx,ry,rw,rh] and zoomed card [vx,vy,vw,vhTotal] */
        if (vy + vhTotal <= ry + 6) {
          return [
            { x1: rx,      y1: ry, x2: vx + 8,      y2: vy + vhTotal },
            { x1: rx + rw, y1: ry, x2: vx + vw - 8, y2: vy + vhTotal }
          ];
        }
        if (vy >= ry + rh - 6) {
          return [
            { x1: rx,      y1: ry + rh, x2: vx + 8,      y2: vy },
            { x1: rx + rw, y1: ry + rh, x2: vx + vw - 8, y2: vy }
          ];
        }
        if (vx + vw <= rx + 6) {
          return [
            { x1: rx, y1: ry,      x2: vx + vw, y2: vy + 12 },
            { x1: rx, y1: ry + rh, x2: vx + vw, y2: vy + vhTotal - 12 }
          ];
        }
        return [
          { x1: rx + rw, y1: ry,      x2: vx, y2: vy + 12 },
          { x1: rx + rw, y1: ry + rh, x2: vx, y2: vy + vhTotal - 12 }
        ];
      }

      function buildCasedTrajectoryArc(ax, ay, mx, my, bx, by, arrowTs) {
        var dStr = "M " + ax + "," + ay + " Q " + mx + "," + my + " " + bx + "," + by;
        var children = [
          svgEl("path", {
            d: dStr, fill: "none", stroke: "#0f172a", "stroke-width": 10,
            "stroke-linecap": "round", opacity: "0.85"
          }),
          svgEl("path", {
            d: dStr, fill: "none", stroke: "#38bdf8", "stroke-width": 5,
            "stroke-linecap": "round", class: "seq-arrow-anim"
          })
        ];
        (arrowTs || [0.5]).forEach(function (t) {
          var omt = 1 - t;
          var px = omt * omt * ax + 2 * omt * t * mx + t * t * bx;
          var py = omt * omt * ay + 2 * omt * t * my + t * t * by;
          var dx = 2 * omt * (mx - ax) + 2 * t * (bx - mx);
          var dy = 2 * omt * (my - ay) + 2 * t * (by - my);
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          var ux = dx / len, uy = dy / len;
          var nx = -uy, ny = ux;
          var tipX = (px + ux * 12).toFixed(1), tipY = (py + uy * 12).toFixed(1);
          var lX = (px - ux * 9 + nx * 10).toFixed(1), lY = (py - uy * 9 + ny * 10).toFixed(1);
          var rX = (px - ux * 9 - nx * 10).toFixed(1), rY = (py - uy * 9 - ny * 10).toFixed(1);
          children.push(svgEl("polygon", {
            points: tipX + "," + tipY + " " + lX + "," + lY + " " + rX + "," + rY,
            fill: "#38bdf8", stroke: "#0f172a", "stroke-width": 3.8, "stroke-linejoin": "round"
          }));
        });
        return svgEl("g", { class: "svg-fade", opacity: "0" }, children);
      }

      function buildSearchedFootprintRect(s) {
        var col = s.status === "warn" ? "#f59e0b" : "#fb7185";
        var sym = s.status === "warn" ? "?" : "✕";
        var tagW = 94;
        return svgEl("g", { class: "svg-fade", opacity: "0" }, [
          svgEl("rect", {
            x: s.rx, y: s.ry, width: s.rw, height: s.rh, rx: 8,
            fill: "rgba(15, 23, 42, 0.28)", stroke: col, "stroke-width": 3.5, "stroke-dasharray": "10 7"
          }),
          svgEl("rect", {
            x: s.rx + 8, y: s.ry + 8, width: tagW, height: 38, rx: 8,
            fill: "#0f172a", stroke: col, "stroke-width": 2.4
          }),
          svgEl("text", {
            x: s.rx + 8 + tagW / 2, y: s.ry + 34, "text-anchor": "middle",
            "font-size": "22", "font-weight": "800", fill: "#ffffff",
            "font-family": "system-ui, sans-serif"
          }, [s.tag + " " + sym])
        ]);
      }

      /* ---------------- TAB 1: EXISTING SEARCH METHODS (SEQUENTIAL LOCAL-REGION CROP & SCAN!) ---------------- */
      function runTab1() {
        var defs = svgEl("defs");
        var pDefs = svgEl("defs");

        var vw = 360, vh = 248, hdrH = 42, ftrH = 46;
        var totalCardH = hdrH + vh + ftrH;

        var steps = [
          {
            rx: 400,  ry: 418, rw: 272, rh: 204, vx: 356,  vy: 74,
            tag: "R1", status: "miss", sec: "1.3s",
            hdr: "Turn 1 · Scan R1",
            doneMsg: "Not found ✕ → Next area",
            cropThumb: "assets/supp/waldo_crop1.jpg"
          },
          {
            rx: 840,  ry: 480, rw: 272, rh: 204, vx: 796,  vy: 132,
            tag: "R2", status: "miss", sec: "2.8s",
            hdr: "Turn 2 · Scan R2",
            doneMsg: "Not found ✕ → Next area",
            cropThumb: "assets/supp/waldo_crop2.jpg"
          },
          {
            rx: 1410, ry: 418, rw: 340, rh: 255, vx: 1400, vy: 74,
            tag: "R3", status: "warn", sec: "4.4s",
            hdr: "Turn 3 · Scan Coarse R3",
            doneMsg: "Candidate ? → Zoom closer",
            subBox: { x: 1500, y: 455, w: 176, h: 132 },
            cropThumb: "assets/teaser_crops/model_7.jpg"
          },
          {
            rx: 1500, ry: 455, rw: 176, rh: 132, vx: 1408, vy: 106,
            tag: "R4", status: "miss", sec: "6.0s",
            hdr: "Turn 4 · Zoom Sub-Area",
            doneMsg: "Look-alike (not Waldo) ✕",
            cropThumb: "assets/teaser_crops/model_7.jpg"
          },
          {
            rx: 880,  ry: 115, rw: 264, rh: 198, vx: 832,  vy: 332,
            tag: "R5", status: "miss", sec: "7.3s",
            hdr: "Turn 5 · Scan R5",
            doneMsg: "Not found ✕ → Next area",
            cropThumb: "assets/teaser_crops/model_4.jpg"
          },
          {
            rx: 1715, ry: 225, rw: 264, rh: 198, vx: 1320, vy: 160,
            tag: "R6", status: "miss", sec: "8.5s",
            hdr: "Turn 6 · Scan R6",
            doneMsg: "Not found ✕ → Next area",
            cropThumb: "assets/supp/waldo_crop5.jpg"
          },
          {
            rx: 1730, ry: 515, rw: 272, rh: 204, vx: 1648, vy: 168,
            tag: "RT", status: "miss", sec: "9.8s",
            hdr: "Turn T · Scan RT",
            doneMsg: "Not found ✕ (Stalled)",
            cropThumb: "assets/teaser_crops/model_5.jpg"
          }
        ];

        /* Searched-region footprints & trajectory arrows */
        var footprintsLayer = svgEl("g");
        var footprints = steps.map(function (s) {
          var fp = buildSearchedFootprintRect(s);
          footprintsLayer.appendChild(fp);
          return fp;
        });

        var arcsLayer = svgEl("g");
        var arcMids = [
          { mx: 740,  my: 625 },
          { mx: 1255, my: 635 },
          { mx: 1580, my: 530 },
          { mx: 1260, my: 220 },
          { mx: 1430, my: 185 },
          { mx: 1905, my: 485 }
        ];
        var hopArrows = [];
        for (var i = 0; i < steps.length - 1; i++) {
          var ax = steps[i].rx + steps[i].rw / 2, ay = steps[i].ry + steps[i].rh / 2;
          var bx = steps[i + 1].rx + steps[i + 1].rw / 2, by = steps[i + 1].ry + steps[i + 1].rh / 2;
          var arcNode = buildCasedTrajectoryArc(ax, ay, arcMids[i].mx, arcMids[i].my, bx, by, [0.5]);
          arcsLayer.appendChild(arcNode);
          hopArrows.push(arcNode);
        }

        /* Live Active Beach Region Illumination + Viewfinder Frame */
        var beachLitClipId = nextClipId("seqLitClip");
        var beachLitClipRect = svgEl("rect", { x: steps[0].rx, y: steps[0].ry, width: steps[0].rw, height: steps[0].rh, rx: 8 });
        defs.appendChild(svgEl("clipPath", { id: beachLitClipId }, [beachLitClipRect]));

        var activeFrameRect = svgEl("rect", {
          x: steps[0].rx, y: steps[0].ry, width: steps[0].rw, height: steps[0].rh, rx: 8,
          fill: "none", stroke: "#38bdf8", "stroke-width": 4.5
        });
        var activeCorners = svgEl("path", {
          d: cornerBracketsPath(steps[0].rx - 3, steps[0].ry - 3, steps[0].rw + 6, steps[0].rh + 6, 26),
          fill: "none", stroke: "#ffffff", "stroke-width": 6, "stroke-linecap": "round"
        });
        var activeSubBeachRect = svgEl("rect", {
          x: 1500, y: 455, width: 176, height: 132, rx: 6,
          fill: "rgba(245, 158, 11, 0.16)", stroke: "#fbbf24", "stroke-width": 4, "stroke-dasharray": "9 6",
          opacity: "0"
        });
        var activeRegionGroup = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          svgEl("image", {
            href: beachSrc,
            x: 0, y: 0, width: 2048, height: 834,
            "clip-path": "url(#" + beachLitClipId + ")"
          }),
          activeFrameRect,
          activeCorners,
          activeSubBeachRect
        ]);

        /* Frustum Projection Lines from Active Beach Region to Floating Scanner Card */
        var frustLine1 = svgEl("line", { stroke: "#38bdf8", "stroke-width": 3.2, "stroke-dasharray": "8 6", opacity: "0.85" });
        var frustLine2 = svgEl("line", { stroke: "#38bdf8", "stroke-width": 3.2, "stroke-dasharray": "8 6", opacity: "0.85" });
        var frustGroup = svgEl("g", { class: "svg-fade", opacity: "0" }, [frustLine1, frustLine2]);

        /* Floating Rectangular Zoomed Region Scanner Card (at 0,0, translated via transform!) */
        var vpClipId = nextClipId("seqVpClip");
        defs.appendChild(svgEl("clipPath", { id: vpClipId }, [
          svgEl("rect", { x: 0, y: hdrH, width: vw, height: vh })
        ]));
        var scanGradId = nextClipId("seqScanGrad");
        defs.appendChild(svgEl("linearGradient", { id: scanGradId, x1: "0", y1: "0", x2: "0", y2: "1" }, [
          svgEl("stop", { offset: "0%", "stop-color": "#38bdf8", "stop-opacity": "0" }),
          svgEl("stop", { offset: "100%", "stop-color": "#38bdf8", "stop-opacity": "0.38" })
        ]));

        var vpZoomImg = svgEl("image", {
          href: beachSrc,
          x: 0, y: hdrH, width: 2048, height: 834
        });
        var vpSubBox = svgEl("g", { opacity: "0" }, [
          svgEl("rect", {
            x: 0, y: 0, width: 80, height: 60, rx: 5,
            fill: "rgba(245, 158, 11, 0.18)", stroke: "#fbbf24", "stroke-width": 4, "stroke-dasharray": "8 5"
          }),
          svgEl("rect", { x: 0, y: -36, width: 158, height: 34, rx: 7, fill: "#b45309" }),
          svgEl("text", {
            x: 79, y: -12, "text-anchor": "middle", "font-size": "20", "font-weight": "800",
            fill: "#ffffff", "font-family": "system-ui, sans-serif"
          }, ["Sub-region ?"])
        ]);
        var vpScanBeam = svgEl("g", { opacity: "0" }, [
          svgEl("rect", { x: 0, y: -32, width: vw, height: 32, fill: "url(#" + scanGradId + ")" }),
          svgEl("line", { x1: 0, y1: 0, x2: vw, y2: 0, stroke: "#38bdf8", "stroke-width": 4.5 })
        ]);
        var vpCardBorder = svgEl("rect", {
          x: 0, y: 0, width: vw, height: totalCardH, rx: 12,
          fill: "none", stroke: "#38bdf8", "stroke-width": 4
        });
        var vpHdrText = svgEl("text", {
          x: vw / 2, y: 29, "text-anchor": "middle", "font-size": "22.5", "font-weight": "800", fill: "#e0f2fe",
          "font-family": "system-ui, sans-serif"
        }, [steps[0].hdr]);
        var vpFtrBg = svgEl("rect", {
          x: 0, y: hdrH + vh, width: vw, height: ftrH, rx: 0,
          fill: "#0f172a"
        });
        var vpFtrText = svgEl("text", {
          x: vw / 2, y: hdrH + vh + 31, "text-anchor": "middle",
          "font-size": "22.5", "font-weight": "800", fill: "#fda4af",
          "font-family": "system-ui, sans-serif"
        }, ["Scanning region..."]);

        var scannerCard = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          svgEl("rect", { x: 4, y: 7, width: vw, height: totalCardH, rx: 12, fill: "rgba(15, 23, 42, 0.45)" }),
          svgEl("rect", { x: 0, y: 0, width: vw, height: totalCardH, rx: 12, fill: "#0f172a" }),
          svgEl("g", { "clip-path": "url(#" + vpClipId + ")" }, [vpZoomImg, vpSubBox, vpScanBeam]),
          svgEl("line", { x1: 0, y1: hdrH, x2: vw, y2: hdrH, stroke: "#334155", "stroke-width": 2 }),
          vpFtrBg,
          svgEl("line", { x1: 0, y1: hdrH + vh, x2: vw, y2: hdrH + vh, stroke: "#334155", "stroke-width": 2 }),
          vpHdrText,
          vpFtrText,
          vpCardBorder
        ]);

        function syncSeqGeometry(rx, ry, rw, rh, vx, vy) {
          beachLitClipRect.setAttribute("x", rx.toFixed(1));
          beachLitClipRect.setAttribute("y", ry.toFixed(1));
          beachLitClipRect.setAttribute("width", rw.toFixed(1));
          beachLitClipRect.setAttribute("height", rh.toFixed(1));

          activeFrameRect.setAttribute("x", rx.toFixed(1));
          activeFrameRect.setAttribute("y", ry.toFixed(1));
          activeFrameRect.setAttribute("width", rw.toFixed(1));
          activeFrameRect.setAttribute("height", rh.toFixed(1));
          activeCorners.setAttribute("d", cornerBracketsPath(rx - 3, ry - 3, rw + 6, rh + 6, 24));

          scannerCard.setAttribute("transform", "translate(" + vx.toFixed(1) + "," + vy.toFixed(1) + ")");
          var scale = vw / rw;
          vpZoomImg.setAttribute("x", (-rx * scale).toFixed(1));
          vpZoomImg.setAttribute("y", (hdrH - ry * scale).toFixed(1));
          vpZoomImg.setAttribute("width", (2048 * scale).toFixed(1));
          vpZoomImg.setAttribute("height", (834 * scale).toFixed(1));

          var pts = computeFrustumEndpoints(rx, ry, rw, rh, vx, vy, vw, totalCardH);
          frustLine1.setAttribute("x1", pts[0].x1.toFixed(1));
          frustLine1.setAttribute("y1", pts[0].y1.toFixed(1));
          frustLine1.setAttribute("x2", pts[0].x2.toFixed(1));
          frustLine1.setAttribute("y2", pts[0].y2.toFixed(1));
          frustLine2.setAttribute("x1", pts[1].x1.toFixed(1));
          frustLine2.setAttribute("y1", pts[1].y1.toFixed(1));
          frustLine2.setAttribute("x2", pts[1].x2.toFixed(1));
          frustLine2.setAttribute("y2", pts[1].y2.toFixed(1));
        }

        function playCardScan(stepObj, scanDurMs) {
          vpHdrText.textContent = stepObj.hdr;
          vpCardBorder.setAttribute("stroke", "#38bdf8");
          vpFtrText.setAttribute("fill", "#bae6fd");
          vpFtrText.textContent = "Scanning region...";
          vpSubBox.setAttribute("opacity", "0");
          activeSubBeachRect.setAttribute("opacity", "0");
          vpScanBeam.setAttribute("opacity", "1");

          runRafTween(scanDurMs, function (u) {
            var yScan = hdrH + u * vh;
            vpScanBeam.setAttribute("transform", "translate(0," + yScan.toFixed(1) + ")");
          }, function () {
            vpScanBeam.setAttribute("opacity", "0");
            if (stepObj.status === "warn" && stepObj.subBox) {
              var sc = vw / stepObj.rw;
              var sx = (stepObj.subBox.x - stepObj.rx) * sc;
              var sy = hdrH + (stepObj.subBox.y - stepObj.ry) * sc;
              var sw = stepObj.subBox.w * sc;
              var sh = stepObj.subBox.h * sc;
              vpSubBox.children[0].setAttribute("x", sx.toFixed(1));
              vpSubBox.children[0].setAttribute("y", sy.toFixed(1));
              vpSubBox.children[0].setAttribute("width", sw.toFixed(1));
              vpSubBox.children[0].setAttribute("height", sh.toFixed(1));
              vpSubBox.children[1].setAttribute("x", sx.toFixed(1));
              vpSubBox.children[1].setAttribute("y", (sy - 36).toFixed(1));
              vpSubBox.children[2].setAttribute("x", (sx + 79).toFixed(1));
              vpSubBox.children[2].setAttribute("y", (sy - 12).toFixed(1));
              vpSubBox.setAttribute("opacity", "1");
              activeSubBeachRect.setAttribute("opacity", "1");
              vpCardBorder.setAttribute("stroke", "#f59e0b");
              vpFtrText.setAttribute("fill", "#fde68a");
            } else {
              vpCardBorder.setAttribute("stroke", "#fb7185");
              vpFtrText.setAttribute("fill", "#fda4af");
            }
            vpFtrText.textContent = stepObj.doneMsg;
          });
        }

        /* Top-Left Live Turn Counter Pill (Larger Text, Matching Tab 1 Scale) */
        var hudText = svgEl("text", {
          x: 48, y: 51, "font-size": "24", "font-weight": "800", fill: "#f8fafc",
          "font-family": "system-ui, -apple-system, sans-serif"
        }, ["Sequential Search  ·  Starting..."]);
        var hudPill = svgEl("g", null, [
          svgEl("rect", { x: 24, y: 15, width: 475, height: 54, rx: 11, fill: "rgba(15, 23, 42, 0.9)", stroke: "#38bdf8", "stroke-width": 2.8 }),
          hudText
        ]);

        syncSeqGeometry(steps[0].rx, steps[0].ry, steps[0].rw, steps[0].rh, steps[0].vx, steps[0].vy);
        teaserSvg.replaceChildren(defs, footprintsLayer, arcsLayer, activeRegionGroup, frustGroup, scannerCard, hudPill);

        /* Top Diagram Strip (Option 2: 4-VLM Causal Flow with 2-Line Scan & Think / → Action) */
        var pb0 = svgEl("g", null, [
          drawImageBlock(pDefs, 32, 36, "top"),
          drawArrowH(108, 59, 132, "#64748b", false),
          drawVLMBlock(134, 34, "Turn 1", "Think", "#334155", false, false, "→ Crop R1", "#0284c7")
        ]);
        var pb1 = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          drawArrowH(202, 59, 226, "#0284c7", false),
          drawParadigmCrop(pDefs, 228, 35, 48, steps[0].cropThumb, "#0284c7", "R1"),
          drawArrowH(280, 59, 304, "#0284c7", false),
          drawVLMBlock(306, 34, "Turn 2", "Scan R1 & Think", "#334155", false, false, "→ Crop R2", "#0284c7")
        ]);
        var pb2 = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          drawArrowH(374, 59, 398, "#0284c7", false),
          drawParadigmCrop(pDefs, 400, 35, 48, steps[1].cropThumb, "#0284c7", "R2"),
          drawArrowH(452, 59, 476, "#0284c7", false),
          drawVLMBlock(478, 34, "Turn 3", "Scan R2 & Think", "#334155", false, false, "→ Zoom?", "#d97706")
        ]);
        var pb3 = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          drawArrowH(546, 59, 574, "#d97706", false),
          drawParadigmCrop(pDefs, 576, 35, 48, steps[2].cropThumb, "#d97706", "Sub-crop")
        ]);
        var pbDots = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          drawArrowH(628, 59, 658, "#0284c7", true),
          svgEl("rect", { x: 662, y: 43, width: 52, height: 32, rx: 7, fill: "#e0f2fe", stroke: "#0284c7", "stroke-width": 1.6, "stroke-dasharray": "4 3" }),
          svgEl("text", { x: 688, y: 65, "text-anchor": "middle", "font-size": "16", "font-weight": "900", fill: "#0369a1" }, ["· · ·"]),
          svgEl("text", { x: 688, y: 99, "text-anchor": "middle", "font-size": "12", "font-weight": "700", fill: "#0284c7", "font-family": "system-ui, sans-serif" }, ["R4–R6"]),
          drawArrowH(718, 59, 748, "#0284c7", true)
        ]);
        var pb4 = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          drawParadigmCrop(pDefs, 752, 35, 48, steps[6].cropThumb, "#0284c7", "RT"),
          drawArrowH(804, 59, 828, "#0284c7", false),
          drawVLMBlock(830, 34, "Turn T", "Scan RT & Think", "#334155", true, false, "→ Answer", "#15803d"),
          drawArrowH(898, 59, 920, "#e11d48", false),
          drawAnswerBlock(924, 33, 204, "Missed Target ✕", "5.1s–10.2s · 1 Region / Turn", false)
        ]);
        paradigmSvg.replaceChildren(pDefs, pb0, pb1, pb2, pb3, pbDots, pb4);

        function transitionToStep(fromIdx, toIdx, glideMs, scanMs) {
          var a = steps[fromIdx], b = steps[toIdx];
          footprints[fromIdx].setAttribute("opacity", "1");
          hopArrows[fromIdx].setAttribute("opacity", "1");
          vpSubBox.setAttribute("opacity", "0");
          activeSubBeachRect.setAttribute("opacity", "0");
          vpCardBorder.setAttribute("stroke", "#38bdf8");
          vpHdrText.textContent = b.hdr;
          vpFtrText.setAttribute("fill", "#bae6fd");
          vpFtrText.textContent = toIdx === 3 ? "Zooming sub-region..." : "Moving to next area...";

          runRafTween(glideMs, function (u) {
            var e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
            syncSeqGeometry(
              a.rx + (b.rx - a.rx) * e,
              a.ry + (b.ry - a.ry) * e,
              a.rw + (b.rw - a.rw) * e,
              a.rh + (b.rh - a.rh) * e,
              a.vx + (b.vx - a.vx) * e,
              a.vy + (b.vy - a.vy) * e
            );
          }, function () {
            playCardScan(b, scanMs);
          });
        }

        /* Turn 1: Crop & scan Region 1 */
        scheduleStage(function () {
          beachImg.classList.add("search-active");
          activeRegionGroup.setAttribute("opacity", "1");
          frustGroup.setAttribute("opacity", "1");
          scannerCard.setAttribute("opacity", "1");
          pb1.setAttribute("opacity", "1");
          hudText.textContent = "Sequential Search  ·  Turn 1 (1.3s)";
          playCardScan(steps[0], 1450);
        }, 1000);

        /* Turn 2: Glide to Region 2 & scan */
        scheduleStage(function () {
          pb2.setAttribute("opacity", "1");
          hudText.textContent = "Sequential Search  ·  Turn 2 (2.8s)";
          transitionToStep(0, 1, 1200, 1350);
        }, 4200);

        /* Turn 3: Glide to Coarse Region 3 & spot candidate sub-region */
        scheduleStage(function () {
          pb3.setAttribute("opacity", "1");
          hudText.textContent = "Sequential Search  ·  Turn 3 (4.4s)";
          transitionToStep(1, 2, 1250, 1400);
        }, 8600);

        /* Turn 4: Zoom 2x closer into Sub-Region inside Region 3! */
        scheduleStage(function () {
          pbDots.setAttribute("opacity", "1");
          hudText.textContent = "Sequential Search  ·  Turn 4 (6.0s)";
          transitionToStep(2, 3, 1200, 1350);
        }, 13400);

        /* Turns 5 & 6: Keep searching other regions */
        scheduleStage(function () {
          hudText.textContent = "Sequential Search  ·  Turn 5 (7.3s)";
          transitionToStep(3, 4, 1000, 1100);
        }, 17900);

        scheduleStage(function () {
          hudText.textContent = "Sequential Search  ·  Turn 6 (8.5s)";
          transitionToStep(4, 5, 950, 1100);
        }, 21400);

        /* Turn T: Stalls in bottom-right Region T, Then Fade In Full Insight Sentence */
        scheduleStage(function () {
          pb4.setAttribute("opacity", "1");
          hudText.textContent = "✕ Stalled at Turn T (9.8s)";
          transitionToStep(5, 6, 1050, 1250);
        }, 24800);

        scheduleStage(function () {
          revealInsightSentence();
        }, 27400);
      }

      /* ---------------- TAB 2: OUR METHOD (PROPOSE 5 LOCAL REGIONS -> PARALLEL SCAN & IN-REGION DETECT -> AGGREGATE) ---------------- */
      function buildCanvasStepChip(x, y, w, label) {
        var r = svgEl("rect", {
          x: x, y: y, width: w, height: 52, rx: 11,
          fill: "rgba(15, 23, 42, 0.9)", stroke: "#475569", "stroke-width": 2.6
        });
        var t = svgEl("text", {
          x: x + w / 2, y: y + 34, "text-anchor": "middle",
          "font-size": "23", "font-weight": "800", fill: "#94a3b8",
          "font-family": "system-ui, -apple-system, sans-serif"
        }, [label]);
        return { g: svgEl("g", null, [r, t]), r: r, t: t };
      }

      function setStepChipState(chip, mode) {
        if (mode === "active") {
          chip.r.setAttribute("fill", "#15803d");
          chip.r.setAttribute("stroke", "#86efac");
          chip.t.setAttribute("fill", "#ffffff");
        } else if (mode === "done") {
          chip.r.setAttribute("fill", "rgba(20, 83, 45, 0.9)");
          chip.r.setAttribute("stroke", "#22c55e");
          chip.t.setAttribute("fill", "#bbf7d0");
        }
      }

      function runTab2() {
        var defs = svgEl("defs");
        var pDefs = svgEl("defs");

        var vw = 324, vh = 204, hdrH = 40, ftrH = 44;
        var totalCardH = hdrH + vh + ftrH;
        var cardY = 74;

        /* 5 Non-overlapping 260x195 Local Crowd Regions on Beach (Waldo is OFF-CENTER inside R3!) */
        var regions = [
          {
            tag: "R1", rx: 400,  ry: 380, rw: 260, rh: 195, vx: 54,
            hit: false, thumb: "assets/supp/waldo_crop1.jpg"
          },
          {
            tag: "R2", rx: 840,  ry: 485, rw: 260, rh: 195, vx: 458,
            hit: false, thumb: "assets/supp/waldo_crop2.jpg"
          },
          {
            tag: "R3", rx: 1190, ry: 380, rw: 260, rh: 195, vx: 862,
            hit: true,  thumb: "assets/supp/waldo_crop3.jpg",
            detGlobal: { x: 1242, y: 424, w: 52, h: 90 }
          },
          {
            tag: "R4", rx: 1468, ry: 525, rw: 260, rh: 195, vx: 1266,
            hit: false, thumb: "assets/supp/waldo_crop4.jpg"
          },
          {
            tag: "R5", rx: 1758, ry: 515, rw: 260, rh: 195, vx: 1670,
            hit: false, thumb: "assets/supp/waldo_crop5.jpg"
          }
        ];

        /* Top Canvas 3-Step Indicator Bar (Larger Crisp Scale) */
        var chip1 = buildCanvasStepChip(24,  12, 516, "1. Propose Multiple Regions in Parallel");
        var chip2 = buildCanvasStepChip(556, 12, 228, "2. Inspect All");
        var chip3 = buildCanvasStepChip(800, 12, 348, "3. Aggregate Findings");
        var stepHud = svgEl("g", null, [chip1.g, chip2.g, chip3.g]);

        var parScanGradId = nextClipId("parScanGrad");
        defs.appendChild(svgEl("linearGradient", { id: parScanGradId, x1: "0", y1: "0", x2: "0", y2: "1" }, [
          svgEl("stop", { offset: "0%", "stop-color": "#4ade80", "stop-opacity": "0" }),
          svgEl("stop", { offset: "100%", "stop-color": "#4ade80", "stop-opacity": "0.42" })
        ]));

        /* Turn 1: 5 Simultaneous Illuminated Crowd Regions on Beach */
        var beachRegionsLayer = svgEl("g", { class: "svg-fade", opacity: "0" });
        var cardsLayer = svgEl("g", { class: "svg-fade", opacity: "0" });

        var regionObjs = regions.map(function (reg) {
          var litClipId = nextClipId("oursRegLit");
          defs.appendChild(svgEl("clipPath", { id: litClipId }, [
            svgEl("rect", { x: reg.rx, y: reg.ry, width: reg.rw, height: reg.rh, rx: 8 })
          ]));
          var bBoxRect = svgEl("rect", {
            x: reg.rx, y: reg.ry, width: reg.rw, height: reg.rh, rx: 8,
            fill: "none", stroke: "#4ade80", "stroke-width": 4
          });
          var bCorners = svgEl("path", {
            d: cornerBracketsPath(reg.rx - 2, reg.ry - 2, reg.rw + 4, reg.rh + 4, 22),
            fill: "none", stroke: "#ffffff", "stroke-width": 5.5, "stroke-linecap": "round"
          });
          var bTagRect = svgEl("rect", {
            x: reg.rx + 8, y: reg.ry + 8, width: 72, height: 36, rx: 7,
            fill: "#14532d", stroke: "#86efac", "stroke-width": 2.4
          });
          var bTagText = svgEl("text", {
            x: reg.rx + 44, y: reg.ry + 34, "text-anchor": "middle",
            "font-size": "22", "font-weight": "900", fill: "#ffffff",
            "font-family": "system-ui, sans-serif"
          }, [reg.tag]);

          var beachNode = svgEl("g", { class: "svg-fade" }, [
            svgEl("image", {
              href: beachSrc,
              x: 0, y: 0, width: 2048, height: 834,
              "clip-path": "url(#" + litClipId + ")"
            }),
            bBoxRect,
            bCorners,
            bTagRect,
            bTagText
          ]);
          beachRegionsLayer.appendChild(beachNode);

          /* Turn 2: Parallel Zoomed Region Card + Scan Sweep + In-Region Detection */
          var vpClipId = nextClipId("oursVpClip");
          defs.appendChild(svgEl("clipPath", { id: vpClipId }, [
            svgEl("rect", { x: reg.vx, y: cardY + hdrH, width: vw, height: vh })
          ]));
          var scale = vw / reg.rw;
          var zoomImg = svgEl("image", {
            href: beachSrc,
            x: (reg.vx - reg.rx * scale).toFixed(1),
            y: (cardY + hdrH - reg.ry * scale).toFixed(1),
            width: (2048 * scale).toFixed(1),
            height: (834 * scale).toFixed(1)
          });

          var scanBeam = svgEl("g", { opacity: "0" }, [
            svgEl("rect", { x: reg.vx, y: -28, width: vw, height: 28, fill: "url(#" + parScanGradId + ")" }),
            svgEl("line", { x1: reg.vx, y1: 0, x2: reg.vx + vw, y2: 0, stroke: "#4ade80", "stroke-width": 4.2 })
          ]);

          /* In-region local detection box (ONLY for R3, off-center on Waldo inside zoomed crowd!) */
          var inRegionDetGroup = svgEl("g", { class: "svg-fade", opacity: "0" });
          var detLocalBox = null;
          if (reg.hit && reg.detGlobal) {
            var dx = reg.vx + (reg.detGlobal.x - reg.rx) * scale;
            var dy = cardY + hdrH + (reg.detGlobal.y - reg.ry) * scale;
            var dw = reg.detGlobal.w * scale;
            var dh = reg.detGlobal.h * scale;
            detLocalBox = { x: dx, y: dy, w: dw, h: dh };
            inRegionDetGroup.appendChild(svgEl("rect", {
              x: dx.toFixed(1), y: dy.toFixed(1), width: dw.toFixed(1), height: dh.toFixed(1), rx: 5,
              fill: "rgba(34, 197, 94, 0.2)", stroke: "#fde047", "stroke-width": 5
            }));
            inRegionDetGroup.appendChild(svgEl("path", {
              d: cornerBracketsPath(dx - 2, dy - 2, dw + 4, dh + 4, 14),
              fill: "none", stroke: "#22c55e", "stroke-width": 4.5, "stroke-linecap": "round"
            }));
            inRegionDetGroup.appendChild(svgEl("rect", {
              x: (dx - 16).toFixed(1), y: (dy - 36).toFixed(1), width: 108, height: 32, rx: 7,
              fill: "#15803d", stroke: "#ffffff", "stroke-width": 2
            }));
            inRegionDetGroup.appendChild(svgEl("text", {
              x: (dx + 38).toFixed(1), y: (dy - 13).toFixed(1), "text-anchor": "middle",
              "font-size": "20.5", "font-weight": "900", fill: "#ffffff",
              "font-family": "system-ui, sans-serif"
            }, ["Waldo!"]));
          }

          var pts = computeFrustumEndpoints(reg.rx, reg.ry, reg.rw, reg.rh, reg.vx, cardY, vw, totalCardH);
          var frust1 = svgEl("line", {
            x1: pts[0].x1, y1: pts[0].y1, x2: pts[0].x2, y2: pts[0].y2,
            stroke: "#4ade80", "stroke-width": 2.8, "stroke-dasharray": "7 5", opacity: "0.75"
          });
          var frust2 = svgEl("line", {
            x1: pts[1].x1, y1: pts[1].y1, x2: pts[1].x2, y2: pts[1].y2,
            stroke: "#4ade80", "stroke-width": 2.8, "stroke-dasharray": "7 5", opacity: "0.75"
          });

          var cardBorder = svgEl("rect", {
            x: reg.vx, y: cardY, width: vw, height: totalCardH, rx: 11,
            fill: "none", stroke: "#38bdf8", "stroke-width": 3.8
          });
          var ftrText = svgEl("text", {
            x: reg.vx + vw / 2, y: cardY + hdrH + vh + 30, "text-anchor": "middle",
            "font-size": "22", "font-weight": "800", fill: "#bae6fd",
            "font-family": "system-ui, sans-serif"
          }, ["Inspecting region..."]);
          var cornerBadge = makeBadgeGlyph(reg.vx + vw - 22, cardY + 20, 17, reg.hit ? "hit" : "miss");
          cornerBadge.setAttribute("opacity", "0");

          var cardNode = svgEl("g", { class: "svg-fade" }, [
            frust1,
            frust2,
            svgEl("rect", { x: reg.vx + 3, y: cardY + 6, width: vw, height: totalCardH, rx: 11, fill: "rgba(15, 23, 42, 0.42)" }),
            svgEl("rect", { x: reg.vx, y: cardY, width: vw, height: totalCardH, rx: 11, fill: "#0f172a" }),
            svgEl("g", { "clip-path": "url(#" + vpClipId + ")" }, [zoomImg, inRegionDetGroup, scanBeam]),
            svgEl("line", { x1: reg.vx, y1: cardY + hdrH, x2: reg.vx + vw, y2: cardY + hdrH, stroke: "#334155", "stroke-width": 2 }),
            svgEl("line", { x1: reg.vx, y1: cardY + hdrH + vh, x2: reg.vx + vw, y2: cardY + hdrH + vh, stroke: "#334155", "stroke-width": 2 }),
            svgEl("text", {
              x: reg.vx + 16, y: cardY + 28,
              "font-size": "22.5", "font-weight": "800", fill: "#e2e8f0",
              "font-family": "system-ui, sans-serif"
            }, ["Inspect Region " + reg.tag.slice(1)]),
            ftrText,
            cardBorder,
            cornerBadge
          ]);
          cardsLayer.appendChild(cardNode);

          return {
            reg: reg,
            beachNode: beachNode,
            bBoxRect: bBoxRect,
            cardNode: cardNode,
            scanBeam: scanBeam,
            inRegionDetGroup: inRegionDetGroup,
            detLocalBox: detLocalBox,
            cardBorder: cardBorder,
            ftrText: ftrText,
            frust1: frust1,
            frust2: frust2,
            cornerBadge: cornerBadge
          };
        });

        /* Turn 3: Project Detected Local Box in Card 3 Back Down onto Global Beach! */
        var r3Obj = regionObjs[2];
        var dg = regions[2].detGlobal;
        var dl = r3Obj.detLocalBox;
        var finalLock = svgEl("g", { class: "svg-fade", opacity: "0" }, [
          svgEl("line", {
            x1: (dl.x + dl.w / 2).toFixed(1), y1: (dl.y + dl.h).toFixed(1),
            x2: (dg.x + dg.w / 2).toFixed(1), y2: dg.y.toFixed(1),
            stroke: "#fde047", "stroke-width": 4.5, "stroke-dasharray": "9 6"
          }),
          svgEl("rect", {
            x: dg.x, y: dg.y, width: dg.w, height: dg.h, rx: 6,
            fill: "rgba(34, 197, 94, 0.22)", stroke: "#fde047", "stroke-width": 5.5,
            class: "waldo-flash-box"
          }),
          svgEl("circle", {
            cx: dg.x + dg.w / 2, cy: dg.y + dg.h / 2, r: 58,
            fill: "none", stroke: "#fde047", "stroke-width": 6.5, "stroke-dasharray": "12 8",
            class: "waldo-beacon-ring"
          }),
          svgEl("rect", { x: 1108, y: 588, width: 384, height: 54, rx: 12, fill: "#0f172a", stroke: "#22c55e", "stroke-width": 3.8 }),
          svgEl("text", { x: 1300, y: 624, "text-anchor": "middle", "font-size": "26", "font-weight": "900", fill: "#4ade80", "font-family": "system-ui, sans-serif" }, ["✓ Waldo Localized · 2.8s"])
        ]);

        /* Top-Right Borderless Clickable Text to Open Clean Full Image */
        var fullImgTextBtn = svgEl("g", { class: "full-img-text-btn" }, [
          svgEl("rect", { x: 1815, y: 8, width: 215, height: 56, fill: "transparent" }),
          svgEl("text", {
            x: 2016, y: 45, "text-anchor": "end",
            "font-size": "24", "font-weight": "800", fill: "#ffffff",
            stroke: "rgba(15, 23, 42, 0.88)", "stroke-width": "6.5",
            "paint-order": "stroke", "stroke-linejoin": "round",
            "font-family": "system-ui, -apple-system, sans-serif"
          }, ["⤢ Full Image"])
        ]);
        fullImgTextBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          openLightbox(beachSrc, "2048 × 834 px · Target ~15 px tall (< 0.1% of image area)");
        });

        teaserSvg.replaceChildren(defs, beachRegionsLayer, cardsLayer, finalLock, stepHud, fullImgTextBtn);

        /* Synchronized Parallel Diagram Strip */
        var stage0 = svgEl("g", null, [
          drawImageBlock(pDefs, 98, 38, "top"),
          drawArrowH(174, 61, 204, "#16a34a", false),
          drawVLMBlock(206, 36, "Turn 1", "Propose", "#15803d", false, false)
        ]);
        var batchItems = [
          drawArrowH(272, 61, 306, "#16a34a", false),
          svgEl("rect", { x: 308, y: 16, width: 196, height: 90, rx: 9, fill: "#f0fdf4", stroke: "#16a34a", "stroke-width": 1.6, "stroke-dasharray": "5 3" }),
          svgEl("text", { x: 406, y: 123, "text-anchor": "middle", "font-size": "12.5", "font-weight": "800", fill: "#15803d", "font-family": "system-ui, sans-serif" }, ["Multiple Regions"])
        ];
        regions.forEach(function (reg, i) {
          var tx = 316 + i * 37;
          var cid = nextClipId("bMini");
          pDefs.appendChild(svgEl("clipPath", { id: cid }, [
            svgEl("rect", { x: tx + 2, y: 46, width: 29, height: 34, rx: 4 })
          ]));
          batchItems.push(svgEl("rect", { x: tx, y: 44, width: 33, height: 38, rx: 5, fill: "#ffffff", stroke: "#16a34a", "stroke-width": 1.8 }));
          batchItems.push(svgEl("image", { href: reg.thumb, x: tx + 2, y: 46, width: 29, height: 34, preserveAspectRatio: "xMidYMid slice", "clip-path": "url(#" + cid + ")" }));
          batchItems.push(svgEl("text", { x: tx + 16.5, y: 37, "text-anchor": "middle", "font-size": "11.5", "font-weight": "800", fill: "#15803d" }, [reg.tag]));
        });
        var stage1 = svgEl("g", { class: "svg-fade", opacity: "0" }, batchItems);

        var t2Items = [
          svgEl("text", { x: 536, y: 30, "text-anchor": "middle", "font-size": "12.5", "font-weight": "800", fill: "#15803d" }, ["Parallel"])
        ];
        [38, 50, 61, 73, 85].forEach(function (ly) {
          t2Items.push(drawArrowH(506, ly, 570, "#16a34a", false));
        });
        t2Items.push(drawVLMBlock(574, 36, "Turn 2", "Inspect", "#15803d", false, true));
        var stage2 = svgEl("g", { class: "svg-fade", opacity: "0" }, t2Items);

        var t2ResItems = [];
        var resStatuses = ["miss", "miss", "hit", "miss", "miss"];
        [34, 48, 61, 75, 89].forEach(function (ry, idx) {
          t2ResItems.push(svgEl("line", { x1: 646, y1: ry, x2: 682, y2: ry, stroke: resStatuses[idx] === "hit" ? "#16a34a" : "#94a3b8", "stroke-width": 2 }));
          t2ResItems.push(makeBadgeGlyph(690, ry, 7.5, resStatuses[idx]));
        });
        var stage2Res = svgEl("g", { class: "svg-fade", opacity: "0" }, t2ResItems);

        var t3Items = [];
        [34, 48, 61, 75, 89].forEach(function (ry, idx) {
          t3Items.push(svgEl("line", { x1: 699, y1: ry, x2: 740, y2: 61, stroke: idx === 2 ? "#16a34a" : "#60a5fa", "stroke-width": idx === 2 ? 2.4 : 1.6 }));
        });
        t3Items.push(drawVLMBlock(742, 36, "Turn 3", "Aggregate", "#15803d", false, false));
        t3Items.push(drawArrowH(808, 61, 830, "#16a34a", false));
        t3Items.push(drawAnswerBlock(832, 35, 228, "Waldo Localized! ✓", "Fixed 3 Turns · 2.8s · 3.6× Faster", true));
        var stage3 = svgEl("g", { class: "svg-fade", opacity: "0" }, t3Items);

        paradigmSvg.replaceChildren(pDefs, stage0, stage1, stage2, stage2Res, stage3);

        /* Step 1: Propose Multiple Local Regions in Parallel on the Beach */
        scheduleStage(function () {
          beachImg.classList.add("search-active");
          setStepChipState(chip1, "active");
          beachRegionsLayer.setAttribute("opacity", "1");
          stage1.setAttribute("opacity", "1");
        }, 1000);

        /* Step 2a: Open Zoomed Region Viewports for Parallel Inspection */
        scheduleStage(function () {
          setStepChipState(chip1, "done");
          setStepChipState(chip2, "active");
          cardsLayer.setAttribute("opacity", "1");
          stage2.setAttribute("opacity", "1");
        }, 4400);

        /* Step 2b: Sweep All Scanners Simultaneously at a Calm Digestible Speed! */
        scheduleStage(function () {
          regionObjs.forEach(function (ro) {
            ro.scanBeam.setAttribute("opacity", "1");
          });

          runRafTween(3000, function (u) {
            var yScan = cardY + hdrH + u * vh;
            regionObjs.forEach(function (ro) {
              ro.scanBeam.setAttribute("transform", "translate(0," + yScan.toFixed(1) + ")");
            });
          }, function () {
            stage2Res.setAttribute("opacity", "1");
            regionObjs.forEach(function (ro) {
              ro.scanBeam.setAttribute("opacity", "0");
              ro.cornerBadge.setAttribute("opacity", "1");
              if (ro.reg.hit) {
                ro.inRegionDetGroup.setAttribute("opacity", "1");
                ro.cardBorder.setAttribute("stroke", "#22c55e");
                ro.ftrText.setAttribute("fill", "#86efac");
                ro.ftrText.textContent = "✓ Waldo found!";
              } else {
                ro.cardBorder.setAttribute("stroke", "#fb7185");
                ro.bBoxRect.setAttribute("stroke", "#fb7185");
                ro.frust1.setAttribute("stroke", "#fb7185");
                ro.frust2.setAttribute("stroke", "#fb7185");
                ro.ftrText.setAttribute("fill", "#fda4af");
                ro.ftrText.textContent = "Not found ✕";
              }
            });
          });
        }, 5700);

        /* Step 3: Aggregate -> Dim Empty Regions & Project R3 Local Detection Back to Global Beach */
        scheduleStage(function () {
          setStepChipState(chip2, "done");
          setStepChipState(chip3, "active");
          regionObjs.forEach(function (ro) {
            if (!ro.reg.hit) {
              ro.cardNode.setAttribute("opacity", "0.24");
              ro.beachNode.setAttribute("opacity", "0.28");
            }
          });
          finalLock.setAttribute("opacity", "1");
          stage3.setAttribute("opacity", "1");
        }, 11800);

        /* Step 4: Fade In Full Insight Sentence as Final Beat */
        scheduleStage(function () {
          revealInsightSentence();
        }, 12800);
      }

      /* ---------------- GAME TAB ("FIND HIM YOURSELF") ---------------- */
      var challengeMode = false;
      var challengeFound = false;
      var challengeClockStarted = false;
      var challengeStartMs = 0;
      var challengeTimerIv = null;
      var challengeMisses = 0;
      var challengeSvgLayer = null;
      var gameTabBtn = document.getElementById("ptab-game");
      var challengeOverlay = document.getElementById("challenge-start-overlay");
      var challengeStartBtn = document.getElementById("challenge-start-btn");
      var stageCornerActions = document.getElementById("stage-corner-actions");
      var challengeRetryBtn = document.getElementById("challenge-retry-btn");
      var challengeExitBtn = document.getElementById("challenge-exit-btn");

      function stopChallengeClock() {
        if (challengeTimerIv) {
          clearInterval(challengeTimerIv);
          challengeTimerIv = null;
        }
      }

      function renderGameHeadline(stateTitle, isWin) {
        headlineBarEl.className = isWin ? "teaser-headline-bar theme-ours" : "teaser-headline-bar theme-game";
        gameTitleHudEl = el("h3", { className: "th-title", textContent: stateTitle });
        headlineMainEl.replaceChildren(gameTitleHudEl);

        gameTimeHudEl = el("span", { className: "ghud-pill ghud-time", textContent: "⏱ 0.0s" });
        gameMissHudEl = el("span", { className: "ghud-pill", textContent: "Misses: 0" });
        headlineActionsEl.replaceChildren(
          el("div", { className: "game-hud-pills" }, [
            gameTimeHudEl,
            gameMissHudEl,
            el("span", { className: "ghud-pill ghud-vlm", textContent: "Our Model: 2.8s" })
          ])
        );
      }

      function beginChallengeRound() {
        if (!challengeMode || challengeClockStarted) return;
        challengeClockStarted = true;
        challengeStartMs = Date.now();
        beachImg.classList.remove("game-preblur");
        teaserStage.classList.remove("challenge-prestart");
        teaserStage.classList.add("challenge-mode");
        if (challengeOverlay) challengeOverlay.classList.add("is-hidden");
        challengeTimerIv = setInterval(function () {
          if (!challengeMode || challengeFound) return;
          var sec = ((Date.now() - challengeStartMs) / 1000).toFixed(1) + "s";
          if (gameTimeHudEl) gameTimeHudEl.textContent = "⏱ " + sec;
        }, 100);
      }

      function scrollTeaserCardIntoView() {
        var card = document.querySelector(".teaser-card");
        if (!card) return;
        requestAnimationFrame(function () {
          var navEl = document.getElementById("section-nav-wrap");
          var navH = navEl ? navEl.getBoundingClientRect().height : 48;
          var rect = card.getBoundingClientRect();
          var vh = window.innerHeight;
          var availH = vh - navH;
          var desiredTop = (rect.height + 16 <= availH)
            ? (navH + 8)
            : Math.max(navH - 42, vh - rect.height - 8);
          if (rect.bottom > vh - 6 || rect.top < navH - 46) {
            var delta = rect.top - desiredTop;
            if (Math.abs(delta) > 6) {
              var cur = card.parentElement;
              var customScroller = null;
              while (cur && cur !== document.body && cur !== document.documentElement) {
                var st = window.getComputedStyle(cur);
                if ((st.overflowY === "auto" || st.overflowY === "scroll") && cur.scrollHeight > cur.clientHeight) {
                  customScroller = cur;
                  break;
                }
                cur = cur.parentElement;
              }
              if (customScroller) {
                customScroller.scrollBy({ top: delta, behavior: "smooth" });
              } else {
                window.scrollBy({ top: delta, behavior: "smooth" });
              }
            }
          }
        });
      }

      function exitChallengeToTab(startIdx) {
        stopChallengeClock();
        challengeMode = false;
        challengeFound = false;
        challengeClockStarted = false;
        beachImg.classList.remove("game-preblur");
        teaserStage.classList.remove("challenge-mode", "challenge-prestart");
        if (challengeOverlay) challengeOverlay.classList.add("is-hidden");
        if (stageCornerActions) stageCornerActions.classList.add("is-hidden");
        if (gameTabBtn) gameTabBtn.classList.remove("active");
        if (paradigmWrap) paradigmWrap.classList.remove("is-hidden");
        switchToTab(typeof startIdx === "number" ? startIdx : 0, true);
      }

      function enterChallengeMode() {
        clearStageTimers();
        timelineState = "playing";
        stopChallengeClock();
        challengeMode = true;
        challengeFound = false;
        challengeClockStarted = false;
        challengeMisses = 0;

        beachImg.classList.remove("search-active");
        beachImg.classList.add("game-preblur");
        teaserStage.classList.remove("challenge-mode");
        teaserStage.classList.add("challenge-prestart");

        ptabBtns.forEach(function (b) { b.className = "paradigm-tab"; });
        if (gameTabBtn) gameTabBtn.className = "paradigm-tab paradigm-tab-game active";

        if (challengeOverlay) challengeOverlay.classList.remove("is-hidden");
        if (challengeRetryBtn) challengeRetryBtn.classList.add("is-hidden");
        if (stageCornerActions) {
          stageCornerActions.classList.remove("is-hidden");
          stageCornerActions.replaceChildren(challengeRetryBtn, challengeExitBtn);
        }
        if (paradigmWrap) paradigmWrap.classList.add("is-hidden");

        var cDefs = svgEl("defs");
        challengeSvgLayer = svgEl("g");
        teaserSvg.replaceChildren(cDefs, challengeSvgLayer);
        teaserSvg._cDefs = cDefs;

        renderGameHeadline("Can you find Waldo here?", false);
      }

      var DISTRACTOR_SPOTS = [
        { x1: 895, y1: 535, x2: 1025, y2: 618, msg: "Striped beach towel — classic false alarm!" },
        { x1: 480, y1: 385, x2: 570,  y2: 500, msg: "Red beach robe — Qwen3-VL fell for that one too!" },
        { x1: 1530, y1: 470, x2: 1630, y2: 570, msg: "Wenda look-alike! GPT-5.5 guessed right here too." },
        { x1: 1070, y1: 465, x2: 1150, y2: 580, msg: "Red-and-white swimmer (no hat — Gemini 3.1 Pro guessed here)!" },
        { x1: 1450, y1: 635, x2: 1600, y2: 740, msg: "Striped swim shorts — right colors, wrong person!" },
        { x1: 1855, y1: 575, x2: 1960, y2: 715, msg: "Striped shirt on the right — keep scanning!" }
      ];

      function handleChallengeClick(e) {
        if (!challengeClockStarted || challengeFound) return;
        var rect = teaserStage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        var sx = ((e.clientX - rect.left) / rect.width) * 2048;
        var sy = ((e.clientY - rect.top) / rect.height) * 834;

        if (sx >= 1205 && sx <= 1330 && sy >= 405 && sy <= 540) {
          challengeFound = true;
          stopChallengeClock();
          var finalSecNum = Math.max(0.1, (Date.now() - challengeStartMs) / 1000);
          var finalSec = finalSecNum.toFixed(1) + "s";
          beachImg.classList.add("search-active");
          teaserStage.classList.remove("challenge-mode");
          if (challengeRetryBtn) challengeRetryBtn.classList.remove("is-hidden");

          var winSpotClip = nextClipId("winSpot");
          teaserSvg._cDefs.appendChild(svgEl("clipPath", { id: winSpotClip }, [
            svgEl("circle", { cx: 1267, cy: 473, r: 54 })
          ]));
          challengeSvgLayer.appendChild(svgEl("image", {
            href: beachSrc,
            x: 0, y: 0, width: 2048, height: 834,
            "clip-path": "url(#" + winSpotClip + ")"
          }));
          var winLoupe = buildCircularLoupe(teaserSvg._cDefs, {
            cx: 1267, cy: 190, r: 88,
            tx: 1267, ty: 425,
            color: "#22c55e", status: "hit", badgeR: 25,
            crop: "assets/supp/waldo_crop3.jpg",
            label: "You Found Waldo! (" + finalSec + ")", labelW: 310, fontSize: 20,
            initialOpacity: "1"
          });
          challengeSvgLayer.appendChild(svgEl("circle", {
            cx: 1267, cy: 473, r: 58,
            fill: "none", stroke: "#fde047", "stroke-width": 7, "stroke-dasharray": "12 8", class: "waldo-beacon-ring"
          }));
          challengeSvgLayer.appendChild(winLoupe.g);

          var winTitle = "🎉 Found Waldo in " + finalSec + "!";
          renderGameHeadline(winTitle, true);
          if (gameTimeHudEl) gameTimeHudEl.textContent = "⏱ " + finalSec;
          if (gameMissHudEl) gameMissHudEl.textContent = "Misses: " + challengeMisses;
          return;
        }

        challengeMisses += 1;
        challengeSvgLayer.appendChild(svgEl("circle", {
          cx: sx.toFixed(1), cy: sy.toFixed(1), r: 22,
          fill: "rgba(225,29,72,0.24)", stroke: "#ffffff", "stroke-width": 3.5
        }));
        challengeSvgLayer.appendChild(makeBadgeGlyph(sx, sy, 18, "miss"));

        var note = "Miss #" + challengeMisses + " — try again!";
        for (var i = 0; i < DISTRACTOR_SPOTS.length; i++) {
          var d = DISTRACTOR_SPOTS[i];
          if (sx >= d.x1 && sx <= d.x2 && sy >= d.y1 && sy <= d.y2) {
            note = "✕ " + d.msg;
            break;
          }
        }
        if (challengeMisses >= 3 && note.indexOf("Miss #") === 0) {
          note = "Hint: check slightly right of center, mid-crowd!";
        }
        if (gameTitleHudEl) gameTitleHudEl.textContent = note;
        if (gameMissHudEl) gameMissHudEl.textContent = "Misses: " + challengeMisses;
      }

      function switchToTab(idx, shouldScroll) {
        if (challengeMode) {
          stopChallengeClock();
          challengeMode = false;
          challengeFound = false;
          challengeClockStarted = false;
          beachImg.classList.remove("game-preblur");
          teaserStage.classList.remove("challenge-mode", "challenge-prestart");
          if (challengeOverlay) challengeOverlay.classList.add("is-hidden");
          if (stageCornerActions) stageCornerActions.classList.add("is-hidden");
          if (gameTabBtn) gameTabBtn.classList.remove("active");
          if (paradigmWrap) paradigmWrap.classList.remove("is-hidden");
        }
        clearStageTimers();
        beachImg.classList.remove("search-active");
        currentPtab = idx;
        syncTabButtons();
        setParadigmHeader(idx);
        if (idx === 0) runTab0();
        else if (idx === 1) runTab1();
        else runTab2();
        startTimeline();
        if (shouldScroll) scrollTeaserCardIntoView();
      }

      if (gameTabBtn) {
        gameTabBtn.addEventListener("click", function () {
          enterChallengeMode();
        });
      }

      if (challengeStartBtn) {
        challengeStartBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          beginChallengeRound();
        });
      }

      if (challengeOverlay) {
        challengeOverlay.addEventListener("click", function (e) {
          e.stopPropagation();
        });
      }

      if (challengeRetryBtn) {
        challengeRetryBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          enterChallengeMode();
          beginChallengeRound();
        });
      }

      if (challengeExitBtn) {
        challengeExitBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          exitChallengeToTab(0);
        });
      }

      ptabBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var idx = parseInt(btn.getAttribute("data-ptab"), 10);
          switchToTab(idx, true);
        });
      });

      teaserStage.addEventListener("click", function (e) {
        if (challengeMode) handleChallengeClick(e);
      });

      /* Default to Spoiler-Free "Find Him Yourself" Tab on Load! */
      enterChallengeMode();

      /* =====================================================================
         2. FRAMEWORK OVERVIEW INTERACTIVE TURN SELECTOR
         ===================================================================== */
      var TURN_EXPLANATIONS = {
        all: {
          badge: "All 3 Turns",
          title: "Propose → Parallel Inspect → Aggregate",
          desc: "Prepended once in Turn 1, the four learnable prefix tokens remain anchored at the front of the shared Turn-1 KV-cache (marked by the matching blue tip in Turns 2 and 3) across all three stages."
        },
        "1": {
          badge: "Turn 1 · Propose",
          title: "Global Plan & Python Cropping",
          desc: "Given the global image and user query, the frozen VLM outputs a search rationale (outlining regional sub-tasks) and an executable Python script specifying multi-scale boxes or grids on the native image. The four learnable prefix tokens prepended here stay anchored at the front of Turn 1's cached states (marked by the matching blue tip in Turns 2 and 3)."
        },
        "2": {
          badge: "Turn 2 · Inspect (Parallel Batch)",
          title: "Isolated High-Resolution Verification",
          desc: "Each extracted high-resolution crop runs in its own parallel branch while reusing Turn 1's shared KV-cache — the blue tip on its left edge marks the learnable prefix tokens still anchored at the front — preventing cross-patch interference while decoding a concise regional finding."
        },
        "3": {
          badge: "Turn 3 · Aggregate",
          title: "Zero-Recompute Synthesis",
          desc: "Concatenating Turn 1's shared cache (with the blue tip indicating the retained learnable prefix tokens at the front) with every parallel Turn 2 branch cache without re-encoding prior turns, the VLM filters look-alike distractors, reconciles tile borders, and produces the final answer."
        }
      };

      var tokButtons = Array.prototype.slice.call(document.querySelectorAll("[data-turn-filter]"));
      var tokRows = Array.prototype.slice.call(document.querySelectorAll("[data-turn-row]"));
      var turnDetailFooter = document.getElementById("turn-detail-footer");
      var frameworkTokenBox = document.getElementById("framework-token-box");
      var methodAutoplayBtn = document.getElementById("method-autoplay-btn");

      var METHOD_TURNS = ["1", "2", "3"];
      var METHOD_TURN_MS = 6500;
      var currentMethodTurn = "1";
      var methodAutoplay = true;
      var methodRunning = false;
      var methodRafId = 0;
      var methodLastNow = 0;
      var methodElapsedMs = 0;

      var methodProgRects = {};
      tokButtons.forEach(function (btn) {
        var tk = btn.getAttribute("data-turn-filter");
        var r = svgEl("rect", { x: 0, y: 0, width: 0, height: 3, fill: "#93c5fd" });
        var s = svgEl("svg", { class: "ptab-prog-svg", viewBox: "0 0 1000 3", preserveAspectRatio: "none", "aria-hidden": "true" }, [r]);
        btn.appendChild(el("span", { className: "turn-btn-prog" }, [s]));
        methodProgRects[tk] = r;
      });

      function syncMethodAutoplayUI() {
        if (!methodAutoplayBtn) return;
        methodAutoplayBtn.textContent = methodAutoplay ? "Autoplay: On" : "Autoplay: Off";
        methodAutoplayBtn.className = methodAutoplay ? "ctrl-btn-sm ctrl-btn-green" : "ctrl-btn-sm";
        methodAutoplayBtn.setAttribute("aria-pressed", methodAutoplay ? "true" : "false");
      }

      function clearMethodProgBars() {
        METHOD_TURNS.forEach(function (tk) {
          if (methodProgRects[tk]) methodProgRects[tk].setAttribute("width", "0");
        });
      }

      function stopMethodRaf() {
        if (methodRafId) {
          cancelAnimationFrame(methodRafId);
          methodRafId = 0;
        }
        methodRunning = false;
      }

      function renderFrameworkTurn(target) {
        tokButtons.forEach(function (b) {
          b.classList.toggle("active", b.getAttribute("data-turn-filter") === target);
        });
        tokRows.forEach(function (row) {
          var r = row.getAttribute("data-turn-row");
          row.classList.toggle("dimmed", r !== target);
          row.classList.toggle("highlighted", r === target);
        });
        var info = TURN_EXPLANATIONS[target] || TURN_EXPLANATIONS["1"];
        turnDetailFooter.replaceChildren(
          el("div", { className: "turn-detail-top" }, [
            el("span", { className: "turn-detail-badge", textContent: info.badge }),
            el("span", { className: "turn-detail-title", textContent: info.title })
          ]),
          el("div", { className: "turn-detail-desc", textContent: info.desc })
        );
      }

      function tickMethodTimeline(now) {
        if (!methodAutoplay || !methodRunning) {
          methodRafId = 0;
          return;
        }
        var dt = methodLastNow ? Math.min(100, Math.max(0, now - methodLastNow)) : 16;
        methodLastNow = now;
        methodElapsedMs += dt;

        var frac = Math.min(1, Math.max(0, methodElapsedMs / METHOD_TURN_MS));
        if (methodProgRects[currentMethodTurn]) {
          methodProgRects[currentMethodTurn].setAttribute("width", String(Math.round(1000 * frac)));
        }

        if (methodElapsedMs >= METHOD_TURN_MS) {
          var idx = METHOD_TURNS.indexOf(currentMethodTurn);
          var nextTurn = METHOD_TURNS[(idx + 1) % METHOD_TURNS.length];
          selectMethodTurn(nextTurn);
          return;
        }
        methodRafId = requestAnimationFrame(tickMethodTimeline);
      }

      function selectMethodTurn(turnKey) {
        stopMethodRaf();
        currentMethodTurn = turnKey;
        methodElapsedMs = 0;
        clearMethodProgBars();
        renderFrameworkTurn(turnKey);
        if (methodAutoplay) {
          methodRunning = true;
          methodLastNow = performance.now();
          methodRafId = requestAnimationFrame(tickMethodTimeline);
        }
      }

      tokButtons.forEach(function (btn) {
        btn.addEventListener("click", function () {
          selectMethodTurn(btn.getAttribute("data-turn-filter"));
        });
      });
      tokRows.forEach(function (row) {
        row.addEventListener("click", function () {
          selectMethodTurn(row.getAttribute("data-turn-row"));
        });
      });
      if (methodAutoplayBtn) {
        methodAutoplayBtn.addEventListener("click", function () {
          methodAutoplay = !methodAutoplay;
          syncMethodAutoplayUI();
          if (methodAutoplay) {
            selectMethodTurn(currentMethodTurn);
          } else {
            stopMethodRaf();
            methodElapsedMs = 0;
            clearMethodProgBars();
          }
        });
      }

      renderFrameworkTurn("1");
      syncMethodAutoplayUI();

      /* Shared Scroll-Triggered Visibility Watcher (only plays while section is genuinely in view!) */
      var scrollWatchers = [];
      var userHasScrolledPage = false;

      function registerViewportAutoplay(targetEl, onEnter, onLeave) {
        if (!targetEl) return;
        scrollWatchers.push({
          el: targetEl,
          onEnter: onEnter,
          onLeave: onLeave,
          inView: false,
          enterTimer: null
        });
      }

      function evaluateViewportWatchers() {
        var vh = window.innerHeight || document.documentElement.clientHeight || 800;
        var scrolledPx = Math.max(0, -document.body.getBoundingClientRect().top);
        var allowStart = userHasScrolledPage || scrolledPx > 120;

        scrollWatchers.forEach(function (w) {
          var r = w.el.getBoundingClientRect();
          if (!r.height || !r.width) return;
          var visH = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 48));
          var enterThresh = Math.min(200, r.height * 0.42);

          if (!w.inView) {
            if (allowStart && visH >= enterThresh) {
              if (!w.enterTimer) {
                w.enterTimer = setTimeout(function () {
                  w.enterTimer = null;
                  var r2 = w.el.getBoundingClientRect();
                  var vh2 = window.innerHeight || document.documentElement.clientHeight || 800;
                  var visH2 = Math.max(0, Math.min(r2.bottom, vh2) - Math.max(r2.top, 48));
                  if (visH2 >= Math.min(180, r2.height * 0.38) && !w.inView) {
                    w.inView = true;
                    w.onEnter();
                  }
                }, 260);
              }
            } else if (w.enterTimer) {
              clearTimeout(w.enterTimer);
              w.enterTimer = null;
            }
          } else {
            if (visH < 60) {
              if (w.enterTimer) {
                clearTimeout(w.enterTimer);
                w.enterTimer = null;
              }
              w.inView = false;
              w.onLeave();
            }
          }
        });
      }

      function onPageScrolledForWatchers() {
        userHasScrolledPage = true;
        evaluateViewportWatchers();
      }
      document.addEventListener("scroll", onPageScrolledForWatchers, { capture: true, passive: true });
      window.addEventListener("scroll", onPageScrolledForWatchers, { passive: true });
      window.addEventListener("resize", evaluateViewportWatchers, { passive: true });

      registerViewportAutoplay(
        frameworkTokenBox,
        function () {
          if (methodAutoplay) {
            selectMethodTurn("1");
          }
        },
        function () {
          stopMethodRaf();
          methodElapsedMs = 0;
          clearMethodProgBars();
          if (methodAutoplay) {
            currentMethodTurn = "1";
            renderFrameworkTurn("1");
          }
        }
      );

      /* =====================================================================
         3. ANIMATED 5-SCENARIO THREE-TURN TRAJECTORY EXPLORER
         ===================================================================== */
      var STRAWBERRY_PTS = [[1.75, 93.63, 6], [9.22, 96.21, 6], [24.76, 96.36, 6], [37.89, 95.9, 7], [51.41, 96.81, 7], [71.8, 93.63, 8], [84.72, 96.66, 8], [97.85, 92.72, 8], [86.54, 88.93, 8], [76.85, 84.09, 8], [65.95, 85.3, 7], [53.43, 89.24, 7], [53.23, 80.3, 7], [45.56, 78.63, 7], [41.12, 84.69, 7], [32.24, 89.54, 6], [21.13, 89.54, 6], [12.85, 89.24, 6], [2.56, 86.36, 6], [7.2, 80.9, 6], [17.9, 80.75, 6], [29.41, 80.45, 6], [23.76, 74.39, 6], [37.89, 75.15, 7], [46.77, 71.36, 7], [60.9, 75.3, 7], [71.0, 76.97, 8], [79.48, 75.0, 8], [86.54, 80.6, 8], [90.18, 74.69, 8], [96.84, 81.06, 8], [98.45, 71.66, 8], [92.8, 67.72, 8], [82.3, 68.18, 8], [73.22, 61.06, 5], [67.97, 70.45, 8], [57.27, 68.18, 7], [52.42, 62.12, 4], [61.31, 59.54, 4], [53.23, 54.39, 4], [45.76, 56.21, 4], [42.53, 62.72, 4], [33.45, 60.15, 4], [29.81, 68.48, 6], [19.31, 66.21, 3], [20.73, 58.93, 3], [10.43, 60.15, 3], [10.03, 69.69, 6], [3.57, 74.39, 6], [2.76, 64.09, 3], [0.94, 58.18, 3], [9.02, 54.39, 3], [21.13, 52.87, 3], [27.59, 55.45, 3], [38.09, 54.39, 4], [46.97, 49.69, 4], [60.5, 49.54, 4], [66.96, 54.39, 5], [76.85, 54.39, 5], [86.34, 60.75, 5], [93.2, 54.39, 5], [83.92, 51.06, 5], [91.59, 46.21, 5], [78.06, 45.3, 5], [95.22, 40.3, 5], [84.32, 39.09, 5], [75.84, 37.42, 5], [68.17, 42.72, 5], [59.49, 38.63, 4], [68.57, 36.21, 5], [61.1, 32.57, 1], [48.79, 35.15, 4], [51.41, 41.51, 4], [52.02, 46.97, 4], [41.52, 41.21, 4], [38.7, 48.18, 4], [31.63, 43.48, 3], [28.4, 48.63, 3], [24.36, 40.9, 3], [34.05, 36.66, 4], [26.58, 34.39, 3], [15.07, 35.45, 3], [14.67, 42.87, 3], [13.66, 49.54, 3], [3.16, 50.15, 3], [3.77, 43.48, 3], [3.97, 35.9, 3], [0.74, 30.15, 0], [5.79, 27.42, 0], [17.09, 28.93, 0], [26.78, 28.63, 0], [35.67, 31.66, 1], [35.67, 26.51, 1], [43.54, 30.0, 1], [54.04, 29.54, 1], [62.52, 26.97, 1], [69.79, 29.24, 2], [75.03, 32.42, 2], [83.11, 29.84, 2], [89.17, 34.39, 5], [91.79, 26.36, 2], [98.45, 28.78, 2], [98.45, 33.93, 5], [98.45, 23.33, 2], [88.76, 20.3, 2], [83.31, 24.09, 2], [78.87, 19.09, 2], [75.24, 24.39, 2], [66.96, 22.87, 2], [71.0, 18.03, 2], [76.25, 13.18, 2], [61.1, 17.42, 1], [57.67, 22.87, 1], [51.62, 24.69, 1], [49.19, 20.15, 1], [43.94, 24.09, 1], [35.26, 21.51, 1], [25.77, 23.18, 0], [16.49, 22.72, 0], [21.94, 18.03, 0], [12.05, 18.78, 0], [2.96, 22.12, 0], [3.77, 15.9, 0], [8.41, 13.03, 0], [12.65, 6.97, 0], [3.77, 9.09, 0], [6.6, 4.09, 0], [3.97, 1.06, 0], [11.64, 1.06, 0], [15.88, 3.33, 0], [19.11, 1.06, 0], [25.77, 2.87, 0], [21.94, 6.36, 0], [23.76, 12.27, 0], [30.82, 8.03, 0], [35.06, 13.18, 1], [28.6, 17.27, 0], [40.71, 15.45, 1], [43.34, 10.75, 1], [39.91, 6.21, 1], [32.64, 3.03, 0], [38.7, 0.45, 1], [47.98, 3.03, 1], [49.39, 7.57, 1], [52.63, 11.51, 1], [51.62, 16.36, 1], [61.31, 13.63, 1], [61.51, 7.87, 1], [56.26, 4.69, 1], [53.63, 1.06, 1], [61.71, 1.51, 1], [66.56, 4.69, 1], [68.57, 11.21, 2], [73.82, 7.12, 2], [74.83, 1.66, 2], [81.49, 5.3, 2], [83.72, 0.9, 2], [89.97, 4.69, 2], [96.23, 8.03, 2], [89.57, 10.75, 2], [83.11, 10.6, 2], [84.32, 15.45, 2], [91.59, 14.24, 2], [99.06, 16.06, 2], [96.03, 1.81, 2]];

      var SCENARIOS = {
        waldo: {
          badge: "WaldoBench · Targeted Multi-RoI Cropping (5 Crops)",
          query: "Where is Waldo?",
          viewW: 1000, viewH: 710,
          globalImgs: [{ src: "assets/clean/waldo_parade_clean.jpg", label: "Bandstand Parade Scene (1248×886) with Animated Turn-1 Proposals" }],
          overlayType: "boxes",
          boxes: [
            { x1: 400, y1: 32,  x2: 450, y2: 96,  label: "1", hit: false },
            { x1: 472, y1: 578, x2: 525, y2: 648, label: "2", hit: false },
            { x1: 530, y1: 354, x2: 562, y2: 448, label: "3", hit: false },
            { x1: 531, y1: 250, x2: 591, y2: 310, label: "4", hit: false },
            { x1: 832, y1: 192, x2: 870, y2: 234, label: "5", hit: true, point: [851, 213] }
          ],
          rationale: "Tiny target among dozens of striped and red-hat look-alikes across the marching-band parade. I propose candidate boxes over red hats, striped masks, poles, drums, and figures beside the bandstands, then zoom in to verify Waldo's striped bobble hat and round glasses in parallel.",
          code: "crops = [\n  crop(img, box=[405, 51, 445, 130], z=3.0),\n  crop(img, box=[474, 818, 522, 909], z=3.0),\n  crop(img, box=[534, 502, 559, 626], z=3.0),\n  crop(img, box=[533, 355, 589, 435], z=3.0),\n  crop(img, box=[838, 278, 864, 323], z=6.0)\n]",
          crops: [
            { title: "Finding 1 (Red Hat)", imgs: ["assets/supp/parade_crop1.jpg"], text: "Not found. Red marching-band bearskin hats with yellow uniforms — no striped shirt or glasses.", hit: false },
            { title: "Finding 2 (Zebra Mask)", imgs: ["assets/supp/parade_crop2.jpg"], text: "Not found. Black-and-white striped zebra mask in a blue coat, not red-and-white.", hit: false },
            { title: "Finding 3 (Striped Pole)", imgs: ["assets/supp/parade_crop3.jpg"], text: "Not found. Red-and-white candy stripes belong to the bandstand support pole.", hit: false },
            { title: "Finding 4 (Striped Drum)", imgs: ["assets/supp/parade_crop4.jpg"], text: "Not found. Red-and-yellow triangles on a marching drum, not Waldo.", hit: false },
            { title: "Finding 5 (Waldo Hit ✓)", imgs: ["assets/supp/parade_crop5.jpg"], text: "Found! Waldo is peeking out beside the blue bandstand wearing his striped bobble hat and round glasses.", hit: true }
          ],
          turn3: "Crops 1–4 are marching-band look-alikes (red hats, zebra stripes, pole, drum); crop 5 confirms Waldo peeking out beside the blue bandstand: <answer>[851, 300]</answer>."
        },
        counting: {
          badge: "UNICBench Hard · Programmatic 3×3 Grid + 165 Animated Point Detections",
          query: "How many strawberries are there in the image?",
          viewW: 100, viewH: 100,
          globalImgs: [{ src: "assets/clean/strawberries_clean.jpg", label: "Global Image → 3×3 Grid → 165 Parallel Strawberry Detections" }],
          overlayType: "strawberry_grid",
          rationale: "The image is densely and uniformly covered with strawberries, far too many to count reliably in a single pass. I split the image into a regular 3×3 grid and zoom into every tile. In Turn 2, count the strawberries in each tile; a strawberry cut by a tile border is counted only in the tile containing its center so no fruit is counted twice. In Turn 3, sum the nine sub-counts.",
          code: "crops = grid(img, rows=3, cols=3, z=3.0)",
          crops: [
            { title: "Tile 1", imgs: ["assets/supp/straw_crop1.jpg"], text: "Count: 24", hit: true },
            { title: "Tile 2", imgs: ["assets/supp/straw_crop2.jpg"], text: "Count: 27", hit: true },
            { title: "Tile 3", imgs: ["assets/supp/straw_crop3.jpg"], text: "Count: 26", hit: true },
            { title: "Tile 4", imgs: ["assets/supp/straw_crop4.jpg"], text: "Count: 18", hit: true },
            { title: "Tile 5", imgs: ["assets/supp/straw_crop5.jpg"], text: "Count: 16", hit: true },
            { title: "Tile 6", imgs: ["assets/supp/straw_crop6.jpg"], text: "Count: 15", hit: true },
            { title: "Tile 7", imgs: ["assets/supp/straw_crop7.jpg"], text: "Count: 14", hit: true },
            { title: "Tile 8", imgs: ["assets/supp/straw_crop8.jpg"], text: "Count: 11", hit: true },
            { title: "Tile 9", imgs: ["assets/supp/straw_crop9.jpg"], text: "Count: 14", hit: true }
          ],
          turn3: "24 + 27 + 26 + 18 + 16 + 15 + 14 + 11 + 14 = 165. Border strawberries were assigned by center to a single tile. Final prediction: <answer>165</answer> (Ground truth: 165)."
        },
        relational: {
          badge: "V* Bench · Local-to-Local Relational Search (3 Crops)",
          query: "What color is the liquid in the small transparent bottle next to the Ginger Powder bottle?",
          viewW: 1000, viewH: 546,
          globalImgs: [{ src: "assets/clean/apothecary_clean.jpg", label: "Table Scene: Anchor Clue (#1) + Left/Right Neighbors (#2, #3)" }],
          overlayType: "boxes",
          boxes: [
            { x1: 561, y1: 278, x2: 635, y2: 435, label: "1 Clue", hit: true, clue: true },
            { x1: 510, y1: 337, x2: 568, y2: 435, label: "2 Target", hit: true },
            { x1: 598, y1: 357, x2: 654, y2: 449, label: "3 Right", hit: false }
          ],
          rationale: "The table holds dozens of labeled bottles whose text is illegible in the global view. A teal bottle in the front row appears to carry a two-word label, flanked by small bottles on both sides. I crop the teal bottle to verify the 'Ginger Powder' clue (crop 1) and both neighboring bottle groups (crops 2 and 3) in one batch. In Turn 3, select the transparent liquid bottle adjacent to the confirmed clue.",
          code: "crops = [\n  crop(img, box=[561, 510, 635, 796], z=5.0),\n  crop(img, box=[510, 617, 568, 796], z=6.0),\n  crop(img, box=[598, 653, 654, 823], z=6.0)\n]",
          crops: [
            { title: "Finding 1 (Clue Anchor)", imgs: ["assets/supp/apo_crop1.jpg"], text: "Teal glass bottle with twine neck; label reads 'Ginger Powder'. Reference confirmed.", hit: true },
            { title: "Finding 2 (Left Neighbor)", imgs: ["assets/supp/apo_crop2.jpg"], text: "Clear transparent bottle directly beside the teal bottle holds a yellow liquid.", hit: true },
            { title: "Finding 3 (Right Neighbor)", imgs: ["assets/supp/apo_crop3.jpg"], text: "Larger bottle is brown opaque glass; smaller jar contains dried herbs, not liquid.", hit: false }
          ],
          turn3: "Crop 1 confirms the Ginger Powder bottle. Right-side bottles (crop 3) are opaque or hold dried herbs, whereas the transparent bottle directly on its left (crop 2) contains yellow liquid: <answer>yellow</answer>."
        },
        hr8k: {
          badge: "HR-Bench 8K · 7680×4992 Ultra-High-Resolution Cross-Check (2 Crops)",
          query: "What is written on the white board in front of the girl in purple shorts? (A) ELEVATE (B) ELEVATE. (C) ELVTE (D) CeVaY",
          viewW: 1000, viewH: 650,
          globalImgs: [{ src: "assets/clean/hr8k_golf_clean.jpg", label: "Clean 8K Scene (38.3 Megapixels): Target Board (#1) + Foreground Cross-Check (#2)" }],
          overlayType: "boxes",
          hasBlurToggle: true,
          boxes: [
            { x1: 167, y1: 389, x2: 292, y2: 428, label: "1 Target", hit: true },
            { x1: 256, y1: 461, x2: 444, y2: 511, label: "2 Sign", hit: true, clue: true }
          ],
          rationale: "At 7680×4992 resolution, lettering on the boards is unresolved in the downsampled global view. The girl in purple shorts stands on the left with a white board at her feet, while an identical sign lies in focus in the foreground. I crop both the girl's board (crop 1) and the foreground sign (crop 2) at native resolution to transcribe and cross-check unclear letters.",
          code: "crops = [\n  crop(img, box=[167, 598, 292, 658], z=1.0),\n  crop(img, box=[256, 709, 444, 786], z=1.0)\n]",
          crops: [
            { title: "Downsampled Global View", imgs: ["assets/supp/hr_thumb1.jpg"], text: "896px global view of region #1: text is completely unreadable blur.", hit: false },
            { title: "Finding 1 (Native 8K Crop)", imgs: ["assets/supp/hr_crop1.jpg"], archBlur: "assets/supp/hr_thumb1.jpg", text: "Native 8K crop at the girl's feet shows 'ELEVATE' with a large central 'V'.", hit: true },
            { title: "Finding 2 (In-Focus Sign)", imgs: ["assets/supp/hr_crop2.jpg"], text: "Foreground sign is crisp and confirms 'ELEVATE' with no trailing period.", hit: true }
          ],
          turn3: "Combining the target board in crop 1 with the sharp foreground sign in crop 2 confirms the exact spelling without a period: <answer>(A) ELEVATE</answer>."
        },
        vdiff: {
          badge: "VDiff-Bench-Gen · Aligned 3×3 Grid + Interactive Blink Comparator",
          query: "List all differences between the two images.",
          viewW: 100, viewH: 100,
          globalImgs: [
            { src: "assets/clean/vdiff1_clean.jpg", blinkAlt: "assets/clean/vdiff2_clean.jpg", label: "Image 1 (or Blink Compare 1 ↔ 2)" },
            { src: "assets/clean/vdiff2_clean.jpg", label: "Image 2 (Aligned 3×3 Grid)" }
          ],
          overlayType: "vdiff_grid",
          hasBlink: true,
          rationale: "Subtle object edits can occur anywhere across the cartoon submarine scene. I partition both images with the identical 3×3 grid so each tile of Image 1 aligns with the corresponding tile of Image 2. In Turn 2, compare each aligned tile pair in parallel. In Turn 3, merge tile-level edits and deduplicate differences crossing tile seams.",
          code: "crops = list(zip(grid(img1, rows=3, cols=3, z=2.0),\n                 grid(img2, rows=3, cols=3, z=2.0)))",
          crops: [
            { title: "Aligned Pair 2 (Top-Mid)", imgs: ["assets/supp/vd_a2.jpg", "assets/supp/vd_b2.jpg"], text: "A white cloud appears at the top of Image 2.", hit: true },
            { title: "Aligned Pair 5 (Center)", imgs: ["assets/supp/vd_a5.jpg", "assets/supp/vd_b5.jpg"], text: "Pelican lands on periscope; hull dot groups change 3 → 4; white wave line vanishes.", hit: true },
            { title: "Aligned Pair 7 (Bottom-Left)", imgs: ["assets/supp/vd_a7.jpg", "assets/supp/vd_b7.jpg"], text: "A striped green fish appears in the lower left of Image 2.", hit: true }
          ],
          turn3: "Merged & deduplicated across all 9 pairs: (1) cloud added at top; (2) pelican on periscope; (3) hull dots 3 → 4; (4) hull wave line removed; (5) striped green fish in lower left; (6) palm tree added on right island; (7) coconut removed on left island; (8) extra purple fish; (9) third-window rabbit → bird; (10) orange coral in lower right."
        }
      };

      var trajViewer = document.getElementById("traj-viewer");
      var scenarioBtns = Array.prototype.slice.call(document.querySelectorAll("[data-scenario]"));
      var SCENARIO_ORDER = ["counting", "relational", "hr8k", "vdiff", "waldo"];
      var TRAJ_DURATION_MS = 14500;
      var currentScenarioKey = "counting";
      var trajState = "stopped"; /* "playing" | "paused" | "stopped" */
      var trajUserManualHold = false;
      var trajRafId = 0;
      var trajLastNow = 0;
      var trajElapsedMs = 0;
      var trajEvents = [];
      var trajCounterActive = false;
      var trajCounterStartMs = 0;
      var trajPlayPauseBtnRef = null;
      var trajStopBtnRef = null;
      var blinkInterval = null;
      var blinkState = false;

      var scenarioProgRects = {};
      scenarioBtns.forEach(function (btn) {
        var sk = btn.getAttribute("data-scenario");
        var r = svgEl("rect", { x: 0, y: 0, width: 0, height: 3, fill: "#2563eb" });
        var s = svgEl("svg", { class: "ptab-prog-svg", viewBox: "0 0 1000 3", preserveAspectRatio: "none", "aria-hidden": "true" }, [r]);
        var holder = el("span", { className: "ethumb-prog" }, [s]);
        btn.appendChild(holder);
        scenarioProgRects[sk] = r;
      });

      function clearTrajTimers() {
        if (trajRafId) {
          cancelAnimationFrame(trajRafId);
          trajRafId = 0;
        }
        trajElapsedMs = 0;
        trajLastNow = 0;
        trajEvents = [];
        trajCounterActive = false;
        if (blinkInterval) {
          clearInterval(blinkInterval);
          blinkInterval = null;
        }
        blinkState = false;
        SCENARIO_ORDER.forEach(function (k) {
          if (scenarioProgRects[k]) scenarioProgRects[k].setAttribute("width", "0");
        });
      }

      function syncTrajControlsUI() {
        if (trajPlayPauseBtnRef) {
          if (trajState === "playing") {
            trajPlayPauseBtnRef.textContent = "⏸ Pause";
            trajPlayPauseBtnRef.className = "ctrl-btn";
          } else if (trajState === "paused") {
            trajPlayPauseBtnRef.textContent = "▶ Resume";
            trajPlayPauseBtnRef.className = "ctrl-btn ctrl-btn-green";
          } else {
            trajPlayPauseBtnRef.textContent = "▶ Play";
            trajPlayPauseBtnRef.className = "ctrl-btn ctrl-btn-green";
          }
        }
        if (trajStopBtnRef) {
          if (trajState === "stopped") {
            trajStopBtnRef.classList.add("is-disabled");
            trajStopBtnRef.disabled = true;
          } else {
            trajStopBtnRef.classList.remove("is-disabled");
            trajStopBtnRef.disabled = false;
          }
        }
      }

      function pauseTrajPlayback() {
        trajUserManualHold = true;
        if (trajState !== "playing") return;
        trajState = "paused";
        if (trajRafId) {
          cancelAnimationFrame(trajRafId);
          trajRafId = 0;
        }
        syncTrajControlsUI();
      }

      function stopAndShowAllScenario() {
        trajUserManualHold = true;
        if (trajState === "stopped") return;
        if (trajRafId) {
          cancelAnimationFrame(trajRafId);
          trajRafId = 0;
        }
        trajEvents = [];
        trajCounterActive = false;
        trajElapsedMs = TRAJ_DURATION_MS;
        trajState = "stopped";
        renderScenarioState(currentScenarioKey, 3);
        SCENARIO_ORDER.forEach(function (k) {
          if (scenarioProgRects[k]) {
            scenarioProgRects[k].setAttribute("width", k === currentScenarioKey ? "1000" : "0");
          }
        });
        syncTrajControlsUI();
      }

      function handleTrajPlayPauseClick() {
        if (trajState === "stopped") {
          trajUserManualHold = false;
          playScenarioAnimation(currentScenarioKey);
          return;
        }
        if (trajState === "playing") {
          pauseTrajPlayback();
        } else {
          trajUserManualHold = false;
          trajState = "playing";
          syncTrajControlsUI();
          trajLastNow = performance.now();
          if (!trajRafId) {
            trajRafId = requestAnimationFrame(tickTrajTimeline);
          }
        }
      }

      function tickTrajTimeline(now) {
        if (trajState !== "playing") {
          trajRafId = 0;
          return;
        }
        var dt = trajLastNow ? Math.min(100, Math.max(0, now - trajLastNow)) : 16;
        trajLastNow = now;
        trajElapsedMs += dt;

        for (var i = 0; i < trajEvents.length; i++) {
          var ev = trajEvents[i];
          if (!ev.fired && trajElapsedMs >= ev.atMs) {
            ev.fired = true;
            ev.fn();
          }
        }

        if (trajCounterActive && currentScenarioKey === "counting") {
          var fracC = Math.min(1, Math.max(0, (trajElapsedMs - trajCounterStartMs) / 1300));
          var cur = Math.round(165 * fracC);
          var ticker = document.getElementById("straw-count-ticker");
          if (ticker) ticker.textContent = "Detected: " + cur + " / 165";
          if (fracC >= 1) trajCounterActive = false;
        }

        var frac = Math.min(1, Math.max(0, trajElapsedMs / TRAJ_DURATION_MS));
        if (scenarioProgRects[currentScenarioKey]) {
          scenarioProgRects[currentScenarioKey].setAttribute("width", String(Math.round(1000 * frac)));
        }

        if (trajElapsedMs >= TRAJ_DURATION_MS) {
          var curIdx = SCENARIO_ORDER.indexOf(currentScenarioKey);
          var nextKey = SCENARIO_ORDER[(curIdx + 1) % SCENARIO_ORDER.length];
          activateScenario(nextKey);
          return;
        }

        trajRafId = requestAnimationFrame(tickTrajTimeline);
      }

      function buildScenarioOverlaySVG(s, stage) {
        var svg = svgEl("svg", { viewBox: "0 0 " + s.viewW + " " + s.viewH, preserveAspectRatio: "none" });
        if (stage === 0) return svg;

        if (s.overlayType === "boxes") {
          s.boxes.forEach(function (b) {
            var isTurn3 = stage >= 3;
            var stroke = "#2563eb";
            var fill = "rgba(37,99,235,0.14)";
            var op = "1";
            if (stage >= 2) {
              if (b.clue) { stroke = "#2563eb"; fill = "rgba(37,99,235,0.18)"; }
              else if (b.hit) { stroke = "#16a34a"; fill = "rgba(22,163,74,0.22)"; }
              else { stroke = "#d97706"; fill = "rgba(217,119,6,0.12)"; op = isTurn3 ? "0.32" : "0.9"; }
            }
            var g = svgEl("g", { opacity: op });
            g.appendChild(svgEl("rect", {
              x: b.x1, y: b.y1, width: b.x2 - b.x1, height: b.y2 - b.y1,
              rx: 5, fill: fill, stroke: stroke, "stroke-width": b.hit && isTurn3 ? 7 : 5
            }));
            var tagW = Math.max(36, b.label.length * 12 + 16);
            var tagY = Math.max(2, b.y1 - 28);
            g.appendChild(svgEl("rect", { x: b.x1, y: tagY, width: tagW, height: 25, rx: 4, fill: stroke }));
            g.appendChild(svgEl("text", {
              x: b.x1 + tagW / 2, y: tagY + 18, "text-anchor": "middle",
              "font-size": "16", "font-weight": "700", fill: "#ffffff", "font-family": "system-ui, sans-serif"
            }, [b.label]));
            if (b.point && isTurn3) {
              g.appendChild(svgEl("circle", { cx: b.point[0], cy: b.point[1], r: 10, fill: "#22c55e", stroke: "#ffffff", "stroke-width": 3 }));
            }
            svg.appendChild(g);
          });
        } else if (s.overlayType === "strawberry_grid") {
          [33.33, 66.67].forEach(function (pos) {
            svg.appendChild(svgEl("line", { x1: pos, y1: 0, x2: pos, y2: 100, stroke: "#ffffff", "stroke-width": 0.9 }));
            svg.appendChild(svgEl("line", { x1: 0, y1: pos, x2: 100, y2: pos, stroke: "#ffffff", "stroke-width": 0.9 }));
          });
          if (stage >= 2) {
            var palette = ["#22c55e", "#38bdf8", "#facc15", "#4ade80", "#60a5fa", "#fbbf24", "#34d399", "#818cf8", "#a3e635"];
            STRAWBERRY_PTS.forEach(function (pt) {
              svg.appendChild(svgEl("circle", {
                cx: pt[0], cy: pt[1], r: 1.35,
                fill: palette[pt[2] % palette.length], stroke: "#0f172a", "stroke-width": 0.35
              }));
            });
          }
        } else if (s.overlayType === "vdiff_grid") {
          [33.33, 66.67].forEach(function (pos) {
            svg.appendChild(svgEl("line", { x1: pos, y1: 0, x2: pos, y2: 100, stroke: "#38bdf8", "stroke-width": 0.85, "stroke-dasharray": "2.5 1.5" }));
            svg.appendChild(svgEl("line", { x1: 0, y1: pos, x2: 100, y2: pos, stroke: "#38bdf8", "stroke-width": 0.85, "stroke-dasharray": "2.5 1.5" }));
          });
          if (stage >= 2) {
            [[33.33, 0, "P2"], [33.33, 33.33, "P5"], [0, 66.67, "P7"]].forEach(function (hi) {
              svg.appendChild(svgEl("rect", {
                x: hi[0] + 0.6, y: hi[1] + 0.6, width: 32.1, height: 32.1,
                fill: stage >= 3 ? "rgba(34,197,94,0.14)" : "rgba(56,189,248,0.14)",
                stroke: stage >= 3 ? "#22c55e" : "#38bdf8", "stroke-width": 1.1
              }));
              svg.appendChild(svgEl("rect", { x: hi[0] + 1.5, y: hi[1] + 1.5, width: 10, height: 6.5, rx: 1.2, fill: "#0f172a" }));
              svg.appendChild(svgEl("text", { x: hi[0] + 6.5, y: hi[1] + 6.2, "text-anchor": "middle", "font-size": "4.2", "font-weight": "700", fill: "#ffffff" }, [hi[2]]));
            });
          }
        }
        return svg;
      }

      function activateScenario(nextKey) {
        trajUserManualHold = false;
        currentScenarioKey = nextKey;
        scenarioBtns.forEach(function (b) {
          b.classList.toggle("active", b.getAttribute("data-scenario") === nextKey);
        });
        playScenarioAnimation(nextKey);
      }

      function renderScenarioState(key, stage) {
        var s = SCENARIOS[key];
        var stepLabels = ["0. Raw Input", "1. Propose", "2. Parallel Inspect", "3. Aggregate"];
        var stepperBtns = stepLabels.map(function (lbl, idx) {
          var cls = "step-pill" + (idx === stage ? " active" : (idx < stage ? " done" : ""));
          return el("button", {
            type: "button",
            className: cls,
            textContent: lbl,
            onClick: function () {
              trajUserManualHold = true;
              clearTrajTimers();
              trajState = "stopped";
              renderScenarioState(key, idx);
              if (scenarioProgRects[key]) {
                scenarioProgRects[key].setAttribute("width", String(Math.round(((idx + 1) / 4) * 1000)));
              }
            }
          });
        });

        var extraTools = el("div", { className: "traj-extra-tools" });
        trajPlayPauseBtnRef = el("button", {
          type: "button",
          className: "ctrl-btn",
          textContent: "⏸ Pause",
          onClick: function () { handleTrajPlayPauseClick(); }
        });
        trajStopBtnRef = el("button", {
          type: "button",
          className: "ctrl-btn",
          textContent: "■ Stop",
          onClick: function () { stopAndShowAllScenario(); }
        });
        extraTools.appendChild(trajPlayPauseBtnRef);
        extraTools.appendChild(trajStopBtnRef);
        syncTrajControlsUI();

        if (key === "counting") {
          var shownCount = stage >= 3 ? 165 : (stage === 2 && !trajCounterActive ? 165 : 0);
          extraTools.appendChild(el("span", {
            className: "count-ticker",
            id: "straw-count-ticker",
            textContent: "Detected: " + shownCount + " / 165"
          }));
        }

        var globalImgRefs = [];
        var globalWrap = el("div", { className: "traj-global-imgs" + (s.globalImgs.length > 1 ? " pair" : "") });
        s.globalImgs.forEach(function (g) {
          var imgNode = el("img", { src: g.src, alt: g.label, onClick: function () { openLightbox(imgNode.getAttribute("src"), g.label); } });
          globalImgRefs.push({ node: imgNode, baseSrc: g.src, altSrc: g.blinkAlt || null });
          var canvasBox = el("div", { className: "overlay-canvas-wrap" }, [
            imgNode,
            buildScenarioOverlaySVG(s, stage)
          ]);
          globalWrap.appendChild(el("div", null, [
            canvasBox,
            el("div", { className: "img-sublabel", textContent: g.label })
          ]));
        });

        var cropsWrap = el("div", { className: "crops-strip" + (s.crops.length > 5 ? " crops-9" : "") + (stage < 2 ? " stage-pending" : "") });
        var cropPairRefs = [];
        s.crops.forEach(function (c) {
          var cImgs = el("div", { className: "crop-card-imgs" + (c.imgs.length > 1 ? " pair" : "") });
          var cImgNodes = [];
          c.imgs.forEach(function (src) {
            var cim = el("img", { src: src, alt: c.title + ": " + c.text, onClick: function () { openLightbox(cim.getAttribute("src"), c.title + ": " + c.text); } });
            cImgNodes.push(cim);
            cImgs.appendChild(cim);
          });
          if (c.imgs.length === 2) {
            cropPairRefs.push({ node: cImgNodes[0], srcA: c.imgs[0], srcB: c.imgs[1] });
          }
          if (c.archBlur) {
            cropPairRefs.push({ node: cImgNodes[0], srcSharp: c.imgs[0], srcBlur: c.archBlur });
          }
          var cardCls = "crop-card";
          if (stage === 2) cardCls += " parallel-enter";
          if (stage >= 2 && c.hit) cardCls += " hit";
          if (stage >= 3 && !c.hit) cardCls += " rejected-dim";
          cropsWrap.appendChild(el("div", { className: cardCls }, [
            cImgs,
            el("div", { className: "crop-title", textContent: c.title }),
            el("div", { className: "crop-finding", textContent: stage >= 2 ? c.text : "Waiting for Turn-2 parallel batch..." })
          ]));
        });

        if (s.hasBlink) {
          var blinkBtn = el("button", {
            type: "button",
            className: "ctrl-btn",
            textContent: "⚡ Blink Compare (Flip 1 ↔ 2)",
            onClick: function () {
              if (blinkInterval) {
                clearInterval(blinkInterval);
                blinkInterval = null;
                blinkState = false;
                blinkBtn.classList.remove("active");
                blinkBtn.textContent = "⚡ Blink Compare (Flip 1 ↔ 2)";
                if (globalImgRefs[0] && globalImgRefs[0].altSrc) globalImgRefs[0].node.setAttribute("src", globalImgRefs[0].baseSrc);
                cropPairRefs.forEach(function (pr) { if (pr.srcA) pr.node.setAttribute("src", pr.srcA); });
              } else {
                blinkBtn.classList.add("active");
                blinkBtn.textContent = "⏹ Stop Blinking";
                pauseTrajPlayback();
                blinkInterval = setInterval(function () {
                  blinkState = !blinkState;
                  if (globalImgRefs[0] && globalImgRefs[0].altSrc) {
                    globalImgRefs[0].node.setAttribute("src", blinkState ? globalImgRefs[0].altSrc : globalImgRefs[0].baseSrc);
                  }
                  cropPairRefs.forEach(function (pr) {
                    if (pr.srcA) pr.node.setAttribute("src", blinkState ? pr.srcB : pr.srcA);
                  });
                }, 950);
              }
            }
          });
          extraTools.appendChild(blinkBtn);
        }

        if (s.hasBlurToggle) {
          var showingBlur = false;
          var blurBtn = el("button", {
            type: "button",
            className: "ctrl-btn",
            textContent: "Compare Global Blur vs. Native 8K",
            onClick: function () {
              showingBlur = !showingBlur;
              pauseTrajPlayback();
              blurBtn.classList.toggle("active", showingBlur);
              blurBtn.textContent = showingBlur ? "Showing Global Blur (Click for 8K)" : "Compare Global Blur vs. Native 8K";
              cropPairRefs.forEach(function (pr) {
                if (pr.srcSharp) pr.node.setAttribute("src", showingBlur ? pr.srcBlur : pr.srcSharp);
              });
            }
          });
          extraTools.appendChild(blurBtn);
        }

        var content = [
          el("div", { className: "traj-topbar" }, [
            el("div", { className: "traj-query" }, [
              el("strong", { textContent: "User Query: " }),
              el("code", { textContent: s.query })
            ]),
            el("span", { className: "traj-badge", textContent: s.badge })
          ]),
          el("div", { className: "traj-anim-bar" }, [
            el("div", { className: "traj-stepper" }, stepperBtns),
            extraTools
          ]),
          el("div", { className: "traj-body" }, [
            el("div", { className: "traj-turn1-grid" + (key === "counting" ? " scen-counting" : "") }, [
              globalWrap,
              el("div", { className: "traj-rationale-box" + (stage < 1 ? " stage-pending" : "") }, [
                el("div", { className: "traj-stage-heading", textContent: "Turn 1 (Propose): Search Rationale & Python Script" }),
                el("div", { textContent: s.rationale }),
                el("pre", { className: "traj-code", textContent: s.code })
              ])
            ]),
            el("div", null, [
              el("div", { className: "traj-stage-heading", textContent: "Turn 2 (Inspect): Parallel High-Resolution Crops & Regional Findings" }),
              cropsWrap
            ]),
            el("div", { className: "traj-turn3-box" + (stage < 3 ? " stage-pending" : " final-active") }, [
              el("strong", { textContent: "Turn 3 (Aggregate) Final Answer: " }),
              el("span", { textContent: stage >= 3 ? s.turn3 : "Aggregating parallel regional findings from Turn 2..." })
            ])
          ])
        ];
        trajViewer.replaceChildren.apply(trajViewer, content);
      }

      function playScenarioAnimation(key) {
        clearTrajTimers();
        currentScenarioKey = key;
        trajState = "playing";
        renderScenarioState(key, 0);
        trajEvents = [
          { atMs: 1500, fired: false, fn: function () { renderScenarioState(key, 1); } },
          { atMs: 4500, fired: false, fn: function () {
            if (key === "counting") {
              trajCounterActive = true;
              trajCounterStartMs = trajElapsedMs;
            }
            renderScenarioState(key, 2);
          } },
          { atMs: 8000, fired: false, fn: function () {
            trajCounterActive = false;
            renderScenarioState(key, 3);
          } }
        ];
        trajLastNow = performance.now();
        if (!trajRafId) {
          trajRafId = requestAnimationFrame(tickTrajTimeline);
        }
      }

      scenarioBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          activateScenario(btn.getAttribute("data-scenario"));
        });
      });
      renderScenarioState("counting", 0);

      registerViewportAutoplay(
        trajViewer,
        function () {
          if (!trajUserManualHold) {
            playScenarioAnimation(currentScenarioKey);
          }
        },
        function () {
          if (trajState === "playing") {
            clearTrajTimers();
            trajState = "stopped";
            renderScenarioState(currentScenarioKey, 0);
          }
        }
      );

      /* Check once after initial layout settles (for direct #method / #trajectories hash links only) */
      setTimeout(evaluateViewportWatchers, 350);

      /* =====================================================================
         4. BENCHMARK TABLES & CHARTS
         ===================================================================== */
      function buildHorizontalBarsSVG(items, maxVal, unit) {
        var rowH = 34, topPad = 14, leftPad = 205, rightPad = 92, barAreaW = 460;
        var W = leftPad + barAreaW + rightPad;
        var H = topPad + items.length * rowH + 14;
        var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", role: "img" });
        items.forEach(function (it, i) {
          var y = topPad + i * rowH;
          var w = Math.max(3, (it.val / maxVal) * barAreaW);
          var fill = it.ours ? "#2563eb" : (it.rl ? "#64748b" : "#94a3b8");
          svg.appendChild(svgEl("text", {
            x: leftPad - 10, y: y + 18, "text-anchor": "end",
            "font-size": "13", "font-weight": it.ours ? "800" : "500",
            fill: it.ours ? "#0f172a" : "#334155"
          }, [it.name]));
          svg.appendChild(svgEl("rect", {
            x: leftPad, y: y + 4, width: barAreaW, height: 20, rx: 5, fill: "#f1f5f9"
          }));
          svg.appendChild(svgEl("rect", {
            x: leftPad, y: y + 4, width: w.toFixed(1), height: 20, rx: 5, fill: fill, class: "bar-anim"
          }));
          svg.appendChild(svgEl("text", {
            x: leftPad + w + 8, y: y + 18,
            "font-size": "13", "font-weight": it.ours ? "800" : "600",
            fill: it.ours ? "#1d4ed8" : "#334155"
          }, [it.val.toFixed(1) + (unit || "%")]));
        });
        return svg;
      }

      function buildEfficiencyChartsNode() {
        /* Left SVG: Latency vs Accuracy Comparison (HR-Bench 4K) */
        var latSvg = svgEl("svg", { viewBox: "0 0 380 158", width: "100%", role: "img" });
        var latRows = [
          { name: "Ours (3-Turn Parallel)", sec: 2.8, acc: "82.1%", col: "#16a34a", bold: true },
          { name: "DeepEyes-7B (Seq. RL)", sec: 5.1, acc: "75.1%", col: "#64748b", bold: false },
          { name: "ZoomEye (Tree Search)", sec: 10.2, acc: "69.6%", col: "#94a3b8", bold: false }
        ];
        latRows.forEach(function (r, idx) {
          var y = 16 + idx * 44;
          var bw = (r.sec / 11.5) * 165;
          latSvg.appendChild(svgEl("text", { x: 142, y: y + 15, "text-anchor": "end", "font-size": "11.5", "font-weight": r.bold ? "800" : "600", fill: r.bold ? "#14532d" : "#334155" }, [r.name]));
          latSvg.appendChild(svgEl("rect", { x: 150, y: y + 2, width: 165, height: 18, rx: 4, fill: "#e2e8f0" }));
          latSvg.appendChild(svgEl("rect", { x: 150, y: y + 2, width: bw.toFixed(1), height: 18, rx: 4, fill: r.col, class: "bar-anim" }));
          latSvg.appendChild(svgEl("text", { x: 150 + bw + 6, y: y + 15, "font-size": "11.5", "font-weight": "800", fill: r.bold ? "#15803d" : "#334155" }, [r.sec + "s (" + r.acc + ")"]));
        });

        /* Right SVG: Prefix Token Length K Ablation Curve (UNICBench Hard %) */
        var kSvg = svgEl("svg", { viewBox: "0 0 380 158", width: "100%", role: "img" });
        var kPts = [
          { k: "K=0", v: 10.1 },
          { k: "K=1", v: 48.7 },
          { k: "K=2", v: 58.9 },
          { k: "K=4 ★", v: 65.5, sel: true },
          { k: "K=8", v: 66.1 },
          { k: "K=16", v: 66.4 }
        ];
        var x0 = 42, y0 = 126, pw = 316, ph = 100;
        [0, 35, 70].forEach(function (tv) {
          var gy = y0 - (tv / 72) * ph;
          kSvg.appendChild(svgEl("line", { x1: x0, y1: gy, x2: x0 + pw, y2: gy, stroke: "#cbd5e1", "stroke-dasharray": tv === 0 ? "none" : "3 3" }));
          kSvg.appendChild(svgEl("text", { x: x0 - 6, y: gy + 4, "text-anchor": "end", "font-size": "10.5", fill: "#64748b" }, [tv + "%"]));
        });
        var polyPts = kPts.map(function (p, idx) {
          var px = x0 + (idx / (kPts.length - 1)) * pw;
          var py = y0 - (p.v / 72) * ph;
          return px.toFixed(1) + "," + py.toFixed(1);
        }).join(" ");
        kSvg.appendChild(svgEl("polyline", { points: polyPts, fill: "none", stroke: "#2563eb", "stroke-width": 2.6 }));
        kPts.forEach(function (p, idx) {
          var px = x0 + (idx / (kPts.length - 1)) * pw;
          var py = y0 - (p.v / 72) * ph;
          kSvg.appendChild(svgEl("circle", { cx: px, cy: py, r: p.sel ? 6.5 : 4.2, fill: p.sel ? "#16a34a" : "#2563eb", stroke: "#ffffff", "stroke-width": 2 }));
          kSvg.appendChild(svgEl("text", { x: px, y: py - 9, "text-anchor": "middle", "font-size": p.sel ? "11.5" : "10.5", "font-weight": p.sel ? "800" : "600", fill: p.sel ? "#15803d" : "#334155" }, [p.v + "%"]));
          kSvg.appendChild(svgEl("text", { x: px, y: y0 + 18, "text-anchor": "middle", "font-size": "10.5", "font-weight": p.sel ? "800" : "600", fill: p.sel ? "#15803d" : "#475569" }, [p.k]));
        });

        return el("div", { className: "eff-charts-grid" }, [
          el("div", { className: "eff-chart-box" }, [
            el("div", { className: "eff-chart-title", textContent: "End-to-End Latency ↓ vs. Accuracy ↑ (HR-Bench 4K)" }),
            latSvg
          ]),
          el("div", { className: "eff-chart-box" }, [
            el("div", { className: "eff-chart-title", textContent: "Prefix Token Count K Saturation (UNICBench Hard)" }),
            kSvg
          ])
        ]);
      }

      function buildTable(headers, rows) {
        var theadTr = el("tr");
        headers.forEach(function (h) { theadTr.appendChild(el("th", { textContent: h })); });
        var tbody = el("tbody");
        rows.forEach(function (r) {
          if (r.group) {
            tbody.appendChild(el("tr", { className: "group-row" }, [
              el("td", { colspan: String(headers.length), textContent: r.group })
            ]));
          } else {
            var tr = el("tr", { className: r.ours ? "ours-row" : "" });
            r.cells.forEach(function (c) { tr.appendChild(el("td", { textContent: c })); });
            tbody.appendChild(tr);
          }
        });
        return el("table", { className: "acad-table" }, [el("thead", null, [theadTr]), tbody]);
      }

      var BENCH_TAKEAWAYS = {
        vstar_hr: "With just 4 prefix tokens on a frozen 4B VLM, our deterministic search outperforms 7B full-backbone SFT+RL agents (DeepEyesV2, CodeV, Pixel-Reasoner) across V* Bench (92.0%), HR-Bench 4K (82.1%), and HR-Bench 8K (79.4%).",
        waldo: "While open-weight single-turn VLMs score 0.0% and Claude Opus 4.8 reaches 37.7% on extreme Where's Waldo clutter, steering frozen Gemma-4-26B reaches 53.0% (+15.3%).",
        unic: "Programmatic 3×3 grid decomposition + Turn-3 border deduplication lifts dense counting on UNICBench Hard from 9.9%–15.8% to 64.5% (4B) and 65.5% (26B).",
        vdiff: "Aligned parallel tile comparison achieves 65.9 Micro-F1 and 24.0% Exact-Set on VDiff-Bench-Gen, surpassing Gemini 3.5 Flash (+19.1 F1) and Gemini 3.1 Pro (+38.5 F1).",
        efficiency: "Collapsing variable-horizon RL into 3 parallel turns cuts latency to 2.8s (1.8× faster than DeepEyes-7B, 3.6× faster than ZoomEye) while training only 20.5 KB of prefix parameters on 1.4K trajectories."
      };

      var benchViewer = document.getElementById("bench-viewer");
      function renderBench(key) {
        var nodes = [
          el("div", { className: "bench-summary-banner", textContent: BENCH_TAKEAWAYS[key] })
        ];
        if (key === "vstar_hr") {
          nodes.push(el("div", { className: "chart-wrap" }, [
            buildHorizontalBarsSVG([
              { name: "Ours (Gemma-4-4B, Frozen)", val: 82.1, ours: true },
              { name: "DeepEyesV2 (7B, SFT+RL)", val: 77.9, rl: true },
              { name: "CodeV (7B, SFT+RL)", val: 76.1, rl: true },
              { name: "DeepEyes (7B, RL)", val: 75.1, rl: true },
              { name: "Qwen2.5-VL (32B)", val: 73.9 },
              { name: "Pixel-Reasoner (7B, SFT+RL)", val: 72.9, rl: true },
              { name: "ZoomEye (Tree Search)", val: 69.6, rl: true },
              { name: "GPT-4o", val: 59.0 }
            ], 100, "% (HR-Bench 4K)")
          ]));
          nodes.push(buildTable(
            ["Model", "V* Attr.", "V* Spat.", "V* Overall", "HR-4K FSP", "HR-4K FCP", "HR-4K All", "HR-8K FSP", "HR-8K FCP", "HR-8K All"],
            [
              { group: "General / Direct-Reasoning VLMs" },
              { cells: ["GPT-4o", "–", "–", "66.0", "70.0", "48.0", "59.0", "62.0", "49.0", "55.5"] },
              { cells: ["LLaVA-OneVision (7B)", "75.7", "75.0", "75.4", "72.0", "54.0", "63.0", "67.3", "52.3", "59.8"] },
              { cells: ["Qwen2.5-VL (7B)", "73.9", "67.1", "71.2", "85.2", "52.2", "68.8", "78.8", "51.8", "65.3"] },
              { cells: ["Qwen2.5-VL (32B)", "87.8", "88.1", "87.9", "89.8", "58.0", "73.9", "84.5", "56.3", "70.4"] },
              { group: "Active Visual Search Methods" },
              { cells: ["SEAL", "74.8", "76.3", "75.4", "–", "–", "–", "–", "–", "–"] },
              { cells: ["ZoomEye", "93.9", "85.5", "90.6", "84.3", "55.0", "69.6", "88.5", "50.0", "69.3"] },
              { cells: ["Pixel-Reasoner (7B)", "83.5", "76.3", "80.6", "86.0", "60.3", "72.9", "80.0", "54.3", "66.9"] },
              { cells: ["DeepEyes (7B)", "91.3", "88.2", "90.1", "91.3", "59.0", "75.1", "86.8", "58.5", "72.6"] },
              { cells: ["DeepEyesV2 (7B)", "–", "–", "81.8", "–", "–", "77.9", "–", "–", "73.8"] },
              { cells: ["CodeV (7B)", "–", "–", "84.8", "91.0", "61.3", "76.1", "81.3", "60.3", "71.3"] },
              { ours: true, cells: ["Ours (Gemma-4-4B, 4 Tokens)", "94.2", "88.5", "92.0", "95.5", "68.7", "82.1", "92.4", "66.4", "79.4"] }
            ]
          ));
        } else if (key === "waldo") {
          nodes.push(el("div", { className: "chart-wrap" }, [
            buildHorizontalBarsSVG([
              { name: "Ours (Gemma-4-26B, Frozen)", val: 53.0, ours: true },
              { name: "Claude Opus 4.8", val: 37.7 },
              { name: "GPT-5.5", val: 35.8 },
              { name: "Gemini 3.1 Pro", val: 26.4 },
              { name: "Qwen2.5-VL-32B (Single-Turn)", val: 0.0 },
              { name: "Gemma-4-26B (Single-Turn)", val: 0.0 }
            ], 65, "%")
          ]));
          nodes.push(buildTable(
            ["Model", "Category", "WaldoBench Accuracy (%)"],
            [
              { cells: ["Gemini 3.1 Pro", "Proprietary Frontier", "26.4"] },
              { cells: ["GPT-5.5", "Proprietary Frontier", "35.8"] },
              { cells: ["Claude Opus 4.8", "Proprietary Frontier", "37.7"] },
              { cells: ["Qwen2.5-VL-32B", "Open-Weight Direct", "0.0"] },
              { cells: ["Gemma-4-26B", "Open-Weight Direct", "0.0"] },
              { ours: true, cells: ["Ours (Gemma-4-26B, 4 Tokens)", "Frozen Open-Weight + Prefix", "53.0 (+15.3)"] }
            ]
          ));
        } else if (key === "unic") {
          nodes.push(el("div", { className: "chart-wrap" }, [
            buildHorizontalBarsSVG([
              { name: "Ours (Gemma-4-26B)", val: 65.5, ours: true },
              { name: "Ours (Gemma-4-4B)", val: 64.5, ours: true },
              { name: "Gemini 3.1 Pro", val: 15.8 },
              { name: "Qwen2.5-VL-7B (Latent)", val: 12.6, rl: true },
              { name: "Gemma-4-26B (Direct)", val: 10.1 },
              { name: "Gemma-4-4B (Direct)", val: 9.9 },
              { name: "ViperGPT", val: 5.2 }
            ], 80, "% (Hard)")
          ]));
          nodes.push(buildTable(
            ["Model", "Easy (%)", "Medium (%)", "Hard (%)"],
            [
              { group: "General Multimodal Foundation Models" },
              { cells: ["Gemma-4-4B", "74.4", "27.2", "9.9"] },
              { cells: ["Gemma-4-26B", "76.8", "27.5", "10.1"] },
              { cells: ["Gemini 3.1 Pro", "85.5", "34.0", "15.8"] },
              { group: "Visual Programming & Latent Reasoning" },
              { cells: ["ViperGPT", "84.5", "21.0", "5.2"] },
              { cells: ["Qwen2.5-VL-7B (Latent, SFT+RL)", "83.5", "29.9", "12.6"] },
              { ours: true, cells: ["Ours (Gemma-4-4B, 4 Tokens)", "96.7", "72.1", "64.5"] },
              { ours: true, cells: ["Ours (Gemma-4-26B, 4 Tokens)", "97.2", "72.5", "65.5"] }
            ]
          ));
        } else if (key === "vdiff") {
          nodes.push(el("div", { className: "chart-wrap" }, [
            buildHorizontalBarsSVG([
              { name: "Ours (Gemma-4-26B)*", val: 65.9, ours: true },
              { name: "Gemini 3.5 Flash", val: 46.8 },
              { name: "Gemini 2.5 Flash", val: 29.2 },
              { name: "Gemini 3.1 Pro", val: 27.4 },
              { name: "GPT-5.6 Terra", val: 24.7 },
              { name: "Gemma-4-26B (Direct)*", val: 13.1 }
            ], 80, " Micro-F1")
          ]));
          nodes.push(buildTable(
            ["Model", "Micro-F1", "Exact-Set (%)"],
            [
              { cells: ["LLaVA-OneVision-7B", "7.1", "1.3"] },
              { cells: ["Gemma-4-26B*", "13.1", "6.7"] },
              { cells: ["Qwen3-VL-8B Thinking", "17.3", "2.7"] },
              { cells: ["GPT-5.6 Terra", "24.7", "7.7"] },
              { cells: ["Gemini 3.1 Pro", "27.4", "10.3"] },
              { cells: ["Gemini 2.5 Flash", "29.2", "5.0"] },
              { cells: ["Gemini 3.5 Flash", "46.8", "17.3"] },
              { ours: true, cells: ["Ours (Gemma-4-26B, 4 Tokens)*", "65.9", "24.0"] }
            ]
          ));
          nodes.push(el("div", { className: "table-note", textContent: "* Evaluated on our reproduction, as official VDiff-Bench-Gen data is unreleased; baselines match the official leaderboard within 5% on average." }));
        } else if (key === "efficiency") {
          nodes.push(buildEfficiencyChartsNode());
          nodes.push(el("div", { className: "table-subhead", textContent: "1. End-to-End Inference Latency & Visual Token Budget (HR-Bench 4K)" }));
          nodes.push(buildTable(
            ["Method (HR-Bench 4K)", "Avg. Turns ↓", "Visual Tokens ↓", "End-to-End Latency ↓", "Accuracy (%) ↑"],
            [
              { cells: ["LLaVA-OneVision-7B (Single-Turn Tiling)", "1.0", "8.1K", "0.8s", "63.0"] },
              { cells: ["ZoomEye (Sequential Tree Search)", "13.5", "29.3K", "10.2s", "69.6"] },
              { cells: ["DeepEyes-7B (Sequential RL)", "4.2", "7.0K", "5.1s", "75.1"] },
              { ours: true, cells: ["Ours (Gemma-4-4B, Parallel 3-Turn)", "3.0", "4.6K", "2.8s", "82.1"] }
            ]
          ));
          nodes.push(el("div", { className: "table-subhead", textContent: "2. Prefix Token Count Ablation (K ∈ {0, 1, 2, 4, 8, 16})" }));
          nodes.push(buildTable(
            ["Prefix Length K", "Prefix Size (4B)", "V* Bench (%)", "HR-Bench 4K / 8K (%)", "UNICBench Hard (%)"],
            [
              { cells: ["Text Prompting Only (No Prefix)", "0 KB", "32.1", "35.4 / 30.0", "3.8"] },
              { cells: ["K = 0 (Direct Single-Turn)", "0 KB", "76.6", "70.5 / 67.2", "10.1"] },
              { cells: ["K = 1", "5.1 KB", "87.4", "78.0 / 74.9", "48.7"] },
              { cells: ["K = 2", "10.2 KB", "90.1", "80.4 / 77.6", "58.9"] },
              { ours: true, cells: ["K = 4 (Default)", "20.5 KB", "92.0", "82.1 / 79.4", "65.5"] },
              { cells: ["K = 8", "41.0 KB", "92.3", "82.5 / 79.8", "66.1"] },
              { cells: ["K = 16", "81.9 KB", "92.5", "82.6 / 80.1", "66.4"] }
            ]
          ));
          nodes.push(el("div", { className: "table-note", textContent: "V* Bench and HR-Bench 4K/8K use frozen Gemma-4-4B (20.5 KB at K = 4); UNICBench Hard uses frozen Gemma-4-26B (22.5 KB at K = 4)." }));
          nodes.push(el("div", { className: "table-subhead", textContent: "3. KV-Cache Context Components Ablation (Gemma-4-4B)" }));
          nodes.push(buildTable(
            ["Reused Turn-1 Cache", "Rationale", "Crop Code (Turn 3)", "High-Res Patches (Turn 3)", "V* Bench (%)", "UNICBench Hard (%)"],
            [
              { cells: ["–", "–", "–", "–", "59.2", "40.3"] },
              { cells: ["✓", "–", "✓", "✓", "87.6", "59.6"] },
              { cells: ["✓", "✓", "–", "✓", "91.5", "60.8"] },
              { cells: ["✓", "✓", "✓", "–", "92.0", "64.3"] },
              { ours: true, cells: ["✓", "✓", "✓", "✓", "92.0", "64.5"] }
            ]
          ));
          nodes.push(el("div", { className: "table-subhead", textContent: "4. Training Data & Parameter Efficiency vs. Active Search Baselines" }));
          nodes.push(buildTable(
            ["Method", "Year", "Training", "Backbone Tuned?", "# Samples / # Trajectories"],
            [
              { cells: ["SEAL", "2024", "SFT", "Full Backbone", "387K / 267K"] },
              { cells: ["Pixel-Reasoner (7B)", "2025", "SFT + RL", "Full Backbone", "23K / 8.4K"] },
              { cells: ["DeepEyes (7B)", "2026", "RL", "Full Backbone", "47K / 0"] },
              { cells: ["DeepEyesV2 (7B)", "2026", "SFT + RL", "Full Backbone", "147K / 65K"] },
              { cells: ["Qwen2.5-VL-7B (Latent)", "2026", "SFT + RL", "Full Backbone", "477K / 438K"] },
              { cells: ["CodeV (7B)", "2026", "SFT + RL", "Full Backbone", "391K / 253K"] },
              { ours: true, cells: ["Ours (4 Prefix Tokens)", "2026", "SFT", "100% Frozen (20.5 KB)", "1.4K / 1.4K (140 seeds)"] }
            ]
          ));
        }
        benchViewer.replaceChildren.apply(benchViewer, nodes);
      }

      document.querySelectorAll("[data-bench]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          document.querySelectorAll("[data-bench]").forEach(function (b) { b.classList.toggle("active", b === btn); });
          renderBench(btn.getAttribute("data-bench"));
        });
      });
      renderBench("unic");

      /* =====================================================================
         5. PLUG-AND-PLAY TRANSFER GROUPED CHART
         ===================================================================== */
      (function renderTransferChart() {
        var host = document.getElementById("transfer-chart-container");
        var W = 820, H = 300, left = 58, right = 24, top = 34, bottom = 46;
        var plotW = W - left - right, plotH = H - top - bottom;
        var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", role: "img" });

        [0, 20, 40, 60, 80, 100].forEach(function (tick) {
          var y = top + plotH - (tick / 108) * plotH;
          svg.appendChild(svgEl("line", { x1: left, y1: y, x2: W - right, y2: y, stroke: "#e2e8f0", "stroke-dasharray": tick === 0 ? "none" : "4,4" }));
          svg.appendChild(svgEl("text", { x: left - 8, y: y + 4, "text-anchor": "end", "font-size": "11.5", fill: "#475569" }, [tick + "%"]));
        });

        var models = [
          { name: "Gemma-4-4B†", base: "#5B84B1", top: "#dbeafe", stroke: "#3B5E85" },
          { name: "Gemma-4-26B", base: "#5E9C91", top: "#d1fae5", stroke: "#3D7369" },
          { name: "Qwen2.5-VL-7B", base: "#8C7AA9", top: "#ede9fe", stroke: "#63527F" },
          { name: "Gemini 3.1 Pro", base: "#C98A5B", top: "#ffedd5", stroke: "#996035" }
        ];
        var splits = [
          { label: "Easy Split", vals: [[74.4, 96.7], [76.8, 96.5], [76.2, 96.5], [85.5, 97.5]] },
          { label: "Medium Split", vals: [[27.2, 72.1], [27.5, 71.8], [27.5, 71.3], [34.0, 73.6]] },
          { label: "Hard Split", vals: [[9.9, 64.5], [10.1, 64.0], [9.9, 63.8], [15.8, 66.2]] }
        ];

        var groupW = plotW / 3;
        splits.forEach(function (sp, gi) {
          var gx = left + gi * groupW;
          var barW = 36, gap = 12;
          var totalBarsW = 4 * barW + 3 * gap;
          var startX = gx + (groupW - totalBarsW) / 2;

          sp.vals.forEach(function (pair, mi) {
            var bVal = pair[0], sVal = pair[1], gain = (sVal - bVal).toFixed(1);
            var m = models[mi];
            var x = startX + mi * (barW + gap);
            var yBase = top + plotH - (bVal / 108) * plotH;
            var ySkill = top + plotH - (sVal / 108) * plotH;

            svg.appendChild(svgEl("rect", {
              x: x, y: ySkill, width: barW, height: (yBase - ySkill),
              fill: m.top, stroke: m.stroke, "stroke-width": "1.2"
            }));
            svg.appendChild(svgEl("rect", {
              x: x, y: yBase, width: barW, height: (top + plotH - yBase),
              fill: m.base, stroke: m.stroke, "stroke-width": "1.2"
            }));
            svg.appendChild(svgEl("text", {
              x: x + barW / 2, y: ySkill - 5, "text-anchor": "middle",
              "font-size": "10.5", "font-weight": "700", fill: m.stroke
            }, ["+" + gain]));
          });

          svg.appendChild(svgEl("text", {
            x: gx + groupW / 2, y: H - 16, "text-anchor": "middle",
            "font-size": "13", "font-weight": "700", fill: "#0f172a"
          }, [sp.label]));
        });

        var lx = left + 10;
        models.forEach(function (m, idx) {
          var ox = lx + idx * 145;
          svg.appendChild(svgEl("rect", { x: ox, y: 8, width: 12, height: 12, rx: 2, fill: m.base, stroke: m.stroke }));
          svg.appendChild(svgEl("text", { x: ox + 17, y: 18, "font-size": "11.5", "font-weight": "600", fill: "#1e293b" }, [m.name]));
        });
        svg.appendChild(svgEl("text", { x: W - right, y: 18, "text-anchor": "end", "font-size": "11", fill: "#64748b" }, ["Solid = Direct VLM · Top = +Our 4B Crops"]));

        host.replaceChildren(svg);
      })();

      /* Sticky Section Nav + Straight Scroll Progress Bar (viewport-relative, works in all containers) */
      var navLinks = Array.prototype.slice.call(document.querySelectorAll("#section-nav a"));
      var navSections = navLinks.map(function (a) {
        return document.getElementById((a.getAttribute("href") || "").slice(1));
      });
      var navSlot = document.getElementById("section-nav-slot");
      var navWrap = document.getElementById("section-nav-wrap");
      var waldoScrollFill = document.getElementById("waldo-scroll-fill");
      function updateActiveNav() {
        if (navSlot && navWrap) {
          var slotTop = navSlot.getBoundingClientRect().top;
          navWrap.classList.toggle("is-pinned", slotTop <= 0);
        }
        var activeIdx = 0;
        navSections.forEach(function (sec, idx) {
          if (sec && sec.getBoundingClientRect().top <= 130) activeIdx = idx;
        });
        navLinks.forEach(function (a, idx) { a.classList.toggle("active", idx === activeIdx); });
        if (waldoScrollFill) {
          var bodyRect = document.body.getBoundingClientRect();
          var scrolled = Math.max(0, -bodyRect.top);
          var docH = Math.max(1, bodyRect.height - window.innerHeight);
          var pct = Math.max(0, Math.min(1, scrolled / docH));
          waldoScrollFill.setAttribute("width", (pct * 1000).toFixed(1));
        }
      }
      document.addEventListener("scroll", updateActiveNav, { capture: true, passive: true });
      window.addEventListener("scroll", updateActiveNav, { passive: true });
      window.addEventListener("resize", updateActiveNav, { passive: true });
      updateActiveNav();
      navLinks.forEach(function (a, idx) {
        a.addEventListener("click", function () {
          navLinks.forEach(function (x, j) { x.classList.toggle("active", j === idx); });
        });
      });

      /* Playful Title Beanie Easter Egg ([s1][s2][s3][s4] · 20.5 KB) */
      var logoEaster = document.getElementById("waldo-logo-easter");
      var logoTokenPop = document.getElementById("logo-token-pop");
      var logoPopTimer = null;
      function triggerBeanieEasterEgg() {
        if (!logoEaster || !logoTokenPop) return;
        logoEaster.classList.remove("hop");
        void logoEaster.offsetWidth;
        logoEaster.classList.add("hop");
        logoTokenPop.classList.add("pop-show");
        if (logoPopTimer) clearTimeout(logoPopTimer);
        logoPopTimer = setTimeout(function () {
          logoTokenPop.classList.remove("pop-show");
        }, 2600);
      }
      if (logoEaster) {
        logoEaster.addEventListener("click", triggerBeanieEasterEgg);
        logoEaster.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            triggerBeanieEasterEgg();
          }
        });
      }

      /* Footer 15px Actual-Scale Mini-Waldo Toggle */
      var footerWaldo = document.getElementById("footer-waldo-peek");
      if (footerWaldo) {
        footerWaldo.addEventListener("click", function () {
          footerWaldo.classList.toggle("found");
        });
      }

      /* Graceful PDF button fallback inside sandboxed srcdoc preview */
      var pdfBtn = document.getElementById("btn-paper-pdf");
      if (pdfBtn && window.location.protocol === "about:") {
        pdfBtn.removeAttribute("target");
        pdfBtn.setAttribute("href", "#abstract");
      }

      /* Copy BibTeX */
      var copyBtn = document.getElementById("copy-bibtex-btn");
      var bibCode = document.getElementById("bibtex-code");
      copyBtn.addEventListener("click", function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(bibCode.textContent || "").then(function () {
            copyBtn.textContent = "Copied!";
            setTimeout(function () { copyBtn.textContent = "Copy BibTeX"; }, 1800);
          });
        }
      });
    })();
