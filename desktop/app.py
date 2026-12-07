#!/usr/bin/env python3
"""
Ponto & Trama — Aplicativo Desktop Nativo para Ubuntu (GTK 3 + WebKit2GTK)
- Carrega diretamente `frontend/` e `backend/` (mesma fonte de verdade do Web).
- Sobe o servidor local SQLite embarcado em porta fixa (18420) para preservar
  preferências e dados locais 100% offline.
- Usa a logo oficial (`frontend/assets/images/logo.png`) como ícone da janela e do dock.
"""

from __future__ import annotations

import os
import socket
import sys
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
LOGO_PATH = FRONTEND_DIR / "assets" / "images" / "logo.png"

sys.path.insert(0, str(BACKEND_DIR))
import server  # noqa: E402

APP_DATA_DIR = server.DATABASE_DIR / ".app-webview-data"

import gi  # noqa: E402

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("GdkPixbuf", "2.0")
gi.require_version("WebKit2", "4.1")

from gi.repository import Gdk, GdkPixbuf, Gio, GLib, Gtk, WebKit2  # noqa: E402

APP_ID = "ponto-e-trama"
APP_TITLE = "Ponto & Trama"
HOST = "127.0.0.1"
PORTA_PREFERENCIAL = 18420


def escolher_porta_local() -> int:
    """Prefere uma porta fixa (18420) para manter localStorage persistente entre sessões."""
    for porta in range(PORTA_PREFERENCIAL, PORTA_PREFERENCIAL + 10):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((HOST, porta))
                return porta
            except OSError:
                continue
    return 0


def pasta_downloads_usuario() -> Path:
    for nome in ("Downloads", "Transferências"):
        cand = Path.home() / nome
        if cand.exists() and cand.is_dir():
            return cand
    return Path.home()


