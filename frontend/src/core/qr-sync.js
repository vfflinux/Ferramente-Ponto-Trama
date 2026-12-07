// ==========================================================================
// PONTO & TRAMA — MOTOR QR CODE & SINCRONIZAÇÃO WI-FI (100% OFFLINE)
// - Leitor de QR Code em câmera ao vivo ou imagem:
//     1) Usa `BarcodeDetector` nativo (Chromium / Android WebView moderno)
//     2) Fallback ISO/IEC 18004 puro em Canvas 2D (Finder 1:1:3:1:1 + Homografia
//        perspectiva + Reed-Solomon GF(256)) para WebKit2GTK Ubuntu e WebViews
//        sem Google Play Services.
// - Gerador de QR Code SVG 100% offline em JS puro (Versões 1 a 15, ECC-M/L)
//   para exibir QR de sincronização inclusive no site estático / PWA.
// - Ponte HTTP LAN unificada (usa `PontoETramaAndroid.requisitarSyncLan` no APK
//   e `fetch` local nos navegadores).
// ==========================================================================

const QRSyncPT = (() => {
  // --------------------------------------------------------------------------
  // 1. ÁLGEBRA DE GALOIS GF(256) (polinômio 0x11D) — COMPARTILHADA ENCODE/DECODE
  // --------------------------------------------------------------------------
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function gfDiv(a, b) {
    if (b === 0) throw new Error("Divisão por zero em GF(256)");
    if (a === 0) return 0;
    return GF_EXP[(GF_LOG[a] + 255 - GF_LOG[b]) % 255];
  }

  function gfPow(a, n) {
    return GF_EXP[(GF_LOG[a] * n) % 255];
  }

  function gfInv(a) {
    return GF_EXP[255 - GF_LOG[a]];
  }

  // Tabela QR ECC-M (versões 1 a 10): [totalCW, ecPorBloco, b1, d1, b2, d2]
  const QR_TABELA_M = {
    1: [26, 10, 1, 16, 0, 0],
    2: [44, 16, 1, 28, 0, 0],
    3: [70, 26, 1, 44, 0, 0],
    4: [100, 18, 2, 32, 0, 0],
    5: [134, 24, 2, 43, 0, 0],
    6: [172, 16, 4, 27, 0, 0],
    7: [196, 18, 4, 31, 0, 0],
    8: [242, 22, 2, 38, 2, 39],
    9: [292, 22, 3, 36, 2, 37],
    10: [346, 26, 4, 43, 1, 44]
  };

  // Tabela completa de blocos [ecPorBloco, b1, d1, b2, d2] por nível ECC (0=M, 1=L, 2=H, 3=Q) para versões 1..10
  const QR_BLOCOS_POR_ECC = {
    1: { 1: [7, 1, 19, 0, 0], 0: [10, 1, 16, 0, 0], 3: [13, 1, 13, 0, 0], 2: [17, 1, 9, 0, 0] },
    2: { 1: [10, 1, 34, 0, 0], 0: [16, 1, 28, 0, 0], 3: [22, 1, 22, 0, 0], 2: [28, 1, 16, 0, 0] },
    3: { 1: [15, 1, 55, 0, 0], 0: [26, 1, 44, 0, 0], 3: [18, 2, 17, 0, 0], 2: [22, 2, 13, 0, 0] },
    4: { 1: [20, 1, 80, 0, 0], 0: [18, 2, 32, 0, 0], 3: [26, 2, 24, 0, 0], 2: [16, 4, 9, 0, 0] },
    5: { 1: [26, 1, 108, 0, 0], 0: [24, 2, 43, 0, 0], 3: [18, 2, 15, 2, 16], 2: [22, 2, 11, 2, 12] },
    6: { 1: [18, 2, 68, 0, 0], 0: [16, 4, 27, 0, 0], 3: [24, 4, 19, 0, 0], 2: [28, 4, 15, 0, 0] },
    7: { 1: [20, 2, 78, 0, 0], 0: [18, 4, 31, 0, 0], 3: [18, 2, 14, 4, 15], 2: [26, 4, 13, 1, 14] },
    8: { 1: [24, 2, 97, 0, 0], 0: [22, 2, 38, 2, 39], 3: [22, 4, 18, 2, 19], 2: [26, 4, 14, 2, 15] },
    9: { 1: [30, 2, 116, 0, 0], 0: [22, 3, 36, 2, 37], 3: [20, 4, 16, 4, 17], 2: [24, 4, 12, 4, 13] },
    10: { 1: [18, 2, 68, 2, 69], 0: [26, 4, 43, 1, 44], 3: [24, 6, 19, 2, 20], 2: [28, 6, 15, 2, 16] }
  };

  const QR_ALINHAMENTO = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50]
  };

  // --------------------------------------------------------------------------
  // 2. GERADOR DE QR CODE SVG 100% OFFLINE (JS PURO)
  // --------------------------------------------------------------------------
  function rsGerador(grau) {
    let poly = [1];
    for (let i = 0; i < grau; i++) {
      const novo = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        novo[j] ^= poly[j];
        novo[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
      }
      poly = novo;
    }
    return poly;
  }

  function rsResto(dados, nEc) {
    const gen = rsGerador(nEc);
    const res = [...dados, ...new Array(nEc).fill(0)];
    for (let i = 0; i < dados.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(dados.length);
  }

  function qrBchFormato(ecBits, mask) {
    const data = (ecBits << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function qrBchVersao(versao) {
    let rem = versao;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    }
    return (versao << 12) | rem;
  }

  function prepararGradeFuncional(versao) {
    const size = 17 + 4 * versao;
    const mod = Array.from({ length: size }, () => new Uint8Array(size));
    const func = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, val) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mod[r][c] = val ? 1 : 0;
        func[r][c] = 1;
      }
    };

    const desenharFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r >= 0 && r < size && c >= 0 && c < size) {
            const dentro = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const preto =
              dentro && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setFunc(r, c, preto ? 1 : 0);
          }
        }
      }
    };

    desenharFinder(0, 0);
    desenharFinder(0, size - 7);
    desenharFinder(size - 7, 0);

    const coords = QR_ALINHAMENTO[versao] || [];
    for (const r of coords) {
      for (const c of coords) {
        if (func[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const preto = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(r + dr, c + dc, preto ? 1 : 0);
          }
        }
      }
    }

    for (let i = 8; i < size - 8; i++) {
      if (!func[6][i]) setFunc(6, i, i % 2 === 0 ? 1 : 0);
      if (!func[i][6]) setFunc(i, 6, i % 2 === 0 ? 1 : 0);
    }

    setFunc(4 * versao + 9, 8, 1);
    for (let i = 0; i < 9; i++) {
      if (!func[8][i]) setFunc(8, i, 0);
      if (!func[i][8]) setFunc(i, 8, 0);
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, 0);
      setFunc(size - 1 - i, 8, 0);
    }

    if (versao >= 7) {
      const vbits = qrBchVersao(versao);
      for (let i = 0; i < 18; i++) {
        const bit = (vbits >> i) & 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    return { size, mod, func };
  }

  function condicaoMascara(m, r, c) {
    switch (m) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function gerarQrSvg(texto, quietZone = 4) {
    const raw = typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(String(texto || ""))
      : Uint8Array.from(unescape(encodeURIComponent(String(texto || ""))), (ch) => ch.charCodeAt(0));
    const nBytes = raw.length;

    let versao = 0;
    for (let v = 1; v <= 10; v++) {
      const [, , b1, d1, b2, d2] = QR_TABELA_M[v];
      const capData = b1 * d1 + b2 * d2;
      const overhead = 4 + (v <= 9 ? 8 : 16);
      if (overhead + nBytes * 8 <= capData * 8) {
        versao = v;
        break;
      }
    }
    if (!versao) {
      throw new Error("Texto muito longo para QR Code local (máx. ~213 bytes).");
    }

    const [, ecLen, b1, d1, b2, d2] = QR_TABELA_M[versao];
    const capData = b1 * d1 + b2 * d2;
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4);
    pushBits(nBytes, versao <= 9 ? 8 : 16);
    for (const b of raw) pushBits(b, 8);
    pushBits(0, Math.min(4, capData * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      dataCw.push(v);
    }
    const padSeq = [0xec, 0x11];
    let padIdx = 0;
    while (dataCw.length < capData) {
      dataCw.push(padSeq[padIdx % 2]);
      padIdx++;
    }

    const blocosDados = [];
    const blocosEc = [];
    let pos = 0;
    for (const [cnt, dlen] of [[b1, d1], [b2, d2]]) {
      for (let k = 0; k < cnt; k++) {
        const bloco = dataCw.slice(pos, pos + dlen);
        pos += dlen;
        blocosDados.push(bloco);
        blocosEc.push(rsResto(bloco, ecLen));
      }
    }

    const stream = [];
    const maxDlen = Math.max(...blocosDados.map((b) => b.length));
    for (let i = 0; i < maxDlen; i++) {
      for (const b of blocosDados) {
        if (i < b.length) stream.push(b[i]);
      }
    }
    for (let i = 0; i < ecLen; i++) {
      for (const ec of blocosEc) stream.push(ec[i]);
    }

    const { size, mod, func } = prepararGradeFuncional(versao);
    let bitIdx = 0;
    const totalBits = stream.length * 8;
    let col = size - 1;
    let subindo = true;
    while (col > 0) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = subindo ? size - 1 - step : step;
        for (const dc of [0, -1]) {
          const c = col + dc;
          if (!func[r][c]) {
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (stream[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            }
            mod[r][c] = bit;
            bitIdx++;
          }
        }
      }
      col -= 2;
      subindo = !subindo;
    }

    const aplicarMascara = (m) => {
      const g = mod.map((row) => Uint8Array.from(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!func[r][c] && condicaoMascara(m, r, c)) g[r][c] ^= 1;
        }
      }
      const fmt = qrBchFormato(0b00, m);
      for (let i = 0; i < 6; i++) g[8][i] = (fmt >> (14 - i)) & 1;
      g[8][7] = (fmt >> 8) & 1;
      g[8][8] = (fmt >> 7) & 1;
      g[7][8] = (fmt >> 6) & 1;
      for (let i = 0; i < 6; i++) g[5 - i][8] = (fmt >> (5 - i)) & 1;
      for (let i = 0; i < 8; i++) g[8][size - 1 - i] = (fmt >> i) & 1;
      for (let i = 0; i < 7; i++) g[size - 7 + i][8] = (fmt >> (14 - i)) & 1;
      return g;
    };

    const penalidade = (g) => {
      let score = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
          if (g[r][c] === g[r][c - 1]) run++;
          else {
            if (run >= 5) score += 3 + (run - 5);
            run = 1;
          }
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (g[r][c] === g[r - 1][c]) run++;
          else {
            if (run >= 5) score += 3 + (run - 5);
            run = 1;
          }
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const v = g[r][c];
          if (v === g[r][c + 1] && v === g[r + 1][c] && v === g[r + 1][c + 1]) score += 3;
        }
      }
      let escuros = 0;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) escuros += g[r][c];
      }
      const pct = Math.abs(Math.floor((escuros * 100) / (size * size)) - 50);
      score += Math.floor(pct / 5) * 10;
      return score;
    };

    let melhorG = null;
    let melhorP = 1e9;
    for (let m = 0; m < 8; m++) {
      const cand = aplicarMascara(m);
      const p = penalidade(cand);
      if (p < melhorP) {
        melhorP = p;
        melhorG = cand;
      }
    }

    const total = size + quietZone * 2;
    const cmds = [];
    for (let r = 0; r < size; r++) {
      const y = r + quietZone;
      let c = 0;
      while (c < size) {
        if (melhorG[r][c]) {
          const ini = c;
          while (c < size && melhorG[r][c]) c++;
          const w = c - ini;
          cmds.push(`M${ini + quietZone},${y}h${w}v1h-${w}z`);
        } else {
          c++;
        }
      }
    }

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
      `width="220" height="220" shape-rendering="crispEdges" role="img" aria-label="QR Code de sincronização">` +
      `<rect width="${total}" height="${total}" fill="#ffffff"/>` +
      `<path fill="#0b1533" d="${cmds.join("")}"/></svg>`
    );
  }

  // --------------------------------------------------------------------------
  // 3. DECODIFICADOR QR CODE PURO EM CANVAS (ISO/IEC 18004 + REED-SOLOMON)
  // --------------------------------------------------------------------------
  function popcount32(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function decodificarBitsFormato(fmt1, fmt2) {
    let melhor = null;
    let menorDist = 4;
    for (let ec = 0; ec < 4; ec++) {
      for (let mask = 0; mask < 8; mask++) {
        const alvo = qrBchFormato(ec, mask);
        const d1 = popcount32(fmt1 ^ alvo);
        const d2 = popcount32(fmt2 ^ alvo);
        const d = Math.min(d1, d2);
        if (d < menorDist) {
          menorDist = d;
          melhor = { ec, mask };
        }
      }
    }
    return menorDist <= 3 ? melhor : null;
  }

  // Decodificador Reed-Solomon (Berlekamp-Massey + Chien + Forney)
  function rsCorrigirBloco(bloco, nEc) {
    const n = bloco.length;
    const msg = Uint8Array.from(bloco);
    const sindromes = new Uint8Array(nEc);
    let temErro = false;
    for (let i = 0; i < nEc; i++) {
      let s = 0;
      const a = GF_EXP[i];
      for (let j = 0; j < n; j++) {
        s = gfMul(s, a) ^ msg[j];
      }
      sindromes[i] = s;
      if (s !== 0) temErro = true;
    }
    if (!temErro) return msg.slice(0, n - nEc);

    // Berlekamp-Massey
    let sigma = [1];
    let oldSigma = [1];
    let L = 0;
    let m = 1;
    let b = 1;

    for (let nIter = 0; nIter < nEc; nIter++) {
      let d = sindromes[nIter];
      for (let i = 1; i <= L; i++) {
        if (i < sigma.length) {
          d ^= gfMul(sigma[i], sindromes[nIter - i]);
        }
      }
      if (d === 0) {
        m++;
      } else {
        const temp = sigma.slice();
        const coef = gfDiv(d, b);
        const deslocado = new Array(m).fill(0).concat(oldSigma.map((v) => gfMul(v, coef)));
        if (deslocado.length > sigma.length) {
          while (sigma.length < deslocado.length) sigma.push(0);
        }
        for (let i = 0; i < deslocado.length; i++) {
          sigma[i] ^= deslocado[i];
        }
        if (2 * L <= nIter) {
          L = nIter + 1 - L;
          oldSigma = temp;
          b = d;
          m = 1;
        } else {
          m++;
        }
      }
    }

    const numErros = sigma.length - 1;
    if (numErros * 2 > nEc) return null;

    // Busca de Chien
    const posicoesErro = [];
    for (let i = 0; i < n; i++) {
      const xInv = GF_EXP[(255 - i) % 255];
      let val = 0;
      let xPow = 1;
      for (let j = 0; j < sigma.length; j++) {
        val ^= gfMul(sigma[j], xPow);
        xPow = gfMul(xPow, xInv);
      }
      if (val === 0) {
        posicoesErro.push(n - 1 - i);
      }
    }
    if (posicoesErro.length !== numErros) return null;

    // Polinômio avaliador Omega(x) = S(x) * sigma(x) mod x^nEc
    const omega = new Uint8Array(nEc);
    for (let i = 0; i < nEc; i++) {
      let soma = 0;
      for (let j = 0; j <= i && j < sigma.length; j++) {
        soma ^= gfMul(sindromes[i - j], sigma[j]);
      }
      omega[i] = soma;
    }

    // Algoritmo de Forney para magnitudes de erro
    for (const pos of posicoesErro) {
      const kPow = n - 1 - pos;
      const xInv = GF_EXP[(255 - kPow) % 255];
      let num = 0;
      let xp = 1;
      for (let i = 0; i < nEc; i++) {
        num ^= gfMul(omega[i], xp);
        xp = gfMul(xp, xInv);
      }
      let den = 0;
      let xpOdd = 1;
      for (let i = 1; i < sigma.length; i += 2) {
        den ^= gfMul(sigma[i], xpOdd);
        xpOdd = gfMul(xpOdd, gfMul(xInv, xInv));
      }
      if (den === 0) return null;
      const mag = gfMul(GF_EXP[kPow % 255], gfDiv(num, den));
      msg[pos] ^= mag;
    }

    // Reconfirma síndromes zeradas
    for (let i = 0; i < nEc; i++) {
      let s = 0;
      const a = GF_EXP[i];
      for (let j = 0; j < n; j++) s = gfMul(s, a) ^ msg[j];
      if (s !== 0) return null;
    }

    return msg.slice(0, n - nEc);
  }

  function decodificarFluxoDados(bytesDados, versao) {
    const bits = [];
    for (const b of bytesDados) {
      for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
    }
    let ptr = 0;
    const lerBits = (qtd) => {
      if (ptr + qtd > bits.length) return -1;
      let v = 0;
      for (let i = 0; i < qtd; i++) v = (v << 1) | bits[ptr++];
      return v;
    };

    const saidaPartes = [];
    const ALFANUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

    while (ptr + 4 <= bits.length) {
      const modo = lerBits(4);
      if (modo === 0) break; // Terminador

      if (modo === 0b0100) {
        // Byte mode
        const countBits = versao <= 9 ? 8 : 16;
        const count = lerBits(countBits);
        if (count < 0 || ptr + count * 8 > bits.length) return null;
        const arr = new Uint8Array(count);
        for (let i = 0; i < count; i++) arr[i] = lerBits(8);
        try {
          saidaPartes.push(new TextDecoder("utf-8", { fatal: false }).decode(arr));
        } catch {
          saidaPartes.push(String.fromCharCode(...arr));
        }
      } else if (modo === 0b0010) {
        // Alphanumeric mode
        const countBits = versao <= 9 ? 9 : 11;
        let count = lerBits(countBits);
        if (count < 0) return null;
        let s = "";
        while (count >= 2) {
          const par = lerBits(11);
          if (par < 0) return null;
          s += ALFANUM[Math.floor(par / 45)] + ALFANUM[par % 45];
          count -= 2;
        }
        if (count === 1) {
          const u = lerBits(6);
          if (u < 0) return null;
          s += ALFANUM[u];
        }
        saidaPartes.push(s);
      } else if (modo === 0b0001) {
        // Numeric mode
        const countBits = versao <= 9 ? 10 : 12;
        let count = lerBits(countBits);
        if (count < 0) return null;
        let s = "";
        while (count >= 3) {
          const tri = lerBits(10);
          if (tri < 0) return null;
          s += String(tri).padStart(3, "0");
          count -= 3;
        }
        if (count === 2) {
          const du = lerBits(7);
          if (du < 0) return null;
          s += String(du).padStart(2, "0");
        } else if (count === 1) {
          const um = lerBits(4);
          if (um < 0) return null;
          s += String(um);
        }
        saidaPartes.push(s);
      } else if (modo === 0b0111) {
        // ECI header (8 bits simples)
        lerBits(8);
      } else {
        return null;
      }
    }

    return saidaPartes.length > 0 ? saidaPartes.join("") : null;
  }

  function decodificarMatrizQr(grade, versao) {
    const info = QR_BLOCOS_POR_ECC[versao];
    if (!info) return null;
    const size = 17 + 4 * versao;

    let fmt1 = 0;
    for (let i = 0; i < 6; i++) fmt1 = (fmt1 << 1) | grade[8][i];
    fmt1 = (fmt1 << 1) | grade[8][7];
    fmt1 = (fmt1 << 1) | grade[8][8];
    fmt1 = (fmt1 << 1) | grade[7][8];
    for (let i = 5; i >= 0; i--) fmt1 = (fmt1 << 1) | grade[i][8];

    let fmt2 = 0;
    for (let i = 0; i < 7; i++) fmt2 = (fmt2 << 1) | grade[size - 7 + i][8];
    for (let i = 7; i >= 0; i--) fmt2 = (fmt2 << 1) | grade[8][size - 1 - i];

    const fmt = decodificarBitsFormato(fmt1, fmt2);
    if (!fmt) return null;

    const ecSpec = info[fmt.ec];
    if (!ecSpec) return null;
    const [ecLen, b1, d1, b2, d2] = ecSpec;

    const { func } = prepararGradeFuncional(versao);
    const desmascarada = grade.map((row, r) =>
      Uint8Array.from(row, (val, c) => (!func[r][c] && condicaoMascara(fmt.mask, r, c) ? val ^ 1 : val))
    );

    const bitsBrutos = [];
    let col = size - 1;
    let subindo = true;
    while (col > 0) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = subindo ? size - 1 - step : step;
        for (const dc of [0, -1]) {
          const c = col + dc;
          if (!func[r][c]) {
            bitsBrutos.push(desmascarada[r][c]);
          }
        }
      }
      col -= 2;
      subindo = !subindo;
    }

    const totalCw = b1 * (d1 + ecLen) + b2 * (d2 + ecLen);
    if (bitsBrutos.length < totalCw * 8) return null;

    const codewords = new Uint8Array(totalCw);
    for (let i = 0; i < totalCw; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bitsBrutos[i * 8 + j];
      codewords[i] = b;
    }

    const numBlocos = b1 + b2;
    const blocosDados = Array.from({ length: numBlocos }, (_, idx) => new Uint8Array(idx < b1 ? d1 : d2));
    const blocosEc = Array.from({ length: numBlocos }, () => new Uint8Array(ecLen));

    let ptr = 0;
    const maxDlen = Math.max(d1, d2);
    for (let i = 0; i < maxDlen; i++) {
      for (let blk = 0; blk < numBlocos; blk++) {
        if (i < blocosDados[blk].length) {
          blocosDados[blk][i] = codewords[ptr++];
        }
      }
    }
    for (let i = 0; i < ecLen; i++) {
      for (let blk = 0; blk < numBlocos; blk++) {
        blocosEc[blk][i] = codewords[ptr++];
      }
    }

    const dadosCorrigidos = [];
    for (let blk = 0; blk < numBlocos; blk++) {
      const unido = new Uint8Array(blocosDados[blk].length + ecLen);
      unido.set(blocosDados[blk], 0);
      unido.set(blocosEc[blk], blocosDados[blk].length);
      const corr = rsCorrigirBloco(unido, ecLen);
      if (!corr) return null;
      for (const byte of corr) dadosCorrigidos.push(byte);
    }

    return decodificarFluxoDados(dadosCorrigidos, versao);
  }

  // Binarização adaptativa rápida com imagem integral
  function binarizarImagem(rgba, width, height) {
    const lum = new Uint8Array(width * height);
    const integral = new Int32Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
      let somaLinha = 0;
      const yOff = y * width;
      const iOff = (y + 1) * (width + 1);
      const iPrev = y * (width + 1);
      for (let x = 0; x < width; x++) {
        const idx = (yOff + x) * 4;
        const g = (rgba[idx] * 77 + rgba[idx + 1] * 150 + rgba[idx + 2] * 29) >> 8;
        lum[yOff + x] = g;
        somaLinha += g;
        integral[iOff + x + 1] = integral[iPrev + x + 1] + somaLinha;
      }
    }

    const bin = new Uint8Array(width * height);
    const r = Math.max(8, Math.floor(Math.min(width, height) / 16));
    for (let y = 0; y < height; y++) {
      const y1 = Math.max(0, y - r);
      const y2 = Math.min(height - 1, y + r);
      const yOff = y * width;
      for (let x = 0; x < width; x++) {
        const x1 = Math.max(0, x - r);
        const x2 = Math.min(width - 1, x + r);
        const area = (x2 - x1 + 1) * (y2 - y1 + 1);
        const soma =
          integral[(y2 + 1) * (width + 1) + (x2 + 1)] -
          integral[y1 * (width + 1) + (x2 + 1)] -
          integral[(y2 + 1) * (width + 1) + x1] +
          integral[y1 * (width + 1) + x1];
        bin[yOff + x] = lum[yOff + x] * area < soma * 0.94 ? 1 : 0;
      }
    }
    return bin;
  }

  function proporcaoFinderValida(c0, c1, c2, c3, c4) {
    const total = c0 + c1 + c2 + c3 + c4;
    if (total < 7) return false;
    if (c0 === 0 || c1 === 0 || c2 === 0 || c3 === 0 || c4 === 0) return false;
    const mod = total / 7;
    const maxVar = mod * 0.65;
    return (
      Math.abs(mod - c0) < maxVar &&
      Math.abs(mod - c1) < maxVar &&
      Math.abs(3 * mod - c2) < 3 * maxVar &&
      Math.abs(mod - c3) < maxVar &&
      Math.abs(mod - c4) < maxVar
    );
  }

  function cruzarVertical(bin, width, height, startY, centerX, maxCount, totalOriginal) {
    if (bin[startY * width + centerX] !== 1) return null;
    const s = [0, 0, 0, 0, 0];
    let y = startY;
    while (y >= 0 && bin[y * width + centerX] === 1) { s[2]++; y--; }
    if (y < 0) return null;
    while (y >= 0 && bin[y * width + centerX] === 0 && s[1] <= maxCount) { s[1]++; y--; }
    if (y < 0 || s[1] > maxCount) return null;
    while (y >= 0 && bin[y * width + centerX] === 1 && s[0] <= maxCount) { s[0]++; y--; }
    if (s[0] > maxCount) return null;

    y = startY + 1;
    while (y < height && bin[y * width + centerX] === 1) { s[2]++; y++; }
    if (y >= height) return null;
    while (y < height && bin[y * width + centerX] === 0 && s[3] <= maxCount) { s[3]++; y++; }
    if (y >= height || s[3] > maxCount) return null;
    while (y < height && bin[y * width + centerX] === 1 && s[4] <= maxCount) { s[4]++; y++; }
    if (s[4] > maxCount) return null;

    const totalV = s[0] + s[1] + s[2] + s[3] + s[4];
    if (Math.abs(totalV - totalOriginal) * 5 >= totalOriginal * 2) return null;
    if (!proporcaoFinderValida(s[0], s[1], s[2], s[3], s[4])) return null;
    return y - s[4] - s[3] - s[2] / 2;
  }

  function cruzarHorizontal(bin, width, startX, centerY, maxCount, totalOriginal) {
    const rowOff = centerY * width;
    if (bin[rowOff + startX] !== 1) return null;
    const s = [0, 0, 0, 0, 0];
    let x = startX;
    while (x >= 0 && bin[rowOff + x] === 1) { s[2]++; x--; }
    if (x < 0) return null;
    while (x >= 0 && bin[rowOff + x] === 0 && s[1] <= maxCount) { s[1]++; x--; }
    if (x < 0 || s[1] > maxCount) return null;
    while (x >= 0 && bin[rowOff + x] === 1 && s[0] <= maxCount) { s[0]++; x--; }
    if (s[0] > maxCount) return null;

    x = startX + 1;
    while (x < width && bin[rowOff + x] === 1) { s[2]++; x++; }
    if (x >= width) return null;
    while (x < width && bin[rowOff + x] === 0 && s[3] <= maxCount) { s[3]++; x++; }
    if (x >= width || s[3] > maxCount) return null;
    while (x < width && bin[rowOff + x] === 1 && s[4] <= maxCount) { s[4]++; x++; }
    if (s[4] > maxCount) return null;

    const totalH = s[0] + s[1] + s[2] + s[3] + s[4];
    if (Math.abs(totalH - totalOriginal) * 5 >= totalOriginal * 2) return null;
    if (!proporcaoFinderValida(s[0], s[1], s[2], s[3], s[4])) return null;
    return { cx: x - s[4] - s[3] - s[2] / 2, totalH };
  }

  function localizarPadroesFinder(bin, width, height) {
    const centros = [];
    const passoY = Math.max(1, Math.floor(height / 160));

    const registrarCandidato = (s, y, fimX) => {
      const total = s[0] + s[1] + s[2] + s[3] + s[4];
      const cxEst = Math.floor(fimX - s[4] - s[3] - s[2] / 2);
      if (cxEst < 0 || cxEst >= width) return;
      const cy = cruzarVertical(bin, width, height, y, cxEst, s[2] * 2, total);
      if (cy === null) return;
      const hRef = cruzarHorizontal(bin, width, cxEst, Math.floor(cy), s[2] * 2, total);
      if (!hRef) return;
      const modEst = (total + hRef.totalH) / 14;

      for (const c of centros) {
        const dist = Math.hypot(c.x - hRef.cx, c.y - cy);
        if (dist <= Math.max(c.mod, modEst) * 5) {
          c.x = (c.x * c.peso + hRef.cx) / (c.peso + 1);
          c.y = (c.y * c.peso + cy) / (c.peso + 1);
          c.mod = (c.mod * c.peso + modEst) / (c.peso + 1);
          c.peso++;
          return;
        }
      }
      centros.push({ x: hRef.cx, y: cy, mod: modEst, peso: 1 });
    };

    for (let y = passoY; y < height - passoY; y += passoY) {
      const s = [0, 0, 0, 0, 0];
      let estado = 0;
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        if (bin[rowOff + x] === 1) {
          if ((estado & 1) === 1) estado++;
          s[estado]++;
        } else {
          if ((estado & 1) === 0) {
            if (estado === 4) {
              if (proporcaoFinderValida(s[0], s[1], s[2], s[3], s[4])) {
                registrarCandidato(s, y, x);
              }
              s[0] = s[2];
              s[1] = s[3];
              s[2] = s[4];
              s[3] = 1;
              s[4] = 0;
              estado = 3;
            } else {
              estado++;
              s[estado]++;
            }
          } else {
            s[estado]++;
          }
        }
      }
      if (estado === 4 && proporcaoFinderValida(s[0], s[1], s[2], s[3], s[4])) {
        registrarCandidato(s, y, width);
      }
    }

    centros.sort((a, b) => b.peso - a.peso);
    return centros.slice(0, 6);
  }

  function ordenarTriadeFinder(p0, p1, p2) {
    const d01 = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    const d12 = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    const d02 = Math.hypot(p0.x - p2.x, p0.y - p2.y);

    let tl, a, b;
    if (d12 >= d01 && d12 >= d02) {
      tl = p0; a = p1; b = p2;
    } else if (d02 >= d01 && d02 >= d12) {
      tl = p1; a = p0; b = p2;
    } else {
      tl = p2; a = p0; b = p1;
    }

    // Produto vetorial define TR vs BL em coordenadas de tela (y p/ baixo):
    // Com origem em TL, TR=(+L,0) e BL=(0,+L) -> (TR-TL) x (BL-TL) = +L^2 > 0, logo 'a' é TR quando cross > 0!
    // Vamos verificar: a=(+L,0), b=(0,+L) -> cross = L*L - 0*0 = +L^2 > 0 => a=TR, b=BL.
    const cross = (a.x - tl.x) * (b.y - tl.y) - (a.y - tl.y) * (b.x - tl.x);
    const tr = cross > 0 ? a : b;
    const bl = cross > 0 ? b : a;
    return { tl, tr, bl };
  }

  // Homografia 4-pontos (quadrilátero unitário -> tela)
  function calcularHomografia(x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, u2, v2, u3, v3) {
    // Resolve sistema linear 8x8 por eliminação de Gauss com pivoteamento parcial
    const A = [
      [x0, y0, 1, 0, 0, 0, -x0 * u0, -y0 * u0, u0],
      [0, 0, 0, x0, y0, 1, -x0 * v0, -y0 * v0, v0],
      [x1, y1, 1, 0, 0, 0, -x1 * u1, -y1 * u1, u1],
      [0, 0, 0, x1, y1, 1, -x1 * v1, -y1 * v1, v1],
      [x2, y2, 1, 0, 0, 0, -x2 * u2, -y2 * u2, u2],
      [0, 0, 0, x2, y2, 1, -x2 * v2, -y2 * v2, v2],
      [x3, y3, 1, 0, 0, 0, -x3 * u3, -y3 * u3, u3],
      [0, 0, 0, x3, y3, 1, -x3 * v3, -y3 * v3, v3]
    ];

    for (let col = 0; col < 8; col++) {
      let maxRow = col;
      for (let r = col + 1; r < 8; r++) {
        if (Math.abs(A[r][col]) > Math.abs(A[maxRow][col])) maxRow = r;
      }
      if (Math.abs(A[maxRow][col]) < 1e-9) return null;
      const tmp = A[col]; A[col] = A[maxRow]; A[maxRow] = tmp;

      const piv = A[col][col];
      for (let c = col; c <= 8; c++) A[col][c] /= piv;

      for (let r = 0; r < 8; r++) {
        if (r === col) continue;
        const fator = A[r][col];
        for (let c = col; c <= 8; c++) A[r][c] -= fator * A[col][c];
      }
    }

    return [A[0][8], A[1][8], A[2][8], A[3][8], A[4][8], A[5][8], A[6][8], A[7][8], 1];
  }

  function localizarPadraoAlinhamentoBR(bin, width, height, estX, estY, modSize) {
    const raio = Math.max(6, Math.round(modSize * 4.5));
    const minX = Math.max(2, Math.round(estX - raio));
    const maxX = Math.min(width - 3, Math.round(estX + raio));
    const minY = Math.max(2, Math.round(estY - raio));
    const maxY = Math.min(height - 3, Math.round(estY + raio));

    let melhor = null;
    let menorDist = 1e9;

    for (let y = minY; y <= maxY; y++) {
      const s = [0, 0, 0];
      let st = 0;
      const rowOff = y * width;
      for (let x = minX; x <= maxX; x++) {
        if (bin[rowOff + x] === 0) {
          // Branco
          if (st === 1) st = 2;
          if (st === 0 || st === 2) s[st]++;
        } else {
          // Preto
          if (st === 0) {
            if (s[0] > 0) { st = 1; s[1] = 1; }
          } else if (st === 1) {
            s[1]++;
          } else if (st === 2) {
            const tot = s[0] + s[1] + s[2];
            const m = tot / 3;
            if (
              s[0] > 0 && s[1] > 0 && s[2] > 0 &&
              Math.abs(m - modSize) < modSize * 0.7 &&
              Math.abs(s[0] - m) < m * 0.65 &&
              Math.abs(s[1] - m) < m * 0.65 &&
              Math.abs(s[2] - m) < m * 0.65
            ) {
              const cx = x - s[2] - s[1] / 2;
              const rx = Math.round(cx);
              // Confere vertical 1:1:1 (branco-preto-branco em torno do centro preto)
              let upP = 0, dnP = 0, upB = 0, dnB = 0;
              let yy = y;
              while (yy >= minY && bin[yy * width + rx] === 1) { upP++; yy--; }
              while (yy >= minY && bin[yy * width + rx] === 0 && upB <= m * 2) { upB++; yy--; }
              yy = y + 1;
              while (yy <= maxY && bin[yy * width + rx] === 1) { dnP++; yy++; }
              while (yy <= maxY && bin[yy * width + rx] === 0 && dnB <= m * 2) { dnB++; yy++; }
              const vMid = upP + dnP;
              if (upB > 0 && dnB > 0 && Math.abs(vMid - m) < m * 0.8) {
                const cy = y - upP + vMid / 2;
                const dist = Math.hypot(cx - estX, cy - estY);
                if (dist < menorDist) {
                  menorDist = dist;
                  melhor = { x: cx, y: cy };
                }
              }
            }
            s[0] = s[2]; s[1] = 1; s[2] = 0; st = 1;
          }
        }
      }
    }
    return melhor;
  }

  function amostrarGradeQr(bin, width, height, tl, tr, bl, dimensao, brAlinhamento) {
    let homografia;
    if (brAlinhamento) {
      homografia = calcularHomografia(
        3.5, 3.5,
        dimensao - 3.5, 3.5,
        dimensao - 6.5, dimensao - 6.5,
        3.5, dimensao - 3.5,
        tl.x, tl.y,
        tr.x, tr.y,
        brAlinhamento.x, brAlinhamento.y,
        bl.x, bl.y
      );
    } else {
      const brX = tr.x - tl.x + bl.x;
      const brY = tr.y - tl.y + bl.y;
      homografia = calcularHomografia(
        3.5, 3.5,
        dimensao - 3.5, 3.5,
        dimensao - 3.5, dimensao - 3.5,
        3.5, dimensao - 3.5,
        tl.x, tl.y,
        tr.x, tr.y,
        brX, brY,
        bl.x, bl.y
      );
    }
    if (!homografia) return null;

    const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = homografia;
    const grade = Array.from({ length: dimensao }, () => new Uint8Array(dimensao));

    for (let r = 0; r < dimensao; r++) {
      const gy = r + 0.5;
      for (let c = 0; c < dimensao; c++) {
        const gx = c + 0.5;
        const w = h6 * gx + h7 * gy + h8;
        if (Math.abs(w) < 1e-6) return null;
        const px = Math.round((h0 * gx + h1 * gy + h2) / w);
        const py = Math.round((h3 * gx + h4 * gy + h5) / w);
        if (px >= 0 && px < width && py >= 0 && py < height) {
          grade[r][c] = bin[py * width + px];
        }
      }
    }
    return grade;
  }

  function decodificarQrDeImageData(imageData) {
    if (!imageData || !imageData.data) return null;
    const { data, width, height } = imageData;
    const bin = binarizarImagem(data, width, height);
    const finders = localizarPadroesFinder(bin, width, height);
    if (finders.length < 3) return null;

    // Testa combinações dos melhores padrões finder encontrados
    for (let i = 0; i < finders.length - 2; i++) {
      for (let j = i + 1; j < finders.length - 1; j++) {
        for (let k = j + 1; k < finders.length; k++) {
          const { tl, tr, bl } = ordenarTriadeFinder(finders[i], finders[j], finders[k]);
          const distX = Math.hypot(tr.x - tl.x, tr.y - tl.y);
          const distY = Math.hypot(bl.x - tl.x, bl.y - tl.y);
          const razao = distX / Math.max(1, distY);
          if (razao < 0.65 || razao > 1.55) continue;

          const modSize = (tl.mod + tr.mod + bl.mod) / 3;
          const dimEst = Math.round((distX + distY) / (2 * modSize)) + 7;
          let versaoBase = Math.round((dimEst - 17) / 4);
          versaoBase = Math.max(1, Math.min(10, versaoBase));

          const candidatosVersao = [versaoBase];
          if (versaoBase > 1) candidatosVersao.push(versaoBase - 1);
          if (versaoBase < 10) candidatosVersao.push(versaoBase + 1);

          for (const ver of candidatosVersao) {
            const dim = 17 + 4 * ver;
            let alignBR = null;
            if (ver >= 2) {
              const fator = 1 - 3 / (dim - 7);
              const estX = tl.x + (tr.x - tl.x + bl.x - tl.x) * fator;
              const estY = tl.y + (tr.y - tl.y + bl.y - tl.y) * fator;
              alignBR = localizarPadraoAlinhamentoBR(bin, width, height, estX, estY, modSize);
            }

            const grade = amostrarGradeQr(bin, width, height, tl, tr, bl, dim, alignBR);
            if (grade) {
              const lido = decodificarMatrizQr(grade, ver);
              if (lido) return lido;
            }
            if (alignBR) {
              const gradeSemAlign = amostrarGradeQr(bin, width, height, tl, tr, bl, dim, null);
              if (gradeSemAlign) {
                const lido2 = decodificarMatrizQr(gradeSemAlign, ver);
                if (lido2) return lido2;
              }
            }
          }
        }
      }
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // 4. LEITOR DE QR UNIFICADO (BarcodeDetector + Fallback Puro JS)
  // --------------------------------------------------------------------------
  let detectorNativo = null;
  let tentouCriarDetector = false;

  async function obterDetectorNativo() {
    if (tentouCriarDetector) return detectorNativo;
    tentouCriarDetector = true;
    if (typeof window !== "undefined" && "BarcodeDetector" in window) {
      try {
        if (typeof window.BarcodeDetector.getSupportedFormats === "function") {
          const fmts = await window.BarcodeDetector.getSupportedFormats();
          if (Array.isArray(fmts) && !fmts.includes("qr_code")) return null;
        }
        detectorNativo = new window.BarcodeDetector({ formats: ["qr_code"] });
      } catch {
        detectorNativo = null;
      }
    }
    return detectorNativo;
  }

  async function lerQrDeFonte(fonteElemento, canvasAux) {
    const det = await obterDetectorNativo();
    if (det) {
      try {
        const res = await det.detect(fonteElemento);
        if (Array.isArray(res) && res.length > 0 && res[0].rawValue) {
          return String(res[0].rawValue).trim();
        }
      } catch {
        // continua no decodificador JS puro abaixo
      }
    }

    const wOrig = fonteElemento.videoWidth || fonteElemento.naturalWidth || fonteElemento.width || 0;
    const hOrig = fonteElemento.videoHeight || fonteElemento.naturalHeight || fonteElemento.height || 0;
    if (!wOrig || !hOrig) return null;

    const maxDim = 640;
    const escala = Math.min(1, maxDim / Math.max(wOrig, hOrig));
    const w = Math.max(64, Math.round(wOrig * escala));
    const h = Math.max(64, Math.round(hOrig * escala));

    const cv = canvasAux || document.createElement("canvas");
    if (cv.width !== w) cv.width = w;
    if (cv.height !== h) cv.height = h;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(fonteElemento, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    return decodificarQrDeImageData(imgData);
  }

  async function lerQrDeArquivoImagem(arquivo) {
    if (!arquivo) return null;
    const dataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      fr.readAsDataURL(arquivo);
    });
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Formato de imagem inválido."));
      el.src = dataUrl;
    });
    return await lerQrDeFonte(img, null);
  }

  // --------------------------------------------------------------------------
  // 5. PONTE HTTP LAN UNIFICADA (APK ANDROID NATIVO + WEB FETCH)
  // --------------------------------------------------------------------------
  let seqReqLan = 1;
  const pendentesLan = new Map();
  const pendentesUdp = new Map();

  if (typeof window !== "undefined") {
    window.__aoRespostaSyncLan = (pacote) => {
      if (!pacote || !pacote.reqId) return;
      const entry = pendentesLan.get(pacote.reqId);
      if (!entry) return;
      pendentesLan.delete(pacote.reqId);
      clearTimeout(entry.timer);
      entry.resolve(pacote);
    };
    window.__aoDescobertaUdpLan = (pacote) => {
      if (!pacote || !pacote.reqId) return;
      const entry = pendentesUdp.get(pacote.reqId);
      if (!entry) return;
      pendentesUdp.delete(pacote.reqId);
      clearTimeout(entry.timer);
      entry.resolve(Array.isArray(pacote.hosts) ? pacote.hosts : []);
    };
  }

  function descobrirHostsLan(instanceIdAlvo = "", timeoutMs = 1600) {
    if (
      typeof window !== "undefined" &&
      window.PontoETramaAndroid &&
      typeof window.PontoETramaAndroid.descobrirHostsLanUdp === "function"
    ) {
      return new Promise((resolve) => {
        const reqId = `udp_${Date.now()}_${seqReqLan++}`;
        const lim = Math.max(500, Math.min(4500, Number(timeoutMs) || 1600));
        const timer = setTimeout(() => {
          pendentesUdp.delete(reqId);
          resolve([]);
        }, lim + 400);
        pendentesUdp.set(reqId, { timer, resolve });
        try {
          window.PontoETramaAndroid.descobrirHostsLanUdp(reqId, String(instanceIdAlvo || ""), lim);
        } catch {
          clearTimeout(timer);
          pendentesUdp.delete(reqId);
          resolve([]);
        }
      });
    }
    return Promise.resolve([]);
  }

  // SHA-256 / HMAC-SHA256 100% offline (usa WebCrypto quando disponível e fallback puro JS)
  function sha256BytesPuro(msgBytes) {
    const K = new Uint32Array([
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);
    const H = new Uint32Array([
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ]);
    const len = msgBytes.length;
    const bitLenHi = Math.floor((len * 8) / 0x100000000);
    const bitLenLo = (len * 8) >>> 0;
    const padLen = ((len + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(msgBytes, 0);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, bitLenHi, false);
    dv.setUint32(padLen - 4, bitLenLo, false);

    const W = new Uint32Array(64);
    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((W[i - 15] >>> 7) | (W[i - 15] << 25)) ^ ((W[i - 15] >>> 18) | (W[i - 15] << 14)) ^ (W[i - 15] >>> 3);
        const s1 = ((W[i - 2] >>> 17) | (W[i - 2] << 15)) ^ ((W[i - 2] >>> 19) | (W[i - 2] << 13)) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    const out = new Uint8Array(32);
    const odv = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) odv.setUint32(i * 4, H[i], false);
    return out;
  }

  async function calcularHmacSha256Hex(chave, mensagem) {
    const enc = new TextEncoder();
    const keyBytes = enc.encode(String(chave || ""));
    const msgBytes = enc.encode(String(mensagem || ""));
    if (typeof crypto !== "undefined" && crypto.subtle) {
      try {
        const ck = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
        const sig = await crypto.subtle.sign("HMAC", ck, msgBytes);
        return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
      } catch {
        // fallback puro JS
      }
    }
    const blockSize = 64;
    const kNorm = keyBytes.length > blockSize ? sha256BytesPuro(keyBytes) : keyBytes;
    const kPad = new Uint8Array(blockSize);
    kPad.set(kNorm, 0);
    const oKey = new Uint8Array(blockSize);
    const iKey = new Uint8Array(blockSize);
    for (let i = 0; i < blockSize; i++) {
      oKey[i] = kPad[i] ^ 0x5c;
      iKey[i] = kPad[i] ^ 0x36;
    }
    const inner = new Uint8Array(blockSize + msgBytes.length);
    inner.set(iKey, 0);
    inner.set(msgBytes, blockSize);
    const innerHash = sha256BytesPuro(inner);
    const outer = new Uint8Array(blockSize + 32);
    outer.set(oKey, 0);
    outer.set(innerHash, blockSize);
    return Array.from(sha256BytesPuro(outer), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  function requisitarHttpLan(url, opcoes = {}) {
    const metodo = (opcoes.method || "GET").toUpperCase();
    const corpoTexto =
      opcoes.body === undefined || opcoes.body === null
        ? ""
        : typeof opcoes.body === "string"
          ? opcoes.body
          : JSON.stringify(opcoes.body);
    const headersExtras = { ...(opcoes.headers || {}) };
    if (opcoes.token && !headersExtras["X-Sync-Token"]) {
      headersExtras["X-Sync-Token"] = String(opcoes.token);
    }
    const timeoutPadrao = metodo === "POST" || metodo === "PUT" ? 48000 : 22000;

    if (
      typeof window !== "undefined" &&
      window.PontoETramaAndroid &&
      (typeof window.PontoETramaAndroid.requisitarSyncLanComHeaders === "function" ||
        typeof window.PontoETramaAndroid.requisitarSyncLan === "function")
    ) {
      return new Promise((resolve, reject) => {
        const reqId = `lan_${Date.now()}_${seqReqLan++}`;
        const timer = setTimeout(() => {
          pendentesLan.delete(reqId);
          reject(new Error("Tempo esgotado ao conectar no Wi-Fi local. Verifique se ambos estão na mesma rede Wi-Fi."));
        }, opcoes.timeoutMs || timeoutPadrao);

        pendentesLan.set(reqId, {
          timer,
          resolve: async (res) => {
            if (!res.ok && res.status === 0) {
              reject(new Error(res.erro || "Não foi possível alcançar o IP local na rede Wi-Fi."));
              return;
            }
            let corpoFinal = res.body || "";
            if (res.bodyUrl) {
              try {
                const respStream = await fetch(res.bodyUrl, { cache: "no-store" });
                if (!respStream.ok) {
                  throw new Error("Falha ao ler resposta temporária da ponte Android.");
                }
                corpoFinal = await respStream.text();
              } catch (errStream) {
                reject(errStream);
                return;
              }
            }
            let jsonParsed = null;
            try {
              jsonParsed = corpoFinal ? JSON.parse(corpoFinal) : {};
            } catch {
              jsonParsed = null;
            }
            resolve({
              ok: Boolean(res.ok),
              status: Number(res.status) || 0,
              texto: corpoFinal,
              json: jsonParsed
            });
          }
        });

        if (typeof window.PontoETramaAndroid.requisitarSyncLanComHeaders === "function") {
          window.PontoETramaAndroid.requisitarSyncLanComHeaders(
            reqId,
            metodo,
            url,
            corpoTexto,
            JSON.stringify(headersExtras)
          );
        } else {
          window.PontoETramaAndroid.requisitarSyncLan(reqId, metodo, url, corpoTexto);
        }
      });
    }

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), opcoes.timeoutMs || timeoutPadrao) : null;
    const headersFetch = { ...headersExtras };
    if ((metodo === "POST" || metodo === "PUT") && !headersFetch["Content-Type"]) {
      headersFetch["Content-Type"] = "application/json";
    }
    return fetch(url, {
      method: metodo,
      headers: Object.keys(headersFetch).length > 0 ? headersFetch : undefined,
      body: metodo === "POST" || metodo === "PUT" ? corpoTexto : undefined,
      cache: "no-store",
      signal: controller ? controller.signal : undefined
    })
      .then(async (resp) => {
        const texto = await resp.text();
        let jsonParsed = null;
        try {
          jsonParsed = texto ? JSON.parse(texto) : {};
        } catch {
          jsonParsed = null;
        }
        return { ok: resp.ok, status: resp.status, texto, json: jsonParsed };
      })
      .catch((err) => {
        if (err && err.name === "AbortError") {
          throw new Error("Tempo esgotado ao conectar na rede Wi-Fi local.");
        }
        throw new Error("Falha ao conectar ao dispositivo na rede Wi-Fi local.");
      })
      .finally(() => {
        if (timer) clearTimeout(timer);
      });
  }

  function interpretarLinkOuQrSync(textoBruto) {
    const limpo = String(textoBruto || "").trim();
    if (!limpo) return { ok: false, erro: "QR Code vazio." };

    // Caso 1: URL de sincronização Wi-Fi (http://IP:PORTA/sync?token=XYZ) — parser sem depender de global URL
    const mUrl = limpo.match(/^(https?):\/\/([^/?#]+)(\/[^?#]*)?(?:\?([^#]*))?/i);
    if (mUrl) {
      const proto = mUrl[1].toLowerCase();
      const hostPort = mUrl[2];
      const query = mUrl[4] || "";
      let token = "";
      for (const par of query.split("&")) {
        const idxEq = par.indexOf("=");
        if (idxEq > 0) {
          const k = decodeURIComponent(par.slice(0, idxEq));
          if (k === "token") {
            token = decodeURIComponent(par.slice(idxEq + 1));
            break;
          }
        }
      }
      if (!token) {
        return { ok: false, erro: "Link QR sem token de segurança do Ponto & Trama." };
      }
      const idxDoisPontos = hostPort.lastIndexOf(":");
      const hostname = idxDoisPontos > 0 ? hostPort.slice(0, idxDoisPontos) : hostPort;
      const port = idxDoisPontos > 0 ? hostPort.slice(idxDoisPontos + 1) : "";
      return {
        ok: true,
        tipo: "wifi_url",
        baseOrigin: `${proto}://${hostPort}`,
        host: hostname,
        porta: port,
        token,
        urlOriginal: limpo
      };
    }

    // Caso 2: IP:PORTA digitado ou copiado com token (ex.: 192.168.0.10:41234/sync?token=...)
    if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+\//i.test(limpo)) {
      return interpretarLinkOuQrSync(`http://${limpo}`);
    }

    // Caso 3: Pacote JSON compacto direto em QR Code (modo offline rápido sem servidor)
    if (limpo.startsWith("{") && limpo.endsWith("}")) {
      try {
        const obj = JSON.parse(limpo);
        if (obj && (obj.dados || obj.projetos || obj.fios || obj.pt_qr)) {
          return { ok: true, tipo: "json_direto", payload: obj };
        }
      } catch {
        // não é JSON válido
      }
    }

    return {
      ok: false,
      erro: "Este QR Code não pertence à sincronização do Ponto & Trama."
    };
  }

  return {
    gerarQrSvg,
    decodificarQrDeImageData,
    lerQrDeFonte,
    lerQrDeArquivoImagem,
    requisitarHttpLan,
    descobrirHostsLan,
    calcularHmacSha256Hex,
    interpretarLinkOuQrSync
  };
})();
