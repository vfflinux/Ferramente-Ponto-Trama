#!/usr/bin/env python3
"""
Ponto & Trama — Gerador de QR Code SVG 100% Offline em Python Puro (ISO/IEC 18004, ECC-M)
Suporta Byte Mode, Versões 1 a 10 (até 213 bytes — ideal para URLs LAN).
"""

from __future__ import annotations

# (total_codewords, ec_codewords_per_block, blocks_g1, data_cw_g1, blocks_g2, data_cw_g2)
_QR_TABELA_M: dict[int, tuple[int, int, int, int, int, int]] = {
    1:  (26,  10, 1, 16, 0,  0),
    2:  (44,  16, 1, 28, 0,  0),
    3:  (70,  26, 1, 44, 0,  0),
    4:  (100, 18, 2, 32, 0,  0),
    5:  (134, 24, 2, 43, 0,  0),
    6:  (172, 16, 4, 27, 0,  0),
    7:  (196, 18, 4, 31, 0,  0),
    8:  (242, 22, 2, 38, 2, 39),
    9:  (292, 22, 3, 36, 2, 37),
    10: (346, 26, 4, 43, 1, 44),
}

_QR_ALINHAMENTO: dict[int, list[int]] = {
    1:  [],
    2:  [6, 18],
    3:  [6, 22],
    4:  [6, 26],
    5:  [6, 30],
    6:  [6, 34],
    7:  [6, 22, 38],
    8:  [6, 24, 42],
    9:  [6, 26, 46],
    10: [6, 28, 50],
}

# Tabelas GF(256) com polinômio primitivo 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
_GF_EXP = [0] * 512
_GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    _GF_EXP[_i] = _x
    _GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _GF_EXP[_i] = _GF_EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _GF_EXP[_GF_LOG[a] + _GF_LOG[b]]


def _rs_gerador(grau: int) -> list[int]:
    poly = [1]
    for i in range(grau):
        fator = [1, _GF_EXP[i]]
        novo = [0] * (len(poly) + 1)
        for j, a in enumerate(poly):
            novo[j] ^= _gf_mul(a, fator[0])
            novo[j + 1] ^= _gf_mul(a, fator[1])
        poly = novo
    return poly


def _rs_resto(dados: list[int], n_ec: int) -> list[int]:
    gen = _rs_gerador(n_ec)
    res = list(dados) + [0] * n_ec
    for i in range(len(dados)):
        coef = res[i]
        if coef != 0:
            for j in range(1, len(gen)):
                res[i + j] ^= _gf_mul(gen[j], coef)
    return res[len(dados):]


def _qr_bch_formato(ec_bits: int, mask: int) -> int:
    """Calcula os 15 bits de informação de formato (ECC + máscara) com BCH(15,5)."""
    data = (ec_bits << 3) | mask
    rem = data
    for _ in range(10):
        rem = (rem << 1) ^ ((rem >> 9) * 0x537)
    return ((data << 10) | rem) ^ 0x5412


def _qr_bch_versao(versao: int) -> int:
    """Calcula os 18 bits de informação de versão (para versões >= 7)."""
    rem = versao
    for _ in range(12):
        rem = (rem << 1) ^ ((rem >> 11) * 0x1F25)
    return (versao << 12) | rem