class PontoTramaDesktopApp:
    def __init__(self) -> None:
        GLib.set_prgname(APP_ID)
        GLib.set_application_name(APP_TITLE)

        # 1. Inicializa o banco SQLite e o servidor HTTP local embarcado
        server.inicializar_banco()
        porta = escolher_porta_local()
        self.http_server = ThreadingHTTPServer((HOST, porta), server.PontoTramaHandler)
        self.http_server.daemon_threads = True
        self.porta_ativa = self.http_server.server_address[1]
        self.server_thread = threading.Thread(target=self.http_server.serve_forever, daemon=True)
        self.server_thread.start()

        # 2. Cria janela GTK nativa com ícone da logo e cor de fundo azul-marinho (zero flash branco)
        self.window = Gtk.Window(title=APP_TITLE)
        self.window.set_wmclass(APP_ID, APP_TITLE)
        self.window.set_role(APP_ID)
        larg_ini, alt_ini = self._calcular_tamanho_inicial()
        self.window.set_default_size(larg_ini, alt_ini)
        self.window.set_size_request(360, 520)
        self.window.set_position(Gtk.WindowPosition.CENTER)
        self._geometria_anterior: tuple[int, int, bool] | None = None
        self._camera_autorizada_sessao = False

        self._aplicar_icone_logo()
        self._aplicar_cor_fundo_janela()

        # 3. Configura WebView com dados persistentes, clipboard, upload e download
        APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
        data_manager = WebKit2.WebsiteDataManager(
            base_data_directory=str(APP_DATA_DIR / "data"),
            base_cache_directory=str(APP_DATA_DIR / "cache"),
        )
        web_context = WebKit2.WebContext.new_with_website_data_manager(data_manager)
        try:
            # Ativa cache de recursos decodificados em memória (navegação instantânea)
            web_context.set_cache_model(WebKit2.CacheModel.WEB_BROWSER)
        except Exception:
            pass
        web_context.connect("download-started", self._ao_iniciar_download)

        # Sinaliza explicitamente ao frontend que está rodando no App Desktop (ativa banco SQLite)
        user_content_manager = WebKit2.UserContentManager()
        user_content_manager.add_script(
            WebKit2.UserScript(
                "window.__PONTO_TRAMA_DESKTOP__ = true;",
                WebKit2.UserContentInjectedFrames.TOP_FRAME,
                WebKit2.UserScriptInjectionTime.START,
                None,
                None,
            )
        )

        self.webview = WebKit2.WebView(
            web_context=web_context,
            user_content_manager=user_content_manager,
        )
        self._configurar_webview()
        self.webview.connect("print", self._ao_imprimir)
        self.webview.connect("run-file-chooser", self._ao_escolher_arquivo)
        self.webview.connect("permission-request", self._ao_pedir_permissao)
        self.webview.connect("decide-policy", self._ao_decidir_politica)
        self.webview.connect("create", self._ao_criar_janela_externa)
        self.webview.connect("load-changed", self._ao_carregar_webview)
        self.webview.connect("motion-notify-event", self._ao_mover_ponteiro_webview)
        self.webview.connect("proximity-in-event", self._ao_proximidade_caneta, True)
        self.webview.connect("proximity-out-event", self._ao_proximidade_caneta, False)
        self.webview.connect("enter-notify-event", self._ao_entrar_ou_focar_webview)
        self.webview.connect("focus-in-event", self._ao_entrar_ou_focar_webview)
        for sinal_fs, ativo_fs in (("enter-fullscreen", True), ("leave-fullscreen", False)):
            try:
                self.webview.connect(sinal_fs, self._ao_alternar_fullscreen_webview, ativo_fs)
            except Exception:
                pass

        self.window.add(self.webview)
        self.window.connect("destroy", self._ao_fechar)
        self.window.connect("key-press-event", self._ao_pressionar_tecla)
        self.window.connect("window-state-event", self._ao_mudar_estado_janela)

        self.fullscreen_ativo = False
        self._cursor_caneta_precisa_restaurar = False
        self._ultimo_tipo_dispositivo_gdk = ""
        self._ultimo_aviso_caneta_us = 0
        self.mini_topo_ativo = False
        server.DESKTOP_MINI_TOPO_HOOK = self._alternar_mini_topo_remoto

        # Carrega a aplicação local (mesma base do Web, com SQLite ativado para o App)
        self.url_inicial = f"http://{HOST}:{self.porta_ativa}/?ambiente=desktop"
        self.webview.load_uri(self.url_inicial)

    def _aplicar_icone_logo(self) -> None:
        if LOGO_PATH.exists():
            try:
                pixbuf = GdkPixbuf.Pixbuf.new_from_file(str(LOGO_PATH))
                self.window.set_icon(pixbuf)
                Gtk.Window.set_default_icon(pixbuf)
            except Exception as exc:
                print(f"[App] Aviso ao carregar ícone da logo: {exc}", file=sys.stderr)

    def _aplicar_cor_fundo_janela(self) -> None:
        try:
            gtk_settings = Gtk.Settings.get_default()
            if gtk_settings is not None:
                gtk_settings.set_property("gtk-application-prefer-dark-theme", True)
        except Exception:
            pass
        css_provider = Gtk.CssProvider()
        css_provider.load_from_data(b"window { background-color: #0d1c42; }")
        Gtk.StyleContext.add_provider_for_screen(
            Gdk.Screen.get_default(),
            css_provider,
            Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION,
        )

    def _configurar_webview(self) -> None:
        bg = Gdk.RGBA()
        bg.parse("#0d1c42")
        self.webview.set_background_color(bg)

        settings = self.webview.get_settings()
        settings.set_enable_javascript(True)
        settings.set_enable_html5_local_storage(True)
        settings.set_enable_html5_database(True)
        settings.set_javascript_can_access_clipboard(True)
        settings.set_enable_smooth_scrolling(True)
        # Garante encaminhamento de eventos de mesa digitalizadora (proximidade, movimento fino, foco e entrada/saída)
        try:
            self.webview.add_events(
                Gdk.EventMask.POINTER_MOTION_MASK
                | Gdk.EventMask.BUTTON_PRESS_MASK
                | Gdk.EventMask.BUTTON_RELEASE_MASK
                | Gdk.EventMask.ENTER_NOTIFY_MASK
                | Gdk.EventMask.LEAVE_NOTIFY_MASK
                | Gdk.EventMask.FOCUS_CHANGE_MASK
                | Gdk.EventMask.PROXIMITY_IN_MASK
                | Gdk.EventMask.PROXIMITY_OUT_MASK
                | Gdk.EventMask.SMOOTH_SCROLL_MASK
            )
            self.webview.connect("realize", self._ao_realizar_webview)
        except Exception:
            pass
        # DevTools desativado em uso normal para evitar overhead de instrumentação (ative com PONTO_TRAMA_DEVTOOLS=1)
        settings.set_enable_developer_extras(os.environ.get("PONTO_TRAMA_DEVTOOLS") == "1")
        for attr, val in (
            ("set_hardware_acceleration_policy", WebKit2.HardwareAccelerationPolicy.ALWAYS),
            ("set_enable_accelerated_2d_canvas", True),
            ("set_enable_webgl", True),
            ("set_enable_page_cache", True),
            ("set_enable_media_stream", True),
            ("set_enable_mediasource", True),
        ):
            try:
                fn = getattr(settings, attr, None)
                if callable(fn):
                    fn(val)
            except Exception:
                pass

    def _calcular_tamanho_inicial(self) -> tuple[int, int]:
        """Limita o tamanho inicial a 90% da área útil do monitor (compatível com telas 1366x768)."""
        try:
            display = Gdk.Display.get_default()
            if display is not None:
                monitor = display.get_primary_monitor() or display.get_monitor(0)
                if monitor is not None:
                    area = monitor.get_workarea()
                    if area.width > 0 and area.height > 0:
                        largura = min(1320, max(360, int(area.width * 0.90)))
                        altura = min(840, max(520, int(area.height * 0.90)))
                        return largura, altura
        except Exception:
            pass
        return 1200, 720

    def _gerar_caminho_download_seguro(self, nome_arquivo: str) -> Path:
        pasta = pasta_downloads_usuario()
        nome_limpo = os.path.basename(nome_arquivo or "ponto-e-trama-backup.json")
        destino = pasta / nome_limpo
        if not destino.exists():
            return destino
        stem = destino.stem
        suffix = destino.suffix
        indice = 1
        while True:
            candidato = pasta / f"{stem} ({indice}){suffix}"
            if not candidato.exists():
                return candidato
            indice += 1

    def _ao_realizar_webview(self, widget: Gtk.Widget) -> None:
        try:
            gdk_win = widget.get_window()
            if gdk_win is not None and hasattr(gdk_win, "set_support_multidevice"):
                gdk_win.set_support_multidevice(True)
        except Exception:
            pass

    def _obter_cursor_padrao(self) -> Gdk.Cursor | None:
        try:
            display = self.window.get_display() or Gdk.Display.get_default()
            if display is None:
                return None
            cursor = Gdk.Cursor.new_from_name(display, "default")
            if cursor is None:
                cursor = Gdk.Cursor.new_for_display(display, Gdk.CursorType.LEFT_PTR)
            return cursor
        except Exception:
            return None

    def _restaurar_cursor_padrao(self) -> bool:
        try:
            cursor = self._obter_cursor_padrao()
            if cursor is None:
                return False
            for widget in (self.window, self.webview):
                gdk_win = widget.get_window() if widget is not None else None
                if gdk_win is not None:
                    gdk_win.set_cursor(cursor)
                    # Garante restauração também em sub-janelas GDK internas do WebKit2GTK
                    if hasattr(gdk_win, "get_children"):
                        for child in gdk_win.get_children() or []:
                            try:
                                child.set_cursor(cursor)
                            except Exception:
                                pass
            self._cursor_caneta_precisa_restaurar = False
        except Exception:
            pass
        return False

    def _classificar_dispositivo_gdk(self, event) -> str | None:
        try:
            device = event.get_source_device() if hasattr(event, "get_source_device") else None
            if device is None and hasattr(event, "device"):
                device = event.device
            if device is None:
                return None
            source = device.get_source()
            if source == Gdk.InputSource.ERASER:
                return "eraser"
            if source in (Gdk.InputSource.PEN, Gdk.InputSource.CURSOR, Gdk.InputSource.TABLET_PAD):
                return "pen"
            if source == Gdk.InputSource.MOUSE:
                return "mouse"
        except Exception:
            pass
        return None

    def _notificar_dispositivo_frontend(self, tipo: str, in_proximity: bool | None = None, forcar: bool = False) -> None:
        """Informa ao JS o dispositivo físico GDK (contorna WebKit2GTK reportando 'mouse' para canetas)."""
        try:
            agora_us = GLib.get_monotonic_time()
            delta_us = agora_us - self._ultimo_aviso_caneta_us
            # Limite rígido de IPC (evita event flooding em mesas 200-300Hz quando pen/mouse intercalam no XWayland/OTD)
            if not forcar and delta_us < 400_000:
                return
            if forcar and in_proximity is not False and tipo == self._ultimo_tipo_dispositivo_gdk and delta_us < 120_000:
                return
            self._ultimo_tipo_dispositivo_gdk = tipo
            self._ultimo_aviso_caneta_us = agora_us
            prox_js = "" if in_proximity is None else f",inProximity:{'true' if in_proximity else 'false'}"
            self.webview.run_javascript(
                f"if(window.InputCursorPT){{window.InputCursorPT.notificarDispositivoNativo('{tipo}',{{source:'gdk'{prox_js}}});}}",
                None,
                None,
            )
        except Exception:
            pass

    def _agendar_restauracao_cursor(self) -> None:
        self._cursor_caneta_precisa_restaurar = True
        GLib.idle_add(self._restaurar_cursor_padrao)
        GLib.timeout_add(120, self._restaurar_cursor_padrao)
        GLib.timeout_add(320, self._restaurar_cursor_padrao)

    def _sincronizar_estado_fullscreen_frontend(self, ativo: bool) -> None:
        try:
            estado_js = "true" if ativo else "false"
            self.webview.run_javascript(
                f"document.documentElement.classList.toggle('modo-tela-cheia-gtk',{estado_js});"
                f"window.dispatchEvent(new CustomEvent('ponto-trama:fullscreen-alterado',{{detail:{{ativo:{estado_js}}}}}));",
                None,
                None,
            )
        except Exception:
            pass

    def _ao_carregar_webview(self, _webview: WebKit2.WebView, load_event) -> None:
        try:
            if load_event == WebKit2.LoadEvent.FINISHED:
                self._sincronizar_estado_fullscreen_frontend(self.fullscreen_ativo)
                if self.fullscreen_ativo:
                    self._agendar_restauracao_cursor()
        except Exception:
            pass

    def _ao_mudar_estado_janela(self, _widget: Gtk.Widget, event: Gdk.EventWindowState) -> bool:
        try:
            em_fullscreen = bool(event.new_window_state & Gdk.WindowState.FULLSCREEN)
            mudou_fs = bool(event.changed_mask & Gdk.WindowState.FULLSCREEN) or (em_fullscreen != self.fullscreen_ativo)
            if mudou_fs:
                self.fullscreen_ativo = em_fullscreen
                self._sincronizar_estado_fullscreen_frontend(em_fullscreen)
                self._agendar_restauracao_cursor()
        except Exception:
            pass
        return False

    def _ao_alternar_fullscreen_webview(self, _webview: WebKit2.WebView, ativo: bool) -> bool:
        try:
            self.fullscreen_ativo = bool(ativo)
            self._sincronizar_estado_fullscreen_frontend(self.fullscreen_ativo)
            self._agendar_restauracao_cursor()
        except Exception:
            pass
        return False

    def _ao_proximidade_caneta(self, _widget: Gtk.Widget, event, em_proximidade: bool) -> bool:
        try:
            tipo = self._classificar_dispositivo_gdk(event) or "pen"
            if tipo in ("pen", "eraser"):
                if em_proximidade:
                    self._restaurar_cursor_padrao()
                self._notificar_dispositivo_frontend(tipo, in_proximity=em_proximidade, forcar=True)
        except Exception:
            pass
        return False

    def _ao_entrar_ou_focar_webview(self, _widget: Gtk.Widget, event) -> bool:
        try:
            if self.fullscreen_ativo or self._cursor_caneta_precisa_restaurar:
                self._restaurar_cursor_padrao()
            tipo = self._classificar_dispositivo_gdk(event)
            if tipo in ("pen", "eraser"):
                self._notificar_dispositivo_frontend(tipo, in_proximity=True)
        except Exception:
            pass
        return False

    def _ao_mover_ponteiro_webview(self, widget: Gtk.Widget, event: Gdk.EventMotion) -> bool:
        try:
            tipo = self._classificar_dispositivo_gdk(event)
            if tipo in ("pen", "eraser"):
                self._notificar_dispositivo_frontend(tipo, in_proximity=True)
                if self._cursor_caneta_precisa_restaurar:
                    self._restaurar_cursor_padrao()
            elif tipo == "mouse" and self._ultimo_tipo_dispositivo_gdk in ("pen", "eraser"):
                # Evita alternância frenética pen<->mouse em drivers que intercalam eventos sintéticos de mouse
                if (GLib.get_monotonic_time() - self._ultimo_aviso_caneta_us) >= 600_000:
                    self._notificar_dispositivo_frontend("mouse", forcar=True)
        except Exception:
            pass
        return False

    def _ao_iniciar_download(self, _context, download: WebKit2.Download) -> None:
        def decidir_destino(dl: WebKit2.Download, nome_sugerido: str) -> bool:
            destino = self._gerar_caminho_download_seguro(nome_sugerido or "ponto-e-trama-backup.json")
            dl.set_destination(destino.as_uri())
            return True

        download.connect("decide-destination", decidir_destino)

    def _eh_uri_externa(self, uri: str | None) -> bool:
        if not uri:
            return False
        u = uri.strip()
        if not (u.startswith("http://") or u.startswith("https://")):
            return False
        prefixos_locais = (
            f"http://{HOST}:{self.porta_ativa}",
            f"http://localhost:{self.porta_ativa}",
        )
        return not any(u.startswith(p) for p in prefixos_locais)

    def _abrir_no_navegador_sistema(self, uri: str) -> None:
        try:
            Gio.AppInfo.launch_default_for_uri(uri, None)
        except Exception:
            try:
                Gtk.show_uri_on_window(self.window, uri, Gdk.CURRENT_TIME)
            except Exception as exc:
                print(f"[App] Aviso ao abrir link externo ({uri}): {exc}", file=sys.stderr)

    def _ao_criar_janela_externa(self, _webview: WebKit2.WebView, navigation_action: WebKit2.NavigationAction):
        try:
            req = navigation_action.get_request()
            uri = req.get_uri() if req is not None else None
            if self._eh_uri_externa(uri):
                self._abrir_no_navegador_sistema(uri)
        except Exception as exc:
            print(f"[App] Aviso em create navigation: {exc}", file=sys.stderr)
        return None

    def _ao_decidir_politica(self, _webview: WebKit2.WebView, decision, decision_type) -> bool:
        try:
            if decision_type in (
                WebKit2.PolicyDecisionType.NAVIGATION_ACTION,
                WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION,
            ):
                nav_action = decision.get_navigation_action()
                req = nav_action.get_request() if nav_action is not None else None
                uri = req.get_uri() if req is not None else None
                if self._eh_uri_externa(uri):
                    self._abrir_no_navegador_sistema(uri)
                    decision.ignore()
                    return True
        except Exception as exc:
            print(f"[App] Aviso em decide-policy: {exc}", file=sys.stderr)
        return False

    def _ao_imprimir(self, _webview: WebKit2.WebView, print_operation: WebKit2.PrintOperation) -> bool:
        print_operation.run_dialog(self.window)
        return True

    def _ao_pedir_permissao(self, _webview: WebKit2.WebView, request: WebKit2.PermissionRequest) -> bool:
        """Exige confirmação visual na primeira solicitação de câmera para escanear QR Code de sincronização."""
        try:
            if isinstance(request, WebKit2.UserMediaPermissionRequest):
                if getattr(request, "get_is_for_video_device", lambda: True)():
                    if self._camera_autorizada_sessao:
                        request.allow()
                        return True
                    dialog = Gtk.MessageDialog(
                        transient_for=self.window,
                        flags=Gtk.DialogFlags.MODAL,
                        message_type=Gtk.MessageType.QUESTION,
                        buttons=Gtk.ButtonsType.YES_NO,
                        text="Permitir acesso à câmera?",
                    )
                    dialog.format_secondary_text(
                        "O Ponto & Trama solicitou acesso à câmera local para ler o QR Code de sincronização Wi-Fi."
                    )
                    resposta = dialog.run()
                    dialog.destroy()
                    if resposta == Gtk.ResponseType.YES:
                        self._camera_autorizada_sessao = True
                        request.allow()
                    else:
                        request.deny()
                    return True
        except Exception:
            pass
        return False

    def _ao_escolher_arquivo(self, _webview: WebKit2.WebView, request: WebKit2.FileChooserRequest) -> bool:
        dialog = Gtk.FileChooserDialog(
            title="Selecionar arquivo — Ponto & Trama",
            transient_for=self.window,
            action=Gtk.FileChooserAction.OPEN,
        )
        dialog.add_buttons(
            Gtk.STOCK_CANCEL,
            Gtk.ResponseType.CANCEL,
            Gtk.STOCK_OPEN,
            Gtk.ResponseType.ACCEPT,
        )
        dialog.set_select_multiple(bool(request.get_select_multiple()))

        try:
            mimes = request.get_mime_types() or []
        except Exception:
            mimes = []

        if mimes:
            filtro_esp = Gtk.FileFilter()
            eh_img = any("image" in m for m in mimes)
            eh_pdf = any("pdf" in m for m in mimes)
            eh_json = any("json" in m for m in mimes)
            if eh_img and eh_pdf:
                filtro_esp.set_name("Imagens e PDF")
                filtro_esp.add_mime_type("image/*")
                filtro_esp.add_mime_type("application/pdf")
                for ext in ("*.png", "*.jpg", "*.jpeg", "*.webp", "*.gif", "*.pdf"):
                    filtro_esp.add_pattern(ext)
            elif eh_img:
                filtro_esp.set_name("Imagens (PNG, JPG, WEBP)")
                filtro_esp.add_mime_type("image/*")
                for ext in ("*.png", "*.jpg", "*.jpeg", "*.webp", "*.gif", "*.bmp"):
                    filtro_esp.add_pattern(ext)
            elif eh_json:
                filtro_esp.set_name("Backup JSON (*.json)")
                filtro_esp.add_mime_type("application/json")
                filtro_esp.add_pattern("*.json")
            else:
                filtro_esp.set_name("Arquivos suportados")
                for m in mimes:
                    filtro_esp.add_mime_type(m)
            dialog.add_filter(filtro_esp)

        filtro_todos = Gtk.FileFilter()
        filtro_todos.set_name("Todos os arquivos")
        filtro_todos.add_pattern("*")
        dialog.add_filter(filtro_todos)

        resposta = dialog.run()
        if resposta == Gtk.ResponseType.ACCEPT:
            arquivos = dialog.get_filenames()
            if arquivos:
                request.select_files(arquivos)
            else:
                request.cancel()
        else:
            request.cancel()
        dialog.destroy()
        return True

    def _ao_pressionar_tecla(self, _widget, event: Gdk.EventKey) -> bool:
        ctrl = bool(event.state & Gdk.ModifierType.CONTROL_MASK)
        if ctrl and event.keyval in (Gdk.KEY_k, Gdk.KEY_K):
            self.webview.run_javascript(
                "if (window.BuscaGlobal) { window.BuscaGlobal.alternar(); }",
                None,
                None,
            )
            return True
        if event.keyval == Gdk.KEY_F5 or (ctrl and event.keyval in (Gdk.KEY_r, Gdk.KEY_R)):
            self.webview.reload_bypass_cache()
            return True
        if event.keyval == Gdk.KEY_F10:
            self._aplicar_mini_topo(not self.mini_topo_ativo)
            return True
        if event.keyval == Gdk.KEY_F11:
            if self.fullscreen_ativo:
                self.window.unfullscreen()
            else:
                self.window.fullscreen()
            self.fullscreen_ativo = not self.fullscreen_ativo
            self._sincronizar_estado_fullscreen_frontend(self.fullscreen_ativo)
            self._agendar_restauracao_cursor()
            return True
        return False

    def _alternar_mini_topo_remoto(self, ativo: bool) -> None:
        GLib.idle_add(self._aplicar_mini_topo, bool(ativo))

    def _aplicar_mini_topo(self, ativo: bool) -> bool:
        novo_estado = bool(ativo)
        try:
            self.window.set_keep_above(novo_estado)
            if novo_estado:
                if not self.mini_topo_ativo:
                    larg_atual, alt_atual = self.window.get_size()
                    maximizado = bool(self.window.is_maximized())
                    self._geometria_anterior = (larg_atual, alt_atual, maximizado)
                if self.fullscreen_ativo:
                    self.window.unfullscreen()
                    self.fullscreen_ativo = False
                self.window.unmaximize()
                self.window.resize(420, 580)
                self.window.set_title(f"📌 {APP_TITLE} (Sempre no Topo)")
            else:
                if self._geometria_anterior is not None:
                    larg_ant, alt_ant, era_max = self._geometria_anterior
                    self._geometria_anterior = None
                    if era_max:
                        self.window.maximize()
                    else:
                        self.window.resize(max(360, larg_ant), max(520, alt_ant))
                else:
                    larg_ini, alt_ini = self._calcular_tamanho_inicial()
                    self.window.resize(larg_ini, alt_ini)
                self.window.set_title(APP_TITLE)
            self.mini_topo_ativo = novo_estado
            estado_js = "true" if self.mini_topo_ativo else "false"
            self.webview.run_javascript(
                f"document.documentElement.classList.toggle('modo-mini-janela-topo',{estado_js});"
                f"document.querySelectorAll('.btn-mini-janela-topo').forEach(function(b){{b.classList.toggle('ativo',{estado_js});}});",
                None,
                None,
            )
        except Exception as exc:
            print(f"[App] Aviso ao alternar Mini-Topo: {exc}", file=sys.stderr)
        return False

    def _ao_fechar(self, *_args) -> None:
        try:
            if hasattr(server, "CANAL_SSE"):
                server.CANAL_SSE.encerrar_todos()
            if hasattr(server, "SYNC_MANAGER"):
                server.SYNC_MANAGER.encerrar()
            self.http_server.shutdown()
            self.http_server.server_close()
        except Exception:
            pass
        Gtk.main_quit()

    def executar(self) -> None:
        self.window.show_all()
        Gtk.main()


def main() -> None:
    app = PontoTramaDesktopApp()
    app.executar()


if __name__ == "__main__":
    main()
