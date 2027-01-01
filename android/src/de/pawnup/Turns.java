package de.pawnup;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Sieht im Hintergrund nach den Tagespartien und meldet sich, wenn man am Zug ist. Was zu prüfen ist, sagt die Web-App (js/duel.js, watch). */
public class Turns extends JobService {
    static final int JOB = 7, EVERY = 15 * 60 * 1000, LATE = 4 * 60 * 60 * 1000;
    static final String CHANNEL = "turns";
    /** Solange die App zu sehen ist, braucht es keine Mitteilung. */
    static volatile boolean visible;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("turns", MODE_PRIVATE); }

    /** Neuer Auftrag aus der Web-App. Ohne Partien wird nicht mehr nachgesehen. */
    static void plan(Context c, String json) throws JSONException {
        JobScheduler s = (JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE);
        if (new JSONObject(json).getJSONArray("games").length() == 0) {
            prefs(c).edit().clear().apply();
            s.cancel(JOB);
            return;
        }
        prefs(c).edit().putString("plan", json).apply();
        for (JobInfo j : s.getAllPendingJobs()) if (j.getId() == JOB) return; // neu planen würde die Wartezeit jedes Mal zurücksetzen
        s.schedule(new JobInfo.Builder(JOB, new ComponentName(c, Turns.class)).setPeriodic(EVERY).setPersisted(true).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override public boolean onStartJob(final JobParameters p) {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    String plan = prefs(Turns.this).getString("plan", null);
                    if (plan != null && !visible) {
                        JSONObject o = new JSONObject(plan);
                        tell(Turns.this, o, ask(o));
                    }
                } catch (Exception e) { /* kein Netz: beim nächsten Mal */ }
                jobFinished(p, false);
            }
        }).start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) { return false; }

    static JSONArray ask(JSONObject plan) throws IOException, JSONException {
        JSONArray games = plan.getJSONArray("games"), ids = new JSONArray(), keys = new JSONArray();
        for (int i = 0; i < games.length(); i++) {
            ids.put(games.getJSONObject(i).getString("id"));
            keys.put(games.getJSONObject(i).getString("key"));
        }
        HttpURLConnection c = (HttpURLConnection) new URL(plan.getString("url")).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        try {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("apikey", plan.getString("key"));
            c.getOutputStream().write(new JSONObject().put("p_ids", ids).put("p_keys", keys).toString().getBytes("UTF-8"));
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            InputStream in = c.getInputStream();
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            return new JSONArray(b.toString("UTF-8"));
        } finally { c.disconnect(); }
    }

    /** Meldet jeden neuen Stand nur einmal: dran, Zeit wird knapp oder Partie zu Ende. */
    static void tell(Context c, JSONObject plan, JSONArray states) throws JSONException {
        SharedPreferences sp = prefs(c);
        JSONArray games = plan.getJSONArray("games");
        for (int i = 0; i < states.length(); i++) {
            JSONObject s = states.getJSONObject(i);
            String id = s.getString("id"), me = s.getString("me"), text = null;
            int rev = s.getInt("rev"), seen = sp.getInt(id, 0);
            for (int k = 0; k < games.length(); k++) if (id.equals(games.getJSONObject(k).getString("id"))) seen = Math.max(seen, games.getJSONObject(k).getInt("seen"));
            boolean live = "live".equals(s.getString("state")), mine = live && me.equals(s.getString("turn"));
            SharedPreferences.Editor e = sp.edit();
            if (mine && s.getLong(me) < LATE && sp.getInt("late" + id, -1) != s.getJSONArray("moves").length()) {
                text = "late";
                e.putInt("late" + id, s.getJSONArray("moves").length());
            } else if (rev > seen && (mine || "over".equals(s.getString("state")) && !s.isNull("foe"))) text = mine ? "turn" : "over";
            e.putInt(id, Math.max(rev, seen)).apply();
            if (text != null) show(c, plan, id, plan.getString(text).replace("{foe}", s.isNull("foe") ? plan.getString("friend") : s.getString("foe")));
        }
    }

    private static void show(Context c, JSONObject plan, String id, String text) throws JSONException {
        NotificationManager m = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            m.createNotificationChannel(new NotificationChannel(CHANNEL, plan.getString("title"), NotificationManager.IMPORTANCE_DEFAULT));
            b = new Notification.Builder(c, CHANNEL);
        } else b = new Notification.Builder(c);
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("de.pawnup.app://duel?i=" + id.substring(0, 8)), c, MainActivity.class);
        m.notify(id, 1, b.setSmallIcon(R.drawable.turn).setContentTitle("Pawn Up").setContentText(text).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
    }
}
