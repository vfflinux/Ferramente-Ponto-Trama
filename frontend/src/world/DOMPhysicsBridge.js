// ==========================================================================
// PONTO & TRAMA — FÍSICA DE DOM COM CONTINUIDADE BIOLÓGICA (DOMPhysicsBridge.js v2)
// Regras Invioláveis de Segurança Técnica (Seção 6.1):
// - Manipula EXCLUSIVAMENTE: transform, box-shadow, filter, border-color e transition.
// - PROIBIÇÃO ABSOLUTA de alterar width, height, margin, padding ou position.
// - Zero Layout Shift (CLS = 0) e 100% de responsividade a cliques do usuário.
// - Recuperação e auto-limpeza obrigatórias de estilos inline ao término de cada ação.
//
// As 7 Ações Físicas do Habitat com Gatilho e Desfecho Biológico (Seção 6.2):
//   1. TENSION_BRIDGE (Argiope, Joro, Ñanduobyeté)
//   2. HEAVY_SHOVE / SEISMIC_STEP (Tarântula Golias)
//   3. SILK_TUG_PENDULUM (Ñanduobyeté, Filhote)
//   4. CHAIN_HOP_RECOIL (Papa-Moscas, Pavão)
//   5. SILK_VEIL_DRAPE (Joro, Argiope)
//   6. COURTSHIP_STAGE_LIFT (Aranha-Pavão)
//   7. THREAT_SHOCKWAVE (Tarântula Golias)
// ==========================================================================

