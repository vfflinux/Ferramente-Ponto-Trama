#!/usr/bin/env python3
"""
Ponto & Trama — Template HTML/CSS/JS da Página Mobile de Sincronização Wi-Fi (100% Offline)
"""

from __future__ import annotations

import json


def renderizar_pagina_mobile(token: str, direcao: str, resumo_pc: dict) -> bytes:
    tok_js = json.dumps(token)
    dir_js = json.dumps(direcao)
    tot_proj = int(resumo_pc.get("projetos", 0))
    tot_fios = int(resumo_pc.get("fios", 0))
    tot_bib = int(resumo_pc.get("itens_biblioteca", 0))
    tot_am = int(resumo_pc.get("banco_amostras", 0))

    pagina = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
<title>Sincronização Wi-Fi — Ponto &amp; Trama</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    background: #0d1c42; color: #fcf1d0; min-height: 100vh;
    display: flex; flex-direction: column; align-items: center; padding: 18px 14px 36px 14px;
  }}
  .wrap {{ width: 100%; max-width: 460px; display: flex; flex-direction: column; gap: 14px; }}
  .topo {{ text-align: center; padding: 6px 0; }}
  .topo h1 {{ margin: 0; font-size: 21px; font-weight: 800; letter-spacing: 0.2px; }}
  .topo p {{ margin: 4px 0 0 0; font-size: 13px; color: rgba(252,241,208,0.74); }}
  .pill-ok {{
    display: inline-flex; align-items: center; gap: 6px; margin-top: 8px;
    background: rgba(61,214,140,0.16); border: 1px solid rgba(61,214,140,0.5);
    color: #9af5c9; font-size: 12px; font-weight: 700; padding: 4px 11px; border-radius: 999px;
  }}
  .card {{
    background: rgba(1,7,54,0.58); border: 1px solid rgba(252,241,208,0.16);
    border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 12px;
  }}
  .card h2 {{ margin: 0; font-size: 15px; font-weight: 800; }}
  .sub {{ font-size: 12.5px; color: rgba(252,241,208,0.74); margin: 0; line-height: 1.45; }}
  .stats {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }}
  .stat {{
    background: rgba(34,57,111,0.34); border: 1px solid rgba(252,241,208,0.12);
    border-radius: 10px; padding: 8px 10px; display: flex; justify-content: space-between;
    align-items: center; font-size: 12.5px;
  }}
  .stat strong {{ font-size: 15px; }}
  .dir-grid {{ display: grid; grid-template-columns: 1fr; gap: 8px; }}
  .btn-dir {{
    text-align: left; padding: 11px 12px; border-radius: 11px; cursor: pointer;
    background: rgba(34,57,111,0.28); border: 1.5px solid rgba(252,241,208,0.16);
    color: #fcf1d0; font-family: inherit; display: flex; flex-direction: column; gap: 2px;
  }}
  .btn-dir strong {{ font-size: 13.5px; }}
  .btn-dir span {{ font-size: 11.5px; color: rgba(252,241,208,0.72); }}
  .btn-dir.ativo {{ background: #2c4a91; border-color: #fcf1d0; }}
  .btn {{
    width: 100%; min-height: 46px; border-radius: 12px; border: none;
    font-family: inherit; font-size: 14.5px; font-weight: 800; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 14px;
  }}
  .btn-primario {{ background: #fcf1d0; color: #010736; }}
  .btn-secundario {{ background: rgba(34,57,111,0.65); color: #fcf1d0; border: 1px solid rgba(252,241,208,0.26); }}
  .btn:disabled {{ opacity: 0.45; cursor: not-allowed; }}
  .file-box {{
    border: 1.5px dashed rgba(252,241,208,0.35); border-radius: 12px; padding: 14px;
    text-align: center; background: rgba(34,57,111,0.2);
  }}
  .file-box input {{ width: 100%; color: #fcf1d0; font-size: 13px; }}
  .status-box {{
    padding: 12px; border-radius: 11px; font-size: 13px; font-weight: 600; line-height: 1.45;
    display: none;
  }}
  .status-box.ok {{ display: block; background: rgba(61,214,140,0.18); border: 1px solid #3dd68c; color: #b8f9d8; }}
  .status-box.erro {{ display: block; background: rgba(231,76,60,0.2); border: 1px solid #ff796c; color: #ffd0cb; }}
  .status-box.info {{ display: block; background: rgba(91,135,232,0.22); border: 1px solid #80abff; color: #dce8ff; }}
  .passos {{ font-size: 12px; color: rgba(252,241,208,0.72); margin: 0; padding-left: 18px; line-height: 1.55; }}
</style>
</head>
<body>
  <div class="wrap">
    <header class="topo">
      <h1>🧶 Ponto &amp; Trama</h1>
      <p>Sincronização Local via Wi-Fi (100% Offline)</p>
      <span class="pill-ok">✓ Conectado ao PC Ubuntu</span>
    </header>

    <section class="card" style="border-color: rgba(61,214,140,0.45); background: rgba(15,43,82,0.72);">
      <h2>⚡ Sincronização Direta no App</h2>
      <p class="sub">Para sincronizar projetos, bibliotecas e preferências <strong>automaticamente em 1 toque</strong> sem baixar arquivos manuais, abra o app <strong>Ponto &amp; Trama</strong> no celular e toque em <strong>Configurações → Sincronizar via QR Code → Escanear QR Code</strong>.</p>
    </section>

    <section class="card">
      <h2>Dados disponíveis no PC / Site</h2>
      <div class="stats">
        <div class="stat"><span>📂 Projetos</span><strong>{tot_proj}</strong></div>
        <div class="stat"><span>🧶 Fios</span><strong>{tot_fios}</strong></div>
        <div class="stat"><span>🪡 Agulhas/Acess.</span><strong>{tot_bib}</strong></div>
        <div class="stat"><span>📐 Amostras</span><strong>{tot_am}</strong></div>
      </div>
    </section>

    <section class="card">
      <h2>1. Direção da Sincronização</h2>
      <div class="dir-grid" id="dir-grid">
        <button type="button" class="btn-dir" data-dir="pc_para_celular">
          <strong>💻 → 📱 PC para Celular</strong>
          <span>Baixe o backup (.json) do Ubuntu para importar no celular.</span>
        </button>
        <button type="button" class="btn-dir" data-dir="celular_para_pc">
          <strong>📱 → 💻 Celular para PC</strong>
          <span>Envie o backup (.json) do celular para atualizar o Ubuntu.</span>
        </button>
        <button type="button" class="btn-dir" data-dir="mesclar">
          <strong>🔄 Mesclar (Merge inteligente)</strong>
          <span>Mantém a versão mais recente de cada item nos dois aparelhos.</span>
        </button>
      </div>
    </section>

    <section class="card" id="painel-pc-cel" style="display:none">
      <h2>2. Baixar backup do PC</h2>
      <p class="sub">Toque abaixo para salvar o arquivo <strong>.json</strong> do PC neste celular. Depois, abra o Ponto &amp; Trama no celular em <em>Configurações → Importar Arquivo</em> (um backup de segurança será criado automaticamente antes de aplicar).</p>
      <button type="button" class="btn btn-primario" id="btn-baixar-pc">📥 Baixar Backup do PC (.json)</button>
    </section>

    <section class="card" id="painel-upload" style="display:none">
      <h2 id="titulo-upload">2. Enviar backup do Celular</h2>
      <p class="sub" id="desc-upload">No app Ponto &amp; Trama do celular, exporte seu backup em <em>Configurações → Exportar Tudo</em> e selecione o arquivo <strong>.json</strong> abaixo:</p>
      <div class="file-box">
        <input type="file" id="input-arquivo-sync" accept=".json,application/json" />
      </div>
      <button type="button" class="btn btn-primario" id="btn-enviar-cel" disabled>📤 Enviar e Sincronizar</button>
      <button type="button" class="btn btn-secundario" id="btn-baixar-mesclado" style="display:none">📥 Baixar Arquivo Mesclado (.json)</button>
    </section>

    <div class="status-box" id="status-box" role="status"></div>

    <section class="card">
      <h2>🔒 Segurança &amp; Rollback</h2>
      <ol class="passos">
        <li>Conexão privada apenas no seu Wi-Fi local com token temporário.</li>
        <li>Antes de sobrescrever dados no PC, o sistema salva <code>backup_pre_sync.json</code> automaticamente.</li>
        <li>O servidor local fecha sozinho assim que a sincronização terminar.</li>
      </ol>
    </section>
  </div>

<script>
(function() {{
  const TOKEN = {tok_js};
  let direcao = {dir_js};
  let arquivoSelecionado = null;
  let blobMescladoUrl = null;

  const statusBox = document.getElementById("status-box");
  const painelPcCel = document.getElementById("painel-pc-cel");
  const painelUpload = document.getElementById("painel-upload");
  const tituloUpload = document.getElementById("titulo-upload");
  const descUpload = document.getElementById("desc-upload");
  const inpArq = document.getElementById("input-arquivo-sync");
  const btnEnviar = document.getElementById("btn-enviar-cel");
  const btnBaixarPc = document.getElementById("btn-baixar-pc");
  const btnBaixarMesclado = document.getElementById("btn-baixar-mesclado");

  function setStatus(tipo, msg) {{
    statusBox.className = "status-box " + tipo;
    statusBox.textContent = msg;
  }}

  function atualizarUI() {{
    document.querySelectorAll(".btn-dir").forEach((b) => {{
      b.classList.toggle("ativo", b.dataset.dir === direcao);
    }});
    if (direcao === "pc_para_celular") {{
      painelPcCel.style.display = "flex";
      painelUpload.style.display = "none";
    }} else {{
      painelPcCel.style.display = "none";
      painelUpload.style.display = "flex";
      if (direcao === "mesclar") {{
        tituloUpload.textContent = "2. Enviar .json para Mesclar (Merge)";
        descUpload.innerHTML = "Selecione o <strong>.json</strong> exportado do celular. O PC comparará as datas de modificação, atualizará o Ubuntu e devolverá o arquivo mesclado para você baixar aqui.";
        btnEnviar.textContent = "🔄 Mesclar PC + Celular";
      }} else {{
        tituloUpload.textContent = "2. Enviar backup do Celular para o PC";
        descUpload.innerHTML = "Selecione o <strong>.json</strong> exportado em <em>Configurações → Exportar Tudo</em> no celular para atualizar o Ubuntu.";
        btnEnviar.textContent = "📤 Enviar para o PC Ubuntu";
      }}
    }}
  }}

  document.querySelectorAll(".btn-dir").forEach((btn) => {{
    btn.addEventListener("click", async () => {{
      direcao = btn.dataset.dir;
      atualizarUI();
      try {{
        await fetch("/sync/direcao?token=" + encodeURIComponent(TOKEN), {{
          method: "POST",
          headers: {{ "Content-Type": "application/json" }},
          body: JSON.stringify({{ direcao }})
        }});
      }} catch (_e) {{}}
    }});
  }});

  inpArq.addEventListener("change", () => {{
    arquivoSelecionado = inpArq.files && inpArq.files[0] ? inpArq.files[0] : null;
    btnEnviar.disabled = !arquivoSelecionado;
  }});

  btnBaixarPc.addEventListener("click", async () => {{
    btnBaixarPc.disabled = true;
    setStatus("info", "Baixando backup do PC...");
    try {{
      const resp = await fetch("/sync/download?token=" + encodeURIComponent(TOKEN));
      if (!resp.ok) {{
        const err = await resp.json().catch(() => ({{}}));
        throw new Error(err.erro || "Falha ao baixar backup.");
      }}
      const texto = await resp.text();
      const blob = new Blob([texto], {{ type: "application/json;charset=utf-8" }});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ponto-e-trama-pc-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatus("ok", "✓ Backup do PC baixado! Agora importe este arquivo no app Ponto & Trama em Configurações → Importar Arquivo.");
    }} catch (e) {{
      setStatus("erro", "Erro: " + (e.message || e));
      btnBaixarPc.disabled = false;
    }}
  }});

  btnEnviar.addEventListener("click", async () => {{
    if (!arquivoSelecionado) return;
    btnEnviar.disabled = true;
    setStatus("info", "Validando e enviando dados ao PC...");
    try {{
      const texto = await arquivoSelecionado.text();
      JSON.parse(texto); // pré-validação rápida no navegador
      const resp = await fetch("/sync/upload?token=" + encodeURIComponent(TOKEN) + "&direcao=" + encodeURIComponent(direcao), {{
        method: "POST",
        headers: {{ "Content-Type": "application/json" }},
        body: texto
      }});
      const res = await resp.json();
      if (!resp.ok || !res.ok) {{
        throw new Error(res.erro || "Falha na sincronização.");
      }}
      if (direcao === "mesclar" && res.pacote_mesclado) {{
        const blob = new Blob([JSON.stringify(res.pacote_mesclado, null, 2)], {{ type: "application/json;charset=utf-8" }});
        if (blobMescladoUrl) URL.revokeObjectURL(blobMescladoUrl);
        blobMescladoUrl = URL.createObjectURL(blob);
        btnBaixarMesclado.style.display = "inline-flex";
        btnBaixarMesclado.onclick = () => {{
          const a = document.createElement("a");
          a.href = blobMescladoUrl;
          a.download = "ponto-e-trama-mesclado-" + new Date().toISOString().slice(0, 10) + ".json";
          document.body.appendChild(a);
          a.click();
          a.remove();
        }};
        btnBaixarMesclado.click();
        setStatus("ok", "✓ Merge concluído no PC (" + (res.resumo_texto || "atualizado") + ")! Baixe o arquivo mesclado acima e importe no app do celular para finalizar.");
      }} else {{
        setStatus("ok", "✓ Sincronização concluída! O PC Ubuntu foi atualizado com segurança (backup pré-sync salvo automaticamente).");
      }}
    }} catch (e) {{
      setStatus("erro", "Erro na validação/envio: " + (e.message || e));
      btnEnviar.disabled = false;
    }}
  }});

  atualizarUI();
}})();
</script>
</body>
</html>"""
    return pagina.encode("utf-8")

