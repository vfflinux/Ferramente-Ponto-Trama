package com.pontoetrama.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.LruCache;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

/**
 * Ponto & Trama — Aplicativo Android 100% Local e Privado.
 *
 * - WebView bloqueia 100% de requisições externas (serve apenas assets locais).
 * - Sincronização direta por QR Code no Wi-Fi local (ponte HTTP estrita somente para IPs LAN RFC1918).
 * - Scanner de câmera integrado para leitura instantânea do QR Code do app Ubuntu (.deb) ou Site.
 * - Tratamento nativo de WindowInsets (Android 15 Edge-to-Edge, barras do sistema,
 *   câmera/notch e teclado virtual) para nunca sobrepor relógio ou botões do celular.
 */
public class MainActivity extends Activity {

    private static final int REQ_FILE_CHOOSER = 1001;
    private static final int REQ_SAVE_FILE = 1002;
    private static final int REQ_CAMERA_PERMISSION = 1003;
    private static final int PORTA_UDP_DISCOVERY = 18422;
    private static final String HOST_LOCAL = "appassets.androidplatform.net";
    private static final String URL_INICIAL = "https://" + HOST_LOCAL + "/index.html";
    private static final String STATE_ARQUIVO_PENDENTE = "pt_arquivo_pendente_salvar";
    private static final int LIMITE_CACHE_ASSETS_BYTES = 6 * 1024 * 1024;
    private static final int LIMITE_INLINE_LAN_BYTES = 256 * 1024;
    private static final int READ_TIMEOUT_SYNC_MS = 45000;
    private static final int MAX_RETRIES_LAN = 2;

    private FrameLayout rootContainer;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebCameraRequest;
    private boolean aguardandoPermissaoParaWeb = false;
    private String caminhoArquivoTempSalvar;
    private final LruCache<String, byte[]> cacheAssets = new LruCache<String, byte[]>(LIMITE_CACHE_ASSETS_BYTES) {
        @Override
        protected int sizeOf(String key, byte[] value) {
            return value != null ? value.length : 0;
        }
    };
    private final ConcurrentHashMap<String, File> respostasLanGrandes = new ConcurrentHashMap<>();
    private final AtomicInteger requisicoesLanAtivas = new AtomicInteger(0);
    private volatile boolean manterTelaUsuario = false;
    private volatile boolean manterTelaSyncSessao = false;
    private final ExecutorService lanExecutor = Executors.newCachedThreadPool();
    private volatile boolean interceptarBotoesVolume = false;
    private OnBackInvokedCallback predictiveBackCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (savedInstanceState != null) {
            caminhoArquivoTempSalvar = savedInstanceState.getString(STATE_ARQUIVO_PENDENTE);
        }
        limparRespostasLanTemporarias();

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
        settings.setAllowFileAccess(false);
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

