package de.pawnup;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Zeigt die mitgelieferte Web-App. Alle Dateien kommen aus der APK, nur Lichess-Aufgaben aus dem Internet. */
public class MainActivity extends Activity {
    /** Von Google für App-Dateien reservierter Name; Anfragen dorthin verlassen das Gerät nie. */
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/index.html";
    static final int DARK = 0xFF000000;
    static final int SAVE = 1, OPEN = 2, MAX = 1000000;
    private WebView web;
    private String backup;
    private Updater updater;
    /** Rückkehr von der Anmeldung oder eine Einladung zum Spielen, falls Android die App dafür neu starten musste. */
    private String login;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state == null) login = loginUrl(getIntent());
        web = new WebView(this);
        web.setBackgroundColor(getResources().getColor(R.color.win));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        updater = new Updater(this, new Updater.Listener() {
            @Override public void state(final String state, final int percent) {
                runOnUiThread(new Runnable() {
                    @Override public void run() { web.evaluateJavascript("window.pawnupUpdate && pawnupUpdate('" + state + "'," + percent + ")", null); }
                });
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new Client());
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
    }

    private static String loginUrl(Intent i) {
        Uri u = i == null || !Intent.ACTION_VIEW.equals(i.getAction()) ? null : i.getData();
        return u != null && "de.pawnup.app".equals(u.getScheme()) && ("login".equals(u.getHost()) || "join".equals(u.getHost()) || "duel".equals(u.getHost())) ? u.toString() : null;
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String u = loginUrl(i);
        if (u != null) web.evaluateJavascript("window.pawnupLogin && pawnupLogin(" + JSONObject.quote(u) + ")", null);
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onPause() { super.onPause(); Turns.visible = false; web.onPause(); }
    @Override protected void onResume() {
        super.onResume();
        Turns.visible = true;
        ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancelAll();
        web.onResume();
    }
    @Override protected void onDestroy() { unregisterReceiver(updater); web.destroy(); super.onDestroy(); }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        Uri u = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == SAVE) {
            boolean ok = false;
            if (u != null && backup != null) {
                try {
                    OutputStream out = getContentResolver().openOutputStream(u);
                    try { out.write(backup.getBytes("UTF-8")); } finally { out.close(); }
                    ok = true;
                } catch (IOException | RuntimeException e) { /* wird unten gemeldet */ }
            }
            backup = null;
            web.evaluateJavascript("window.pawnup && pawnup.saved(" + ok + ")", null);
        } else if (code == OPEN && u != null) {
            String text = "";
            try {
                InputStream in = getContentResolver().openInputStream(u);
                try {
                    ByteArrayOutputStream b = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while (b.size() <= MAX && (n = in.read(buf)) > 0) b.write(buf, 0, n);
                    if (b.size() <= MAX) text = b.toString("UTF-8");
                } finally { in.close(); }
            } catch (IOException | RuntimeException e) { /* leerer Text führt zur Fehlermeldung */ }
            web.evaluateJavascript("window.pawnup && pawnup.loaded(" + JSONObject.quote(text) + ")", null);
        }
    }

    private void pick(Intent i, int code) {
        try { startActivityForResult(i.addCategory(Intent.CATEGORY_OPENABLE), code); }
        catch (RuntimeException e) { web.evaluateJavascript("window.pawnup && pawnup.saved(false)", null); }
    }

    static String mime(String p) {
        String e = p.substring(p.lastIndexOf('.') + 1);
        if (e.equals("html")) return "text/html";
        if (e.equals("js")) return "text/javascript";
        if (e.equals("css")) return "text/css";
        if (e.equals("webp")) return "image/webp";
        if (e.equals("png")) return "image/png";
        if (e.equals("svg")) return "image/svg+xml";
        if (e.equals("wasm")) return "application/wasm";
        if (e.equals("woff2")) return "font/woff2";
        return "text/plain";
    }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath();
            if (p == null || p.equals("/")) p = "/index.html";
            String m = mime(p);
            try {
                boolean text = m.startsWith("text/") || m.endsWith("xml");
                return new WebResourceResponse(m, text ? "utf-8" : null, getAssets().open("www" + p));
            } catch (IOException e) {
                WebResourceResponse no = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                no.setStatusCodeAndReasonPhrase(404, "Not Found");
                return no;
            }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) return false;
            if ("https".equals(u.getScheme()) || "mailto".equals(u.getScheme())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (RuntimeException e) { /* kein Browser da */ }
            }
            return true;
        }
    }

    final class Bridge {
        /** Öffnet die Anmeldung im Browser. Google erlaubt sie in einer eingebetteten Ansicht nicht. */
        @JavascriptInterface public void login(final String url) {
            if (url.startsWith("https://")) runOnUiThread(new Runnable() {
                @Override public void run() {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (RuntimeException e) { /* kein Browser da */ }
                }
            });
        }

        @JavascriptInterface public String pendingLogin() { String u = login; login = null; return u == null ? "" : u; }

        /** Schickt eine Einladung über eine andere App. */
        @JavascriptInterface public void share(final String text) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try { startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)); } catch (RuntimeException e) { /* nichts zum Teilen da */ }
                }
            });
        }

        /** Spürbare Rückmeldung mit den Mustern des Systems. Die Namen kommen aus js/sound.js. */
        @JavascriptInterface public void haptic(String kind) { Haptics.play(MainActivity.this, kind); }

        /** Tagespartien, nach denen die App im Hintergrund sehen soll. */
        @JavascriptInterface public void watch(final String json) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Turns.plan(MainActivity.this, json);
                        if (Build.VERSION.SDK_INT >= 33 && new JSONObject(json).getBoolean("ask")) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 3);
                    } catch (org.json.JSONException | RuntimeException e) { /* dann ohne Mitteilungen */ }
                }
            });
        }

        /** Lädt und installiert die neue Version von der Website. */
        @JavascriptInterface public void update(String version, String sha) { updater.start(version, sha); }

        /** Sichert den Fortschritt in eine Datei, deren Ort man selbst aussucht. */
        @JavascriptInterface public void save(final String name, final String text) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    backup = text;
                    pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE);
                }
            });
        }

        @JavascriptInterface public void open() {
            runOnUiThread(new Runnable() {
                @Override public void run() { pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), OPEN); }
            });
        }

        /** Färbt Status- und Navigationsleiste passend zum hellen oder dunklen Design. */
        @JavascriptInterface public void bars(final boolean light) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    int flags = 0;
                    if (light && Build.VERSION.SDK_INT >= 23) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (light && Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    getWindow().getDecorView().setSystemUiVisibility(flags);
                    getWindow().setStatusBarColor(light ? Color.WHITE : DARK);
                    getWindow().setNavigationBarColor(light && Build.VERSION.SDK_INT >= 26 ? Color.WHITE : light ? Color.BLACK : DARK);
                    web.setBackgroundColor(light ? Color.WHITE : DARK);
                }
            });
        }
    }
}
