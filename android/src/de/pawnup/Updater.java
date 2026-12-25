package de.pawnup;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** Lädt die neue APK, vergleicht die Prüfsumme und übergibt sie an Android. Android prüft zusätzlich die Signatur. */
final class Updater extends BroadcastReceiver {
    interface Listener { void state(String state, int percent); }
    static final String APK = "https://pawn-up.github.io/pawn-up.apk";
    static final String DONE = "de.pawnup.INSTALLED";
    static final int MAX = 100000000;
    private final Activity app;
    private final Listener out;
    private boolean busy;

    Updater(Activity app, Listener out) {
        this.app = app;
        this.out = out;
        IntentFilter f = new IntentFilter(DONE);
        if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(this, f, "de.pawnup.UPDATE", null, Context.RECEIVER_NOT_EXPORTED);
        else app.registerReceiver(this, f, "de.pawnup.UPDATE", null);
    }

    synchronized void start(final String version, final String sha) {
        if (busy) return;
        busy = true;
        new Thread(new Runnable() {
            @Override public void run() {
                File f = new File(app.getCacheDir(), "update.apk");
                try {
                    String got = load(version.replaceAll("[^0-9.]", ""), f);
                    if (!got.equalsIgnoreCase(sha)) out.state("hash", 0);
                    else { out.state("ready", 100); install(f); }
                } catch (Exception e) {
                    out.state("fail", 0);
                } finally {
                    f.delete();
                    busy = false;
                }
            }
        }).start();
    }

    private String load(String version, File f) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(APK + "?v=" + version).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            int all = c.getContentLength(), sum = 0, last = -1, n;
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[32768];
            InputStream in = c.getInputStream();
            OutputStream o = new FileOutputStream(f);
            try {
                while ((n = in.read(buf)) > 0) {
                    o.write(buf, 0, n);
                    d.update(buf, 0, n);
                    sum += n;
                    if (sum > MAX) throw new IOException("zu groß");
                    int p = all > 0 ? (int) (100L * sum / all) : 0;
                    if (p != last) out.state("load", last = p);
                }
            } finally { o.close(); in.close(); }
            StringBuilder s = new StringBuilder();
            for (byte b : d.digest()) s.append(String.format("%02x", b & 255));
            return s.toString();
        } finally { c.disconnect(); }
    }

    private void install(File f) throws IOException {
        PackageInstaller pi = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(app.getPackageName());
        int id = pi.createSession(p);
        PackageInstaller.Session s = pi.openSession(id);
        try {
            InputStream in = new FileInputStream(f);
            OutputStream o = s.openWrite("app", 0, f.length());
            try {
                byte[] buf = new byte[32768];
                int n;
                while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
                s.fsync(o);
            } finally { o.close(); in.close(); }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(app, id, new Intent(DONE).setPackage(app.getPackageName()), flags).getIntentSender());
        } finally { s.close(); }
    }

    @Override public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) try { app.startActivity(ask); } catch (RuntimeException e) { out.state("cancel", 0); }
        } else if (st != PackageInstaller.STATUS_SUCCESS) out.state("cancel", 0);
    }
}