                // Entrega streaming de respostas grandes da LAN (> 256 KB) via cache em disco sem travar evaluateJavascript
                if (rel.startsWith("__lan_resp/")) {
                    String chaveResp = rel.substring("__lan_resp/".length()).replaceAll("[^a-zA-Z0-9_-]", "");
                    final File arqResp = respostasLanGrandes.remove(chaveResp);
                    if (arqResp == null || !arqResp.exists()) {
                        return respostaVazia(404, "Not Found");
                    }
                    try {
                        Map<String, String> headersLan = new HashMap<>();
                        headersLan.put("Cache-Control", "no-store, must-revalidate");
                        headersLan.put("Access-Control-Allow-Origin", "https://" + HOST_LOCAL);
                        InputStream streamAutoRemove = new FileInputStream(arqResp) {
                            @Override
                            public void close() throws IOException {
                                try {
                                    super.close();
                                } finally {
                                    //noinspection ResultOfMethodCallIgnored
                                    arqResp.delete();
                                }
                            }
                        };
                        return new WebResourceResponse("application/json", "UTF-8", 200, "OK", headersLan, streamAutoRemove);
                    } catch (IOException e) {
                        //noinspection ResultOfMethodCallIgnored
                        arqResp.delete();
                        return respostaVazia(500, "Read Error");
                    }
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
                if (uri != null && request.isForMainFrame()) {
                    String scheme = uri.getScheme();
                    if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                        abrirUriExternaNativa(uri);
                    }
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (request == null || request.getOrigin() == null
                        || !HOST_LOCAL.equalsIgnoreCase(request.getOrigin().getHost())) {
                        if (request != null) request.deny();
                        return;
                    }
                    boolean pedeVideo = false;
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                            pedeVideo = true;
                            break;
                        }
                    }
                    if (!pedeVideo) {
                        request.deny();
                        return;
                    }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    } else {
                        pendingWebCameraRequest = request;
                        aguardandoPermissaoParaWeb = true;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA_PERMISSION);
                    }
                });
            }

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

        if (Build.VERSION.SDK_INT >= 33) {
            predictiveBackCallback = this::processarNavegacaoVoltar;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                predictiveBackCallback
            );
        }

        webView.loadUrl(URL_INICIAL);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (caminhoArquivoTempSalvar != null) {
            outState.putString(STATE_ARQUIVO_PENDENTE, caminhoArquivoTempSalvar);
        }
    }

    private boolean gravarBytesTempParaSalvar(byte[] dados) {
        limparArquivoTempSalvar();
        if (dados == null) return false;
        try {
            File temp = File.createTempFile("pt_pending_save_", ".tmp", getCacheDir());
            try (FileOutputStream fos = new FileOutputStream(temp)) {
                fos.write(dados);
                fos.flush();
            }
            caminhoArquivoTempSalvar = temp.getAbsolutePath();
            return true;
        } catch (IOException e) {
            caminhoArquivoTempSalvar = null;
            return false;
        }
    }

    private void limparRespostasLanTemporarias() {
        for (File arq : respostasLanGrandes.values()) {
            try {
                if (arq != null && arq.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    arq.delete();
                }
            } catch (Exception ignored) {
            }
        }
        respostasLanGrandes.clear();
        try {
            File cache = getCacheDir();
            File[] lista = cache != null ? cache.listFiles() : null;
            if (lista != null) {
                for (File f : lista) {
                    if (f.getName().startsWith("pt_lan_resp_") && f.isFile()) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void atualizarFlagKeepScreenOn() {
        runOnUiThread(() -> {
            boolean deveManter = manterTelaUsuario || manterTelaSyncSessao || requisicoesLanAtivas.get() > 0;
            if (deveManter) {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    private void limparArquivoTempSalvar() {
        if (caminhoArquivoTempSalvar != null) {
            try {
                File f = new File(caminhoArquivoTempSalvar);
                if (f.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
            } catch (Exception ignored) {
            }
            caminhoArquivoTempSalvar = null;
        }
    }

    private static boolean isHostLanPrivado(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase();
        if (h.isEmpty()) return false;
        if ("localhost".equals(h) || "127.0.0.1".equals(h) || h.endsWith(".local") || h.endsWith(".lan")) {
            return true;
        }
        String[] partes = h.split("\\.");
        if (partes.length == 4) {
            try {
                int a = Integer.parseInt(partes[0]);
                int b = Integer.parseInt(partes[1]);
                int c = Integer.parseInt(partes[2]);
                int d = Integer.parseInt(partes[3]);
                if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) {
                    return false;
                }
                if (a == 10 || a == 127) return true;
                if (a == 192 && b == 168) return true;
                if (a == 172 && b >= 16 && b <= 31) return true;
                if (a == 100 && b >= 64 && b <= 127) return true;
            } catch (NumberFormatException ignored) {
                return false;
            }
        }
        return false;
    }

    private void abrirUriExternaNativa(final Uri uri) {
        if (uri == null) return;
        runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                startActivity(intent);
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "Não foi possível abrir o link externo.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void emitirEventoJs(final String nomeFnGlobal, final String payloadJson) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String script = "if (typeof window." + nomeFnGlobal + " === 'function') { window." + nomeFnGlobal + "(" + payloadJson + "); }";
            webView.evaluateJavascript(script, null);
        });
    }

    @SuppressWarnings("deprecation")
    private void aplicarCorBarrasSistema(int cor) {
        try {
            getWindow().setStatusBarColor(cor);
            getWindow().setNavigationBarColor(cor);
            if (rootContainer != null) {
                rootContainer.setBackgroundColor(cor);
            }
            double r = Color.red(cor) / 255.0;
            double g = Color.green(cor) / 255.0;
            double b = Color.blue(cor) / 255.0;
            double luminancia = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            boolean fundoClaro = luminancia > 0.5;

            if (Build.VERSION.SDK_INT >= 30) {
                WindowInsetsController ctrl = getWindow().getInsetsController();
                if (ctrl != null) {
                    int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    ctrl.setSystemBarsAppearance(fundoClaro ? mask : 0, mask);
                }
            } else {
                View decor = getWindow().getDecorView();
                int flags = decor.getSystemUiVisibility();
                if (fundoClaro) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= 26) {
                        flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    }
                } else {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= 26) {
                        flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    }
                }
                decor.setSystemUiVisibility(flags);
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
            manterTelaUsuario = ativo;
            atualizarFlagKeepScreenOn();
        }

        @JavascriptInterface
        public void definirSyncAtivo(final boolean ativo) {
            manterTelaSyncSessao = ativo;
            atualizarFlagKeepScreenOn();
        }

        @JavascriptInterface
        public void definirCapturaVolumeContador(final boolean ativo) {
            interceptarBotoesVolume = ativo;
        }

        @JavascriptInterface
        public void abrirUrlExterna(final String url) {
            if (url == null || url.trim().isEmpty()) return;
            try {
                Uri uri = Uri.parse(url.trim());
                String scheme = uri.getScheme();
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    abrirUriExternaNativa(uri);
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void salvarArquivo(final String nomeArquivo, final String conteudo) {
            byte[] dados = (conteudo != null ? conteudo : "").getBytes(StandardCharsets.UTF_8);
            if (!gravarBytesTempParaSalvar(dados)) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Erro ao preparar arquivo temporário.", Toast.LENGTH_SHORT).show());
                return;
            }
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/json");
                    intent.putExtra(Intent.EXTRA_TITLE, nomeArquivo != null ? nomeArquivo : "ponto-e-trama-backup.json");
                    startActivityForResult(intent, REQ_SAVE_FILE);
                } catch (Exception e) {
                    limparArquivoTempSalvar();
                    Toast.makeText(MainActivity.this, "Não foi possível abrir o seletor de arquivos.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void salvarArquivoBase64(final String nomeArquivo, final String mimeType, final String base64Conteudo) {
            byte[] decodificado;
            try {
                decodificado = android.util.Base64.decode(base64Conteudo, android.util.Base64.DEFAULT);
            } catch (Exception e) {
                limparArquivoTempSalvar();
                return;
            }
            if (!gravarBytesTempParaSalvar(decodificado)) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Erro ao preparar arquivo temporário.", Toast.LENGTH_SHORT).show());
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
                    limparArquivoTempSalvar();
                    Toast.makeText(MainActivity.this, "Não foi possível abrir o seletor de arquivos.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public boolean temPermissaoCamera() {
            return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void solicitarPermissaoCamera() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    emitirEventoJs("__aoPermissaoCameraNativa", "true");
                } else {
                    aguardandoPermissaoParaWeb = false;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA_PERMISSION);
                }
            });
        }

        @JavascriptInterface
        public boolean abrirScannerExternoSeDisponivel() {
            // Scanner moderno integrado via câmera do WebView (sem dependência do intent legado ZXing)
            return false;
        }

        @JavascriptInterface
        public void descobrirHostsLanUdp(final String reqId, final String instanceIdAlvo, final int timeoutMs) {
            lanExecutor.execute(() -> {
                JSONObject resposta = new JSONObject();
                JSONArray hosts = new JSONArray();
                Set<String> chavesVistas = new HashSet<>();
                DatagramSocket socket = null;
                try {
                    resposta.put("reqId", reqId != null ? reqId : "");
                    int limiteMs = Math.max(400, Math.min(4000, timeoutMs > 0 ? timeoutMs : 1600));
                    socket = new DatagramSocket();
                    socket.setBroadcast(true);
                    socket.setSoTimeout(350);

                    JSONObject probe = new JSONObject();
                    probe.put("pt_discover", 1);
                    if (instanceIdAlvo != null && !instanceIdAlvo.trim().isEmpty()) {
                        probe.put("instance_id", instanceIdAlvo.trim());
                    }
                    byte[] payloadProbe = probe.toString().getBytes(StandardCharsets.UTF_8);

                    Set<InetAddress> destinos = new HashSet<>();
                    try {
                        destinos.add(InetAddress.getByName("255.255.255.255"));
                    } catch (Exception ignored) {
                    }
                    try {
                        Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
                        while (ifaces != null && ifaces.hasMoreElements()) {
                            NetworkInterface nif = ifaces.nextElement();
                            if (!nif.isUp() || nif.isLoopback()) continue;
                            for (InterfaceAddress ia : nif.getInterfaceAddresses()) {
                                InetAddress bcast = ia.getBroadcast();
                                if (bcast != null) destinos.add(bcast);
                            }
                        }
                    } catch (Exception ignored) {
                    }

                    for (InetAddress dest : destinos) {
                        try {
                            socket.send(new DatagramPacket(payloadProbe, payloadProbe.length, dest, PORTA_UDP_DISCOVERY));
                        } catch (IOException ignored) {
                        }
                    }

                    long fim = System.currentTimeMillis() + limiteMs;
                    byte[] buf = new byte[1024];
                    while (System.currentTimeMillis() < fim) {
                        try {
                            DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                            socket.receive(pkt);
                            String txt = new String(pkt.getData(), 0, pkt.getLength(), StandardCharsets.UTF_8);
                            JSONObject ann = new JSONObject(txt);
                            if (ann.optInt("pt_announce", 0) != 1) continue;
                            String instId = ann.optString("instance_id", "");
                            int porta = ann.optInt("porta", 0);
                            String ipOrigem = pkt.getAddress() != null ? pkt.getAddress().getHostAddress() : ann.optString("ip", "");
                            if (instId.isEmpty() || porta <= 0 || !isHostLanPrivado(ipOrigem)) continue;
                            if (instanceIdAlvo != null && !instanceIdAlvo.trim().isEmpty() && !instanceIdAlvo.trim().equals(instId)) {
                                continue;
                            }
                            String chave = instId + "@" + ipOrigem + ":" + porta;
                            if (chavesVistas.add(chave)) {
                                JSONObject item = new JSONObject();
                                item.put("instance_id", instId);
                                item.put("nome_host", ann.optString("nome_host", "Ponto & Trama PC"));
                                item.put("ip", ipOrigem);
                                item.put("porta", porta);
                                item.put("versao", ann.optString("versao", ""));
                                hosts.put(item);
                                if (instanceIdAlvo != null && !instanceIdAlvo.trim().isEmpty()) {
                                    break;
                                }
                            }
                        } catch (SocketTimeoutException ignored) {
                            // continua aguardando até fim do timeoutMs
                        } catch (Exception ignored) {
                        }
                    }
                    resposta.put("ok", true);
                    resposta.put("hosts", hosts);
                } catch (Exception e) {
                    try {
                        resposta.put("ok", false);
                        resposta.put("hosts", hosts);
                        resposta.put("erro", e.getMessage() != null ? e.getMessage() : "Falha na descoberta UDP LAN.");
                    } catch (Exception ignored) {
                    }
                } finally {
                    if (socket != null) {
                        socket.close();
                    }
                }
                emitirEventoJs("__aoDescobertaUdpLan", resposta.toString());
            });
        }

        @JavascriptInterface
        public void requisitarSyncLan(final String reqId, final String metodo, final String urlAlvo, final String corpoJson) {
            requisitarSyncLanComHeaders(reqId, metodo, urlAlvo, corpoJson, "{}");
        }

        @JavascriptInterface
        public void requisitarSyncLanComHeaders(
            final String reqId,
            final String metodo,
            final String urlAlvo,
            final String corpoJson,
            final String headersJson
        ) {
            lanExecutor.execute(() -> {
                requisicoesLanAtivas.incrementAndGet();
                atualizarFlagKeepScreenOn();
                JSONObject resposta = new JSONObject();
                String idLimpo = (reqId != null ? reqId : "lan").replaceAll("[^a-zA-Z0-9_-]", "");
                try {
                    resposta.put("reqId", reqId != null ? reqId : "");
                    URL parsed = new URL(urlAlvo);
                    String proto = parsed.getProtocol();
                    if (!"http".equalsIgnoreCase(proto) && !"https".equalsIgnoreCase(proto)) {
                        throw new IllegalArgumentException("Protocolo inválido para sincronização local.");
                    }
                    if (!isHostLanPrivado(parsed.getHost())) {
                        throw new SecurityException("Bloqueado por segurança: apenas IPs de rede local (Wi-Fi LAN) são permitidos.");
                    }

                    String met = (metodo != null && !metodo.trim().isEmpty()) ? metodo.trim().toUpperCase() : "GET";
                    Map<String, String> cabecalhosExtras = new HashMap<>();
                    if (headersJson != null && !headersJson.trim().isEmpty()) {
                        try {
                            JSONObject hj = new JSONObject(headersJson);
                            Iterator<String> it = hj.keys();
                            while (it.hasNext()) {
                                String k = it.next();
                                String v = hj.optString(k, "");
                                if (!v.isEmpty()) cabecalhosExtras.put(k, v);
                            }
                        } catch (Exception ignored) {
                        }
                    }
                    // Se o token ainda veio na query string, promove automaticamente para cabeçalho X-Sync-Token
                    if (!cabecalhosExtras.containsKey("X-Sync-Token") && parsed.getQuery() != null) {
                        for (String par : parsed.getQuery().split("&")) {
                            int eq = par.indexOf('=');
                            if (eq > 0 && "token".equals(par.substring(0, eq))) {
                                cabecalhosExtras.put("X-Sync-Token", URLDecoder.decode(par.substring(eq + 1), "UTF-8"));
                                break;
                            }
                        }
                    }

                    byte[] bytesEnvio = null;
                    boolean envioComprimidoGzip = false;
                    if ("POST".equals(met) || "PUT".equals(met)) {
                        byte[] bytesBrutos = (corpoJson != null ? corpoJson : "{}").getBytes(StandardCharsets.UTF_8);
                        if (bytesBrutos.length > 2048) {
                            ByteArrayOutputStream gzBos = new ByteArrayOutputStream(Math.max(512, bytesBrutos.length / 3));
                            try (GZIPOutputStream gzos = new GZIPOutputStream(gzBos)) {
                                gzos.write(bytesBrutos);
                            }
                            bytesEnvio = gzBos.toByteArray();
                            envioComprimidoGzip = true;
                        } else {
                            bytesEnvio = bytesBrutos;
                        }
                    }

                    IOException ultimaFalhaRede = null;
                    boolean concluido = false;
                    for (int tentativa = 0; tentativa <= MAX_RETRIES_LAN && !concluido; tentativa++) {
                        if (tentativa > 0) {
                            try {
                                Thread.sleep(tentativa == 1 ? 300L : 750L);
                            } catch (InterruptedException ie) {
                                Thread.currentThread().interrupt();
                                break;
                            }
                        }
                        HttpURLConnection conn = null;
                        try {
                            conn = (HttpURLConnection) parsed.openConnection();
                            conn.setRequestMethod(met);
                            conn.setConnectTimeout(6000);
                            conn.setReadTimeout(READ_TIMEOUT_SYNC_MS);
                            conn.setUseCaches(false);
                            conn.setRequestProperty("Accept", "application/json, text/plain, */*");
                            conn.setRequestProperty("Accept-Encoding", "gzip");
                            for (Map.Entry<String, String> entry : cabecalhosExtras.entrySet()) {
                                conn.setRequestProperty(entry.getKey(), entry.getValue());
                            }

                            if (bytesEnvio != null) {
                                conn.setDoOutput(true);
                                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                                if (envioComprimidoGzip) {
                                    conn.setRequestProperty("Content-Encoding", "gzip");
                                }
                                conn.setFixedLengthStreamingMode(bytesEnvio.length);
                                try (OutputStream os = conn.getOutputStream()) {
                                    os.write(bytesEnvio);
                                    os.flush();
                                }
                            }

                            int status = conn.getResponseCode();
                            InputStream rawIs = status >= 200 && status < 400 ? conn.getInputStream() : conn.getErrorStream();
                            String corpoInline = "";
                            File arquivoGrande = null;
                            long totalBytesLidos = 0L;

                            if (rawIs != null) {
                                String codificacaoResp = conn.getContentEncoding();
                                boolean ehGzip = codificacaoResp != null && codificacaoResp.toLowerCase().contains("gzip");
                                ByteArrayOutputStream bos = new ByteArrayOutputStream(8192);
                                OutputStream diskOut = null;
                                try (InputStream in = ehGzip ? new GZIPInputStream(rawIs) : rawIs) {
                                    byte[] buf = new byte[8192];
                                    int n;
                                    while ((n = in.read(buf)) != -1) {
                                        totalBytesLidos += n;
                                        if (diskOut == null && (bos.size() + n) > LIMITE_INLINE_LAN_BYTES) {
                                            arquivoGrande = File.createTempFile("pt_lan_resp_", ".json", getCacheDir());
                                            diskOut = new FileOutputStream(arquivoGrande);
                                            bos.writeTo(diskOut);
                                            bos.reset();
                                        }
                                        if (diskOut != null) {
                                            diskOut.write(buf, 0, n);
                                        } else {
                                            bos.write(buf, 0, n);
                                        }
                                    }
                                    if (diskOut != null) {
                                        diskOut.flush();
                                    } else {
                                        corpoInline = new String(bos.toByteArray(), StandardCharsets.UTF_8);
                                    }
                                } finally {
                                    if (diskOut != null) {
                                        try {
                                            diskOut.close();
                                        } catch (IOException ignored) {
                                        }
                                    }
                                }
                            }

                            resposta.put("ok", status >= 200 && status < 300);
                            resposta.put("status", status);
                            if (arquivoGrande != null) {
                                respostasLanGrandes.put(idLimpo, arquivoGrande);
                                resposta.put("bodyUrl", "https://" + HOST_LOCAL + "/__lan_resp/" + idLimpo);
                                resposta.put("bodyBytes", totalBytesLidos);
                            } else {
                                resposta.put("body", corpoInline);
                            }
                            concluido = true;
                        } catch (IOException ioEx) {
                            ultimaFalhaRede = ioEx;
                            if (tentativa >= MAX_RETRIES_LAN) {
                                throw ioEx;
                            }
                        } finally {
                            if (conn != null) {
                                conn.disconnect();
                            }
                        }
                    }
                    if (!concluido && ultimaFalhaRede != null) {
                        throw ultimaFalhaRede;
                    }
                } catch (Exception e) {
                    try {
                        resposta.put("ok", false);
                        resposta.put("status", 0);
                        resposta.put("erro", e.getMessage() != null ? e.getMessage() : "Falha ao conectar na rede Wi-Fi local.");
                    } catch (Exception ignored) {
                    }
                } finally {
                    requisicoesLanAtivas.decrementAndGet();
                    atualizarFlagKeepScreenOn();
                }
                emitirEventoJs("__aoRespostaSyncLan", resposta.toString());
            });
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == REQ_CAMERA_PERMISSION) {
            boolean concedida = grantResults != null && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (aguardandoPermissaoParaWeb && pendingWebCameraRequest != null) {
                if (concedida) {
                    pendingWebCameraRequest.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    pendingWebCameraRequest.deny();
                }
                pendingWebCameraRequest = null;
                aguardandoPermissaoParaWeb = false;
            }
            emitirEventoJs("__aoPermissaoCameraNativa", concedida ? "true" : "false");
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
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
            if (resultCode == RESULT_OK && data != null && data.getData() != null && caminhoArquivoTempSalvar != null) {
                File arquivoOrigem = new File(caminhoArquivoTempSalvar);
                if (arquivoOrigem.exists()) {
                    try (InputStream fis = new FileInputStream(arquivoOrigem);
                         OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                        if (os != null) {
                            byte[] buf = new byte[8192];
                            int lidos;
                            while ((lidos = fis.read(buf)) != -1) {
                                os.write(buf, 0, lidos);
                            }
                            os.flush();
                            Toast.makeText(this, "Arquivo salvo no celular!", Toast.LENGTH_SHORT).show();
                        }
                    } catch (Exception e) {
                        Toast.makeText(this, "Erro ao salvar arquivo.", Toast.LENGTH_SHORT).show();
                    }
                }
            }
            limparArquivoTempSalvar();
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();
        if (interceptarBotoesVolume && (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN)) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                String direcao = (keyCode == KeyEvent.KEYCODE_VOLUME_UP) ? "\"up\"" : "\"down\"";
                emitirEventoJs("__aoBotaoVolumeContador", direcao);
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    private void processarNavegacaoVoltar() {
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
                        runOnUiThread(this::encerrarOuMinimizarApp);
                    }
                }
            );
        } else {
            encerrarOuMinimizarApp();
        }
    }

    @SuppressWarnings("deprecation")
    private void encerrarOuMinimizarApp() {
        if (Build.VERSION.SDK_INT >= 33) {
            finish();
        } else {
            super.onBackPressed();
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        processarNavegacaoVoltar();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) {
            webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('pt:app-pause'));", null);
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
            webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('pt:app-resume'));", null);
        }
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && predictiveBackCallback != null) {
            try {
                getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(predictiveBackCallback);
            } catch (Exception ignored) {
            }
            predictiveBackCallback = null;
        }
        if (isFinishing()) {
            limparArquivoTempSalvar();
        }
        limparRespostasLanTemporarias();
        lanExecutor.shutdownNow();
        cacheAssets.evictAll();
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