def _qr_construir_matriz(texto: str) -> list[list[int]]:
    raw = texto.encode("utf-8")
    n_bytes = len(raw)

    versao = 0
    for v in range(1, 11):
        _, _, b1, d1, b2, d2 = _QR_TABELA_M[v]
        cap_data = b1 * d1 + b2 * d2
        overhead_bits = 4 + (8 if v <= 9 else 16)
        if overhead_bits + n_bytes * 8 <= cap_data * 8:
            versao = v
            break
    if versao == 0:
        raise ValueError("URL longa demais para QR Code local (máx. Versão 10).")

    _, ec_len, b1, d1, b2, d2 = _QR_TABELA_M[versao]
    cap_data = b1 * d1 + b2 * d2

    # 1. Monta fluxo de bits (Byte Mode = 0100)
    bits: list[int] = []

    def push_bits(val: int, length: int) -> None:
        for i in range(length - 1, -1, -1):
            bits.append((val >> i) & 1)

    push_bits(0b0100, 4)
    push_bits(n_bytes, 8 if versao <= 9 else 16)
    for b in raw:
        push_bits(b, 8)

    # Terminador (até 4 zeros) + padding até múltiplo de 8
    max_bits = cap_data * 8
    push_bits(0, min(4, max_bits - len(bits)))
    while len(bits) % 8 != 0:
        bits.append(0)

    data_cw: list[int] = []
    for i in range(0, len(bits), 8):
        byte_val = 0
        for bit in bits[i : i + 8]:
            byte_val = (byte_val << 1) | bit
        data_cw.append(byte_val)

    pad_seq = (0xEC, 0x11)
    pad_idx = 0
    while len(data_cw) < cap_data:
        data_cw.append(pad_seq[pad_idx % 2])
        pad_idx += 1

    # 2. Divide em blocos, calcula Reed-Solomon e intercala
    blocos_dados: list[list[int]] = []
    blocos_ec: list[list[int]] = []
    pos = 0
    for count, dlen in ((b1, d1), (b2, d2)):
        for _ in range(count):
            bloco = data_cw[pos : pos + dlen]
            pos += dlen
            blocos_dados.append(bloco)
            blocos_ec.append(_rs_resto(bloco, ec_len))

    stream: list[int] = []
    max_dlen = max(len(b) for b in blocos_dados)
    for i in range(max_dlen):
        for bloco in blocos_dados:
            if i < len(bloco):
                stream.append(bloco[i])
    for i in range(ec_len):
        for ec in blocos_ec:
            stream.append(ec[i])

    # 3. Prepara grade e padrões fixos (Finder, Separator, Alignment, Timing, Dark Module)
    size = 17 + 4 * versao
    mod = [[0] * size for _ in range(size)]
    func = [[False] * size for _ in range(size)]

    def set_func(r: int, c: int, val: int) -> None:
        if 0 <= r < size and 0 <= c < size:
            mod[r][c] = val
            func[r][c] = True

    def desenhar_finder(r0: int, c0: int) -> None:
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = r0 + dr, c0 + dc
                if 0 <= r < size and 0 <= c < size:
                    dentro = 0 <= dr <= 6 and 0 <= dc <= 6
                    preto = dentro and (
                        dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4)
                    )
                    set_func(r, c, 1 if preto else 0)

    desenhar_finder(0, 0)
    desenhar_finder(0, size - 7)
    desenhar_finder(size - 7, 0)

    # Alignment patterns
    coords = _QR_ALINHAMENTO[versao]
    for r in coords:
        for c in coords:
            if func[r][c]:
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    preto = max(abs(dr), abs(dc)) != 1
                    set_func(r + dr, c + dc, 1 if preto else 0)

    # Timing patterns
    for i in range(8, size - 8):
        if not func[6][i]:
            set_func(6, i, 1 if i % 2 == 0 else 0)
        if not func[i][6]:
            set_func(i, 6, 1 if i % 2 == 0 else 0)

    # Dark module + reserva áreas de formato
    set_func(4 * versao + 9, 8, 1)
    for i in range(9):
        if not func[8][i]:
            set_func(8, i, 0)
        if not func[i][8]:
            set_func(i, 8, 0)
    for i in range(8):
        set_func(8, size - 1 - i, 0)
        set_func(size - 1 - i, 8, 0)

    # Reserva áreas de versão (>= 7)
    if versao >= 7:
        vbits = _qr_bch_versao(versao)
        for i in range(18):
            bit = (vbits >> i) & 1
            a = size - 11 + (i % 3)
            b = i // 3
            set_func(a, b, bit)
            set_func(b, a, bit)

    # 4. Preenche os bits de dados em zigue-zague (direita -> esquerda, pulando coluna 6)
    bit_idx = 0
    total_bits = len(stream) * 8
    col = size - 1
    subindo = True
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if subindo else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not func[r][c]:
                    bit = 0
                    if bit_idx < total_bits:
                        bit = (stream[bit_idx >> 3] >> (7 - (bit_idx & 7))) & 1
                    mod[r][c] = bit
                    bit_idx += 1
        col -= 2
        subindo = not subindo

    # 5. Avalia as 8 máscaras padrão e escolhe a de menor penalidade
    def aplicar_mascara(m: int) -> list[list[int]]:
        g = [row[:] for row in mod]
        for r in range(size):
            for c in range(size):
                if func[r][c]:
                    continue
                if (
                    (m == 0 and (r + c) % 2 == 0)
                    or (m == 1 and r % 2 == 0)
                    or (m == 2 and c % 3 == 0)
                    or (m == 3 and (r + c) % 3 == 0)
                    or (m == 4 and ((r // 2) + (c // 3)) % 2 == 0)
                    or (m == 5 and (r * c) % 2 + (r * c) % 3 == 0)
                    or (m == 6 and ((r * c) % 2 + (r * c) % 3) % 2 == 0)
                    or (m == 7 and ((r + c) % 2 + (r * c) % 3) % 2 == 0)
                ):
                    g[r][c] ^= 1

        # Escreve bits de formato (ECC M = 00)
        fmt = _qr_bch_formato(0b00, m)
        for i in range(6):
            g[8][i] = (fmt >> (14 - i)) & 1
        g[8][7] = (fmt >> 8) & 1
        g[8][8] = (fmt >> 7) & 1
        g[7][8] = (fmt >> 6) & 1
        for i in range(6):
            g[5 - i][8] = (fmt >> (5 - i)) & 1

        for i in range(8):
            g[8][size - 1 - i] = (fmt >> i) & 1
        for i in range(7):
            g[size - 7 + i][8] = (fmt >> (14 - i)) & 1
        return g

    def penalidade(g: list[list[int]]) -> int:
        score = 0
        # Regra 1: corridas >= 5 na mesma cor
        for linha in g:
            run = 1
            for i in range(1, size):
                if linha[i] == linha[i - 1]:
                    run += 1
                else:
                    if run >= 5:
                        score += 3 + (run - 5)
                    run = 1
            if run >= 5:
                score += 3 + (run - 5)
        for c in range(size):
            run = 1
            for r in range(1, size):
                if g[r][c] == g[r - 1][c]:
                    run += 1
                else:
                    if run >= 5:
                        score += 3 + (run - 5)
                    run = 1
            if run >= 5:
                score += 3 + (run - 5)
        # Regra 2: blocos 2x2
        for r in range(size - 1):
            for c in range(size - 1):
                v = g[r][c]
                if v == g[r][c + 1] == g[r + 1][c] == g[r + 1][c + 1]:
                    score += 3
        # Regra 4: balanço de módulos escuros
        escuros = sum(sum(row) for row in g)
        pct = abs(escuros * 100 // (size * size) - 50)
        score += (pct // 5) * 10
        return score

    melhor_g = None
    melhor_p = 10**9
    for m in range(8):
        cand = aplicar_mascara(m)
        p = penalidade(cand)
        if p < melhor_p:
            melhor_p = p
            melhor_g = cand

    assert melhor_g is not None
    return melhor_g


def gerar_qr_svg(texto: str, quiet_zone: int = 4) -> str:
    """Gera um SVG vetorial compacto do QR Code 100% offline."""
    matriz = _qr_construir_matriz(texto)
    n = len(matriz)
    total = n + quiet_zone * 2
    partes = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'width="220" height="220" shape-rendering="crispEdges" role="img" '
        f'aria-label="QR Code de sincronização Wi-Fi">',
        f'<rect width="{total}" height="{total}" fill="#ffffff"/>',
        '<path fill="#0b1533" d="',
    ]
    cmds: list[str] = []
    for r, row in enumerate(matriz):
        y = r + quiet_zone
        c = 0
        while c < n:
            if row[c]:
                ini = c
                while c < n and row[c]:
                    c += 1
                x = ini + quiet_zone
                w = c - ini
                cmds.append(f"M{x},{y}h{w}v1h-{w}z")
            else:
                c += 1
    partes.append("".join(cmds))
    partes.append('"/></svg>')
    return "".join(partes)