(function initDOMPhysicsBridgeModule(root) {
  "use strict";

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    const t = lenSq > 1e-8 ? clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1) : 0;
    return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
  }

  function isSafeTargetElement(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    const tag = el.tagName;
    if (tag === "HTML" || tag === "BODY" || tag === "CANVAS" || tag === "INPUT" || tag === "TEXTAREA") {
      return false;
    }
    if (typeof document !== "undefined" && document.activeElement === el) {
      return false;
    }
    if (el.closest("[data-spider-overlay='true'], .camada-aranhas-atelie, #aranhas-debug-hud")) {
      return false;
    }
    return true;
  }

  class DOMPhysicsBridge {
    constructor(options = {}) {
      this.overlayContainer = options.overlayContainer || null;
      this.onSeismicShockwave = typeof options.onSeismicShockwave === "function" ? options.onSeismicShockwave : null;

      // Snapshot original dos 5 estilos permitidos para restauração 100% fiel
      // Map<Element, { transform, boxShadow, filter, borderColor, transition, refs, timer }>
      this._styledElements = new Map();

      // Instâncias de efeitos ativos com ciclo de vida contínuo
      this.activeBridges = []; // TENSION_BRIDGE
      this.activePendulums = new Map(); // spiderUid -> SILK_TUG_PENDULUM
      this.activeVeils = []; // SILK_VEIL_DRAPE
      this.activeStages = new Map(); // spiderUid -> COURTSHIP_STAGE_LIFT
      this._seismicActiveEls = new Map(); // Element -> releaseTimestampMs
    }

    setOverlayContainer(el) {
      this.overlayContainer = el;
    }

    _acquireElement(el) {
      if (!isSafeTargetElement(el)) return null;
      let rec = this._styledElements.get(el);
      if (!rec) {
        rec = {
          transform: el.style.transform || "",
          boxShadow: el.style.boxShadow || "",
          filter: el.style.filter || "",
          borderColor: el.style.borderColor || "",
          transition: el.style.transition || "",
          refs: 0,
          cleanupTimer: null
        };
        this._styledElements.set(el, rec);
        el.setAttribute("data-spider-phys", "true");
      }
      if (rec.cleanupTimer) {
        clearTimeout(rec.cleanupTimer);
        rec.cleanupTimer = null;
      }
      rec.refs += 1;
      return rec;
    }

    _applyVisualStyle(el, styles) {
      if (!isSafeTargetElement(el)) return;
      if (!this._styledElements.has(el)) {
        this._acquireElement(el);
      }
      const base = this._styledElements.get(el);
      if (styles.transition !== undefined) {
        el.style.transition = styles.transition;
      }
      if (styles.transform !== undefined) {
        const prefix = base && base.transform ? `${base.transform} ` : "";
        el.style.transform = styles.transform ? `${prefix}${styles.transform}` : base ? base.transform : "";
      }
      if (styles.boxShadow !== undefined) {
        el.style.boxShadow = styles.boxShadow || (base ? base.boxShadow : "");
      }
      if (styles.filter !== undefined) {
        el.style.filter = styles.filter || (base ? base.filter : "");
      }
      if (styles.borderColor !== undefined) {
        el.style.borderColor = styles.borderColor || (base ? base.borderColor : "");
      }
    }

    _releaseElement(el, easeDurationMs = 450) {
      const rec = this._styledElements.get(el);
      if (!rec) return;
      rec.refs = Math.max(0, rec.refs - 1);
      if (rec.refs > 0) return;

      if (!el.isConnected) {
        this._styledElements.delete(el);
        return;
      }

      if (easeDurationMs > 0) {
        el.style.transition = `transform ${easeDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow ${easeDurationMs}ms ease-out, border-color ${easeDurationMs}ms ease-out, filter ${easeDurationMs}ms ease-out`;
        el.style.transform = rec.transform;
        el.style.boxShadow = rec.boxShadow;
        el.style.filter = rec.filter;
        el.style.borderColor = rec.borderColor;
        rec.cleanupTimer = setTimeout(() => {
          if (el.isConnected) {
            el.style.transition = rec.transition;
            el.style.transform = rec.transform;
            el.style.boxShadow = rec.boxShadow;
            el.style.filter = rec.filter;
            el.style.borderColor = rec.borderColor;
            el.removeAttribute("data-spider-phys");
          }
          this._styledElements.delete(el);
        }, easeDurationMs + 40);
      } else {
        el.style.transition = rec.transition;
        el.style.transform = rec.transform;
        el.style.boxShadow = rec.boxShadow;
        el.style.filter = rec.filter;
        el.style.borderColor = rec.borderColor;
        el.removeAttribute("data-spider-phys");
        this._styledElements.delete(el);
      }
    }

    _createOverlaySvg(extraClass = "") {
      if (!this.overlayContainer || typeof document === "undefined") return null;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", `aranha-fio-dinamico ${extraClass}`.trim());
      svg.setAttribute("aria-hidden", "true");
      svg.style.pointerEvents = "none";
      this.overlayContainer.appendChild(svg);
      return svg;
    }

    // ========================================================================
    // 1. TENSION_BRIDGE (Argiope, Joro, Ñanduobyeté)
    // Gatilho: nestDrive > 65 e silkReserve > 35 em vão sólido calmo (70–260 px).
    // Efeito: tração convergente nos 2 cards (translateX(±2px) + rotate(±0.4deg)).
    // Término: relaxa em ease-out (600–900ms) ao fixar o nó; snap-back elástico se
    // o cursor cortar o fio; ou desfaz ao migrar.
    // ========================================================================
    startTensionBridge(spiderUid, speciesId, gap) {
      if (!gap || !gap.anchorA || !gap.anchorB) return null;
      const elA = isSafeTargetElement(gap.anchorA.el) ? gap.anchorA.el : null;
      const elB = isSafeTargetElement(gap.anchorB.el) ? gap.anchorB.el : null;
      if (!elA && !elB) return null;

      // Evita duplicar ponte no mesmo vão
      if (this.activeBridges.some((b) => b.gapId === gap.id)) return null;

      if (elA) this._acquireElement(elA);
      if (elB) this._acquireElement(elB);

      const isGolden = speciesId === "aranha_joro";
      const svg = this._createOverlaySvg(isGolden ? "fio-seda-dourada" : "");
      let path = null;
      if (svg) {
        path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", isGolden ? "#F6DA78" : "currentColor");
        path.setAttribute("stroke-width", "1.45");
        path.setAttribute("stroke-linecap", "round");
        path.style.opacity = "0.72";
        svg.appendChild(path);
      }

      const bridge = {
        spiderUid,
        speciesId,
        gapId: gap.id,
        orientation: gap.orientation || "horizontal",
        ax: gap.anchorA.x,
        ay: gap.anchorA.y,
        bx: gap.anchorB.x,
        by: gap.anchorB.y,
        elA,
        elB,
        svg,
        path,
        phase: "pulling", // "pulling" | "knotted_relax" | "snap_back" | "done"
        elapsed: 0,
        pullDuration: 1.8 + Math.random() * 0.8,
        relaxDurationMs: Math.round(620 + Math.random() * 260)
      };

      this.activeBridges.push(bridge);
      return bridge;
    }

    _cutBridgeElastic(bridge) {
      if (bridge.phase === "snap_back" || bridge.phase === "done") return;
      bridge.phase = "snap_back";
      bridge.elapsed = 0;
      const isHoriz = bridge.orientation === "horizontal";
      // Snap-back elástico no sentido oposto à tração quando o cursor corta o fio!
      const txA = isHoriz ? "translateX(-1.6px) rotate(-0.3deg)" : "translateY(-1.6px) rotate(-0.3deg)";
      const txB = isHoriz ? "translateX(1.6px) rotate(0.3deg)" : "translateY(1.6px) rotate(0.3deg)";
      if (bridge.elA) {
        this._applyVisualStyle(bridge.elA, {
          transition: "transform 130ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          transform: txA
        });
      }
      if (bridge.elB) {
        this._applyVisualStyle(bridge.elB, {
          transition: "transform 130ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          transform: txB
        });
      }
      if (bridge.svg) {
        bridge.svg.style.transition = "opacity 220ms ease-out";
        bridge.svg.style.opacity = "0";
      }
    }

    _finishBridge(bridge, easeMs) {
      if (bridge.phase === "done") return;
      bridge.phase = "done";
      if (bridge.elA) this._releaseElement(bridge.elA, easeMs);
      if (bridge.elB) this._releaseElement(bridge.elB, easeMs);
      if (bridge.svg) {
        const s = bridge.svg;
        s.style.transition = "opacity 320ms ease-out";
        s.style.opacity = "0";
        setTimeout(() => s.remove(), 350);
      }
    }

    // ========================================================================
    // 2. HEAVY_SHOVE / SEISMIC_STEP (Tarântula Golias)
    // Gatilho: hunger > 55 em bote apoiado no bloco ou caminhada pesada na sidebar.
    // Efeito: empurrão amortecido (translate(±4px, 2px)) + onda de 1px na sidebar.
    // Término: desliza devagar com atrito (500–800ms); itens sobem quando patas saem.
    // ========================================================================
    triggerHeavyShove(blockEl, lungeDirX = 1, lungeDirY = 0) {
      if (!isSafeTargetElement(blockEl)) return false;
      this._acquireElement(blockEl);
      const pushX = clamp(-lungeDirX * 4.0, -4.0, 4.0);
      const pushY = clamp(2.0 - lungeDirY * 1.2, 1.2, 2.8);
      this._applyVisualStyle(blockEl, {
        transition: "transform 110ms cubic-bezier(0.18, 0.89, 0.32, 1.15)",
        transform: `translate(${pushX.toFixed(2)}px, ${pushY.toFixed(2)}px)`
      });
      const frictionMs = Math.round(520 + Math.random() * 260);
      setTimeout(() => {
        this._releaseElement(blockEl, frictionMs);
      }, 135);
      return true;
    }

    triggerSeismicStep(sidebarItemEls = []) {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      for (let i = 0; i < sidebarItemEls.length && i < 3; i++) {
        const item = sidebarItemEls[i];
        const el = item && item.el ? item.el : item;
        if (!isSafeTargetElement(el)) continue;
        if (!this._seismicActiveEls.has(el)) {
          this._acquireElement(el);
          this._applyVisualStyle(el, {
            transition: "transform 140ms ease-out",
            transform: "translateY(1px)"
          });
        }
        this._seismicActiveEls.set(el, now + 260);
      }
    }

    // ========================================================================
    // 3. SILK_TUG_PENDULUM (Ñanduobyeté, Filhote)
    // Gatilho: descer de nível (curiosity > 60 ou fuga) com silkReserve > 25.
    // Efeito: botão/tag inclina em sincronia com pêndulo de rapel (rotate(±1.2deg)).
    // Término: alivia em 2 micro-oscilações ao soltar no solo ou zera ao subir.
    // ========================================================================
    updateSilkPendulum(spiderUid, anchorEl, pendulumAngleDeg, isClimbingUp = false) {
      let state = this.activePendulums.get(spiderUid);
      if (!state) {
        if (!isSafeTargetElement(anchorEl)) return;
        this._acquireElement(anchorEl);
        state = { el: anchorEl, angle: 0, releasing: false };
        this.activePendulums.set(spiderUid, state);
      }
      if (state.releasing || !state.el.isConnected) return;
      const dampFactor = isClimbingUp ? 0.45 : 1.0;
      const tilt = clamp(pendulumAngleDeg * 0.11 * dampFactor, -1.2, 1.2);
      state.angle = tilt;
      this._applyVisualStyle(state.el, {
        transition: "transform 75ms linear",
        transform: `rotate(${tilt.toFixed(2)}deg)`
      });
    }

    endSilkPendulum(spiderUid, releasedAtGround = true) {
      const state = this.activePendulums.get(spiderUid);
      if (!state) return;
      this.activePendulums.delete(spiderUid);
      const el = state.el;
      if (!el || !el.isConnected) return;

      if (releasedAtGround && Math.abs(state.angle) > 0.15) {
        // Alivia em 2 micro-oscilações elásticas antes de repousar em zero
        const sign = state.angle >= 0 ? -1 : 1;
        this._applyVisualStyle(el, {
          transition: "transform 150ms ease-out",
          transform: `rotate(${(sign * 0.62).toFixed(2)}deg)`
        });
        setTimeout(() => {
          if (!el.isConnected) return;
          this._applyVisualStyle(el, {
            transition: "transform 140ms ease-out",
            transform: `rotate(${(-sign * 0.24).toFixed(2)}deg)`
          });
          setTimeout(() => {
            this._releaseElement(el, 220);
          }, 145);
        }, 155);
      } else {
        this._releaseElement(el, 320);
      }
    }

    // ========================================================================
    // 4. CHAIN_HOP_RECOIL (Papa-Moscas, Pavão)
    // Gatilho: perseguição ativa, fuga ou conquista de ponto alto em sequência.
    // Efeito: rebote elástico em cascata nos botões sucessivos de pouso.
    // Término: último botão completa ciclo elástico no pouso ou em fadiga.
    // ========================================================================
    triggerHopRecoil(buttonOrCardEl, intensity = 1.0) {
      if (!isSafeTargetElement(buttonOrCardEl)) return false;
      // Limita ao tamanho razoável de botão/card pequeno para ficar delicado e natural
      const rect = buttonOrCardEl.getBoundingClientRect();
      if (rect.width > 460 && rect.height > 280) return false;

      this._acquireElement(buttonOrCardEl);
      const dip = clamp(2.1 * intensity, 1.0, 2.8);
      this._applyVisualStyle(buttonOrCardEl, {
        transition: "transform 95ms cubic-bezier(0.22, 1, 0.36, 1)",
        transform: `translateY(${dip.toFixed(2)}px) scale(0.993)`
      });
      setTimeout(() => {
        if (!buttonOrCardEl.isConnected) {
          this._releaseElement(buttonOrCardEl, 0);
          return;
        }
        this._applyVisualStyle(buttonOrCardEl, {
          transition: "transform 135ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          transform: `translateY(${(-dip * 0.38).toFixed(2)}px) scale(1.002)`
        });
        setTimeout(() => {
          this._releaseElement(buttonOrCardEl, 210);
        }, 140);
      }, 100);
      return true;
    }

    // ========================================================================
    // 5. SILK_VEIL_DRAPE (Joro, Argiope)
    // Gatilho: silêncio prolongado (SERENE > 40s), safety > 80, nestDrive > 50.
    // Efeito: fios tecidos progressivamente + brilho acetinado na borda do card.
    // Término: rompe com recolhimento (250ms) e micro-tremor ao clique, ou desvanece.
    // ========================================================================
    startSilkVeilDrape(spiderUid, speciesId, cardBlock, onBrokenCallback = null) {
      if (!cardBlock || !isSafeTargetElement(cardBlock.el)) return null;
      if (this.activeVeils.some((v) => v.el === cardBlock.el)) return null;

      const el = cardBlock.el;
      this._acquireElement(el);

      const isGolden = speciesId === "aranha_joro";
      const glowColor = isGolden ? "rgba(246, 218, 120, 0.26)" : "rgba(226, 232, 240, 0.24)";
      const borderTint = isGolden ? "rgba(246, 218, 120, 0.52)" : "rgba(203, 213, 225, 0.48)";

      const svg = this._createOverlaySvg(isGolden ? "fio-seda-dourada" : "");
      let path = null;
      if (svg) {
        path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", isGolden ? "#F6DA78" : "currentColor");
        path.setAttribute("stroke-width", "1.1");
        path.setAttribute("stroke-linecap", "round");
        path.style.opacity = "0.52";
        svg.appendChild(path);
      }

      const veil = {
        spiderUid,
        speciesId,
        el,
        rectSnapshot: { left: cardBlock.left, top: cardBlock.top, right: cardBlock.right, bottom: cardBlock.bottom },
        glowColor,
        borderTint,
        svg,
        path,
        progress: 0,
        elapsed: 0,
        maxLife: 18 + Math.random() * 10,
        phase: "weaving", // "weaving" | "fading" | "snapped" | "done"
        onBrokenCallback
      };

      this.activeVeils.push(veil);
      return veil;
    }

    _ruptureVeilByClick(veil) {
      if (veil.phase === "snapped" || veil.phase === "done") return;
      veil.phase = "snapped";
      if (typeof veil.onBrokenCallback === "function") {
        veil.onBrokenCallback();
      }
      // Recolhimento rápido dos fios (250ms) + micro-tremor de 1px no card clicado
      if (veil.svg) {
        const s = veil.svg;
        s.style.transition = "opacity 250ms ease-out, transform 250ms ease-in";
        s.style.opacity = "0";
        setTimeout(() => s.remove(), 270);
        veil.svg = null;
      }
      if (veil.el && veil.el.isConnected) {
        this._applyVisualStyle(veil.el, {
          transition: "transform 70ms linear, box-shadow 220ms ease-out, border-color 220ms ease-out",
          transform: "translateX(1px)",
          boxShadow: "",
          borderColor: ""
        });
        setTimeout(() => {
          if (veil.el.isConnected) {
            this._applyVisualStyle(veil.el, {
              transition: "transform 70ms linear",
              transform: "translateX(-0.8px)"
            });
          }
          setTimeout(() => {
            veil.phase = "done";
            this._releaseElement(veil.el, 180);
          }, 75);
        }, 75);
      } else {
        veil.phase = "done";
      }
    }

    _fadeOutVeil(veil) {
      if (veil.phase === "fading" || veil.phase === "snapped" || veil.phase === "done") return;
      veil.phase = "done";
      if (veil.svg) {
        const s = veil.svg;
        s.style.transition = "opacity 650ms ease-out";
        s.style.opacity = "0";
        setTimeout(() => s.remove(), 680);
      }
      if (veil.el) {
        this._releaseElement(veil.el, 680);
      }
    }

    // ========================================================================
    // 6. COURTSHIP_STAGE_LIFT (Aranha-Pavão)
    // Gatilho: dança de cortejo validada com plateia ou cursor calmo.
    // Efeito: elevação sutil (translateY(-2px)) + aura iridescente pulsante.
    // Término: desce suavemente ao fechar o leque; apaga imediato se assustada.
    // ========================================================================
    updateCourtshipStage(spiderUid, stageEl, pulseTimeSec) {
      let st = this.activeStages.get(spiderUid);
      if (!st) {
        if (!isSafeTargetElement(stageEl)) return;
        this._acquireElement(stageEl);
        st = { el: stageEl };
        this.activeStages.set(spiderUid, st);
      }
      if (!st.el.isConnected) return;
      const pulse = 0.5 + 0.5 * Math.sin(pulseTimeSec * 5.2);
      const alphaCyan = (0.14 + pulse * 0.14).toFixed(3);
      const alphaAmber = (0.08 + (1 - pulse) * 0.12).toFixed(3);
      this._applyVisualStyle(st.el, {
        transition: "transform 240ms ease-out, box-shadow 180ms linear",
        transform: "translateY(-2px)",
        boxShadow: `0 6px 18px rgba(0, 229, 255, ${alphaCyan}), 0 0 12px rgba(255, 183, 3, ${alphaAmber})`
      });
    }

    endCourtshipStage(spiderUid, startled = false) {
      const st = this.activeStages.get(spiderUid);
      if (!st) return;
      this.activeStages.delete(spiderUid);
      // Desce suavemente (650ms) por cansaço/fim da dança, ou apaga rápido (120ms) no susto!
      this._releaseElement(st.el, startled ? 120 : 650);
    }

    // ========================================================================
    // 7. THREAT_SHOCKWAVE (Tarântula Golias)
    // Gatilho: provocação repetida do cursor (safety < 40, adrenaline > 65).
    // Efeito: micro-vibração curta (±1.5px) + onda sísmica para outras aranhas.
    // Término: vibração dissipa em 2–3 ciclos amortecidos (460ms).
    // ========================================================================
    triggerThreatShockwave(originX, originY, nearbyBlocks = [], sourceSpiderUid = null) {
      const affected = [];
      for (let i = 0; i < nearbyBlocks.length; i++) {
        const b = nearbyBlocks[i];
        const cx = Math.max(b.left, Math.min(b.right, originX));
        const cy = Math.max(b.top, Math.min(b.bottom, originY));
        if (Math.hypot(cx - originX, cy - originY) <= 230 && isSafeTargetElement(b.el)) {
          affected.push(b.el);
          if (affected.length >= 3) break;
        }
      }

      for (let i = 0; i < affected.length; i++) {
        const el = affected[i];
        this._acquireElement(el);
        // 3 ciclos amortecidos (±1.5px -> ±0.9px -> ±0.4px -> 0)
        this._applyVisualStyle(el, {
          transition: "transform 65ms linear",
          transform: "translate(1.5px, -1.0px)"
        });
        setTimeout(() => {
          if (!el.isConnected) return;
          this._applyVisualStyle(el, {
            transition: "transform 75ms linear",
            transform: "translate(-1.1px, 0.8px)"
          });
          setTimeout(() => {
            if (!el.isConnected) return;
            this._applyVisualStyle(el, {
              transition: "transform 85ms ease-out",
              transform: "translate(0.5px, -0.3px)"
            });
            setTimeout(() => {
              this._releaseElement(el, 220);
            }, 90);
          }, 80);
        }, 70);
      }

      if (this.onSeismicShockwave) {
        this.onSeismicShockwave(originX, originY, sourceSpiderUid);
      }
      return affected.length;
    }

    /**
     * Notifica clique do usuário para romper véus de seda (SILK_VEIL_DRAPE) próximos
     */
    notifyUserClick(clickX, clickY, targetEl = null) {
      for (let i = this.activeVeils.length - 1; i >= 0; i--) {
        const v = this.activeVeils[i];
        if (v.phase === "done" || v.phase === "snapped") continue;
        const r = v.rectSnapshot;
        const hitEl = targetEl && v.el && (v.el === targetEl || v.el.contains(targetEl));
        const nearRect =
          Number.isFinite(clickX) &&
          clickX >= r.left - 24 &&
          clickX <= r.right + 24 &&
          clickY >= r.top - 24 &&
          clickY <= r.bottom + 24;
        if (hitEl || nearRect) {
          this._ruptureVeilByClick(v);
        }
      }
    }

    /**
     * Libera imediatamente qualquer efeito contínuo associado a uma aranha que saiu/migrou
     */
    releaseSpiderEffects(spiderUid) {
      if (this.activePendulums.has(spiderUid)) {
        this.endSilkPendulum(spiderUid, false);
      }
      if (this.activeStages.has(spiderUid)) {
        this.endCourtshipStage(spiderUid, false);
      }
      for (let i = 0; i < this.activeBridges.length; i++) {
        const b = this.activeBridges[i];
        if (b.spiderUid === spiderUid && b.phase === "pulling") {
          this._finishBridge(b, b.relaxDurationMs);
        }
      }
      for (let i = 0; i < this.activeVeils.length; i++) {
        const v = this.activeVeils[i];
        if (v.spiderUid === spiderUid && v.phase === "weaving") {
          this._fadeOutVeil(v);
        }
      }
    }

    /**
     * Atualização contínua por frame (TENSION_BRIDGE, SILK_VEIL_DRAPE e SEISMIC_STEP)
     */
    update(dtRaw, cursorState = null) {
      const dt = clamp(dtRaw, 0.001, 0.05);
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();

      // 1. Libera itens da sidebar cujo passo sísmico da Golias já passou
      if (this._seismicActiveEls.size > 0) {
        for (const [el, releaseAt] of this._seismicActiveEls.entries()) {
          if (now >= releaseAt) {
            this._seismicActiveEls.delete(el);
            this._releaseElement(el, 260);
          }
        }
      }

      // 2. Atualiza pontes de tração (TENSION_BRIDGE)
      for (let i = this.activeBridges.length - 1; i >= 0; i--) {
        const b = this.activeBridges[i];
        b.elapsed += dt;

        if (b.phase === "pulling") {
          // Verifica se o cursor rápido cortou o fio da ponte
          if (cursorState && cursorState.ativo && (cursorState.speed || 0) > 220) {
            const dSeg = pointToSegmentDist(cursorState.x, cursorState.y, b.ax, b.ay, b.bx, b.by);
            if (dSeg < 18) {
              this._cutBridgeElastic(b);
              continue;
            }
          }

          const p = clamp(b.elapsed / b.pullDuration, 0, 1);
          const pullPx = (2.0 * Math.sin(p * Math.PI * 0.5)).toFixed(2);
          const rotDeg = (0.4 * Math.sin(p * Math.PI * 0.5)).toFixed(2);
          const isHoriz = b.orientation === "horizontal";

          if (b.elA) {
            this._applyVisualStyle(b.elA, {
              transition: "transform 120ms ease-out",
              transform: isHoriz
                ? `translateX(${pullPx}px) rotate(${rotDeg}deg)`
                : `translateY(${pullPx}px) rotate(${rotDeg}deg)`
            });
          }
          if (b.elB) {
            this._applyVisualStyle(b.elB, {
              transition: "transform 120ms ease-out",
              transform: isHoriz
                ? `translateX(-${pullPx}px) rotate(-${rotDeg}deg)`
                : `translateY(-${pullPx}px) rotate(-${rotDeg}deg)`
            });
          }
          if (b.path) {
            const sag = (1 - p * 0.65) * 12;
            const mx = (b.ax + b.bx) * 0.5;
            const my = (b.ay + b.by) * 0.5 + sag;
            const curX = b.ax + (b.bx - b.ax) * Math.min(1, p * 1.25);
            const curY = b.ay + (b.by - b.ay) * Math.min(1, p * 1.25);
            b.path.setAttribute("d", `M${b.ax.toFixed(1)} ${b.ay.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${curX.toFixed(1)} ${curY.toFixed(1)}`);
          }

          // Nó fixado: relaxa suavemente em ease-out (600–900ms)!
          if (b.elapsed >= b.pullDuration) {
            this._finishBridge(b, b.relaxDurationMs);
            this.activeBridges.splice(i, 1);
          }
        } else if (b.phase === "snap_back") {
          if (b.elapsed >= 0.16) {
            this._finishBridge(b, 260);
            this.activeBridges.splice(i, 1);
          }
        } else if (b.phase === "done") {
          this.activeBridges.splice(i, 1);
        }
      }

      // 3. Atualiza véus de seda (SILK_VEIL_DRAPE)
      for (let i = this.activeVeils.length - 1; i >= 0; i--) {
        const v = this.activeVeils[i];
        v.elapsed += dt;
        if (v.phase === "weaving") {
          v.progress = clamp(v.elapsed / 3.2, 0, 1);
          if (v.el && v.el.isConnected) {
            this._applyVisualStyle(v.el, {
              transition: "box-shadow 400ms ease-out, border-color 400ms ease-out",
              boxShadow: `inset 0 0 ${Math.round(10 * v.progress)}px ${v.glowColor}`,
              borderColor: v.borderTint
            });
          }
          if (v.path) {
            const r = v.rectSnapshot;
            const span = 46 * v.progress;
            const d =
              `M${(r.right - span).toFixed(1)} ${r.top.toFixed(1)} Q${(r.right - 8).toFixed(1)} ${(r.top + 8).toFixed(1)} ${r.right.toFixed(1)} ${(r.top + span).toFixed(1)} ` +
              `M${(r.right - span * 0.72).toFixed(1)} ${r.top.toFixed(1)} Q${(r.right - 5).toFixed(1)} ${(r.top + 5).toFixed(1)} ${r.right.toFixed(1)} ${(r.top + span * 0.72).toFixed(1)}`;
            v.path.setAttribute("d", d);
          }
          if (v.elapsed >= v.maxLife) {
            this._fadeOutVeil(v);
            this.activeVeils.splice(i, 1);
          }
        } else if (v.phase === "done") {
          this.activeVeils.splice(i, 1);
        }
      }
    }

    /**
     * Limpeza total obrigatória (ex.: modo desligado ou troca de configuração)
     */
    cleanupAll() {
      for (let i = 0; i < this.activeBridges.length; i++) {
        if (this.activeBridges[i].svg) this.activeBridges[i].svg.remove();
      }
      this.activeBridges.length = 0;

      for (let i = 0; i < this.activeVeils.length; i++) {
        if (this.activeVeils[i].svg) this.activeVeils[i].svg.remove();
      }
      this.activeVeils.length = 0;

      this.activePendulums.clear();
      this.activeStages.clear();
      this._seismicActiveEls.clear();

      for (const [el, rec] of this._styledElements.entries()) {
        if (rec.cleanupTimer) clearTimeout(rec.cleanupTimer);
        if (el.isConnected) {
          el.style.transition = rec.transition;
          el.style.transform = rec.transform;
          el.style.boxShadow = rec.boxShadow;
          el.style.filter = rec.filter;
          el.style.borderColor = rec.borderColor;
          el.removeAttribute("data-spider-phys");
        }
      }
      this._styledElements.clear();
    }
  }

  root.DOMPhysicsBridge = DOMPhysicsBridge;
})(typeof globalThis !== "undefined" ? globalThis : window);
