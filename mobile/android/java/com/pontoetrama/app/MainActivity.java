package com.pontoetrama.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Ponto & Trama — Aplicativo Android 100% Local e Offline.
 *
 * - ZERO permissão de internet (INTERNET não existe no AndroidManifest).
 * - ZERO servidor HTTP externo ou socket TCP.
 * - ZERO abertura de navegador / páginas web externas.
 * - Tratamento nativo de WindowInsets (Android 15 Edge-to-Edge, barras do sistema,
 *   câmera/notch e teclado virtual) para nunca sobrepor relógio ou botões do celular.
 */
public class MainActivity extends Activity {

    private static final int REQ_FILE_CHOOSER = 1001;
    private static final int REQ_SAVE_FILE = 1002;
    private static final String HOST_LOCAL = "appassets.androidplatform.net";
    private static final String URL_INICIAL = "https://" + HOST_LOCAL + "/index.html";

    private FrameLayout rootContainer;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private String conteudoPendenteSalvar;
    private byte[] bytesPendentesSalvar;
    private final Map<String, byte[]> cacheAssets = new ConcurrentHashMap<>();

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        final int corInicial = Color.parseColor("#010736");
        aplicarCorBarrasSistema(corInicial);

        // Container raiz com padding nativo de WindowInsets (impede sobreposição com relógio e barra inferior no Android 15+)
        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(corInicial);
        rootContainer.setLayoutParams(new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0d1c42"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        if (Build.VERSION.SDK_INT >= 26) {
            webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        }
        rootContainer.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        rootContainer.setOnApplyWindowInsetsListener((view, insets) -> {
            int left, top, right, bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.ime()
                );
                left = bars.left;
                top = bars.top;
                right = bars.right;
                bottom = bars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }
            view.setPadding(left, top, right, bottom);
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : insets.consumeSystemWindowInsets();
        });

        setContentView(rootContainer);
        rootContainer.requestApplyInsets();

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setTextZoom(100);
        settings.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.TEXT_AUTOSIZING);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.addJavascriptInterface(new PonteAndroidNativa(), "PontoETramaAndroid");

        final AssetManager assets = getAssets();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null || !HOST_LOCAL.equalsIgnoreCase(uri.getHost())) {
                    return respostaVazia(403, "Offline");
                }

                String rawPath = uri.getPath();
                if (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) {
                    rawPath = "/index.html";
                }
                String rel;
                try {
                    rel = URLDecoder.decode(rawPath, "UTF-8");
                } catch (Exception e) {
                    rel = rawPath;
                }
                while (rel.startsWith("/")) {
                    rel = rel.substring(1);
                }
                if (rel.isEmpty()) {
                    rel = "index.html";
                }
                if (rel.contains("..")) {
                    return respostaVazia(403, "Forbidden");
                }

                try {
                    String mime = detectarMime(rel);
                    String encoding = isTexto(mime) ? "UTF-8" : null;
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Cache-Control", "no-store, must-revalidate");
                    byte[] dados = cacheAssets.get(rel);
                    if (dados == null) {
                        dados = lerAssetEmMemoria(assets, "frontend/" + rel);
                        if (dados.length <= 512 * 1024) {
                            cacheAssets.put(rel, dados);
                        }
                    }
                    return new WebResourceResponse(mime, encoding, 200, "OK", headers, new ByteArrayInputStream(dados));
                } catch (IOException e) {
                    return respostaVazia(404, "Not Found");
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && HOST_LOCAL.equalsIgnoreCase(uri.getHost())) {
                    return false;
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        webView.loadUrl(URL_INICIAL);
    }

    @SuppressWarnings("deprecation")
    private void aplicarCorBarrasSistema(int cor) {
        try {
            getWindow().setStatusBarColor(cor);
            getWindow().setNavigationBarColor(cor);
            if (rootContainer != null) {
                rootContainer.setBackgroundColor(cor);
            }
            if (Build.VERSION.SDK_INT >= 30) {
                WindowInsetsController ctrl = getWindow().getInsetsController();
                if (ctrl != null) {
                    // Ícones brancos nítidos sobre a barra escura da marca em todos os temas
                    ctrl.setSystemBarsAppearance(
                        0,
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                    );
                }
            }
        } catch (Exception ignored) {
        }
    }

    private class PonteAndroidNativa {
        @JavascriptInterface
        public boolean isNativo() {
            return true;
        }

        @JavascriptInterface
        public void atualizarTema(final String corHex) {
            runOnUiThread(() -> {
                try {
                    aplicarCorBarrasSistema(Color.parseColor(corHex));
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void manterTelaAcesa(final boolean ativo) {
            runOnUiThread(() -> {
                if (ativo) {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void salvarArquivo(final String nomeArquivo, final String conteudo) {
            conteudoPendenteSalvar = conteudo;
            bytesPendentesSalvar = null;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/json");
                    intent.putExtra(Intent.EXTRA_TITLE, nomeArquivo != null ? nomeArquivo : "ponto-e-trama-backup.json");
                    startActivityForResult(intent, REQ_SAVE_FILE);
                } catch (Exception e) {
                    conteudoPendenteSalvar = null;
                    Toast.makeText(MainActivity.this, "Não foi possível abrir o seletor de arquivos.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void salvarArquivoBase64(final String nomeArquivo, final String mimeType, final String base64Conteudo) {
            try {
                bytesPendentesSalvar = android.util.Base64.decode(base64Conteudo, android.util.Base64.DEFAULT);
                conteudoPendenteSalvar = null;
            } catch (Exception e) {
                bytesPendentesSalvar = null;
                return;
            }
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "application/octet-stream");
                    intent.putExtra(Intent.EXTRA_TITLE, nomeArquivo != null ? nomeArquivo : "ponto-e-trama-arquivo.png");
                    startActivityForResult(intent, REQ_SAVE_FILE);
                } catch (Exception e) {
                    bytesPendentesSalvar = null;
                    Toast.makeText(MainActivity.this, "Não foi possível abrir o seletor de arquivos.", Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER) {
            if (filePathCallback != null) {
                Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        if (requestCode == REQ_SAVE_FILE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && (conteudoPendenteSalvar != null || bytesPendentesSalvar != null)) {
                try (OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                    if (os != null) {
                        if (bytesPendentesSalvar != null) {
                            os.write(bytesPendentesSalvar);
                        } else {
                            os.write(conteudoPendenteSalvar.getBytes(StandardCharsets.UTF_8));
                        }
                        os.flush();
                        Toast.makeText(this, "Arquivo salvo no celular!", Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    Toast.makeText(this, "Erro ao salvar arquivo.", Toast.LENGTH_SHORT).show();
                }
            }
            conteudoPendenteSalvar = null;
            bytesPendentesSalvar = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript(
                "(function(){" +
                "  var hud = document.querySelector('#aranhas-debug-hud.aberto');" +
                "  if (hud) { if (typeof AranhasDebugHud !== 'undefined' && AranhasDebugHud.alternarPainel) AranhasDebugHud.alternarPainel(false); else hud.classList.remove('aberto'); return 'hud'; }" +
                "  var abertos = document.querySelectorAll('.modal-busca-global-overlay[style*=\"flex\"], .modal-overlay-atelie-pro[style*=\"flex\"], .popover-ponto-receita[style*=\"flex\"], #popover-termo-traduzido[style*=\"block\"], #popover-termo-traduzido[style*=\"flex\"], .overlay-contador-tela-toda[style*=\"flex\"], .overlay-pasta-aberta.aberto, .overlay-pasta-aberta[style*=\"flex\"], .drawer-overlay-proj.aberto, .drawer-overlay-proj[style*=\"flex\"], .drawer-overlay-bib.aberto, .drawer-overlay-bib[style*=\"flex\"], .drawer-overlay-estoque.aberto, .drawer-overlay-estoque[style*=\"flex\"], .modal-overlay-graf[style*=\"flex\"], .modal-overlay-cfg[style*=\"flex\"], .modal-overlay-proj[style*=\"flex\"], .modal-overlay-fio[style*=\"flex\"], .modal-overlay-bib[style*=\"flex\"], .modal-overlay-amostra[style*=\"flex\"], .modal-overlay-banco[style*=\"flex\"]');" +
                "  if (abertos.length > 0) { document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'})); return 'closed'; }" +
                "  var popupFer = document.querySelector('.popup-ferramentas-lateral.aberto');" +
                "  if (popupFer) { popupFer.classList.remove('aberto'); return 'popup'; }" +
                "  var chk = document.getElementById('opcao-menu');" +
                "  if (window.innerWidth <= 768 && chk && !chk.checked) { chk.checked = true; return 'menu'; }" +
                "  var home = document.getElementById('secao-home');" +
                "  if (home && home.style.display === 'none') {" +
                "    var btnHome = document.querySelector('.barraLateral .botaoFerramenta[data-ferramenta=\"home\"]');" +
                "    if (btnHome) { btnHome.click(); return 'home'; }" +
                "  }" +
                "  return 'exit';" +
                "})()",
                value -> {
                    if (value == null || value.contains("exit")) {
                        runOnUiThread(MainActivity.super::onBackPressed);
                    }
                }
            );
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.resumeTimers();
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        cacheAssets.clear();
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    private static byte[] lerAssetEmMemoria(AssetManager assets, String caminho) throws IOException {
        try (InputStream is = assets.open(caminho); ByteArrayOutputStream bos = new ByteArrayOutputStream(8192)) {
            byte[] buf = new byte[8192];
            int lidos;
            while ((lidos = is.read(buf)) != -1) {
                bos.write(buf, 0, lidos);
            }
            return bos.toByteArray();
        }
    }

    private static WebResourceResponse respostaVazia(int status, String reason) {
        return new WebResourceResponse(
            "text/plain",
            "UTF-8",
            status,
            reason,
            null,
            new ByteArrayInputStream(new byte[0])
        );
    }

    private static boolean isTexto(String mime) {
        return mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg");
    }

    private static String detectarMime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".gif")) return "image/gif";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }
}
