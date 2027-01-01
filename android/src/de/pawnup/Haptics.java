package de.pawnup;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Jedes Ereignis fühlt sich anders an: kurze Systemklicks für Züge, steigende Muster für Erfolg, dumpfe für Fehler. */
final class Haptics {
    private Haptics() {}

    static void play(Context c, String kind) {
        Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        switch (kind) {
            case "grab": case "roll": case "queen": click(v, 2, 8, 70); break; // EFFECT_TICK
            case "move": click(v, 0, 12, 140); break; // EFFECT_CLICK
            case "capture": click(v, 5, 20, 255); break; // EFFECT_HEAVY_CLICK
            case "castle": wave(v, new long[]{0, 12, 100, 16}, new int[]{0, 130, 0, 190}); break;
            case "check": wave(v, new long[]{0, 12, 55, 24}, new int[]{0, 130, 0, 255}); break;
            case "mate": wave(v, new long[]{0, 30, 60, 90}, new int[]{0, 255, 0, 200}); break;
            case "fall": wave(v, new long[]{0, 45, 90, 18, 60, 10}, new int[]{0, 255, 0, 130, 0, 70}); break;
            case "good": wave(v, new long[]{0, 12, 70, 22}, new int[]{0, 110, 0, 210}); break;
            case "promote": case "brilliant": case "queens": wave(v, new long[]{0, 10, 55, 14, 55, 24}, new int[]{0, 80, 0, 150, 0, 230}); break;
            case "win": wave(v, new long[]{0, 14, 75, 18, 75, 24, 90, 60}, new int[]{0, 90, 0, 140, 0, 190, 0, 255}); break;
            case "bad": wave(v, new long[]{0, 70}, new int[]{0, 150}); break;
            case "heart": wave(v, new long[]{0, 60, 80, 45}, new int[]{0, 220, 0, 120}); break;
            case "lose": wave(v, new long[]{0, 110}, new int[]{0, 100}); break;
            case "no": wave(v, new long[]{0, 14, 35, 14}, new int[]{0, 110, 0, 110}); break;
            default: break; // alles andere bleibt ohne Vibration
        }
    }

    private static void click(Vibrator v, int effect, long ms, int strength) {
        if (Build.VERSION.SDK_INT >= 29) v.vibrate(VibrationEffect.createPredefined(effect));
        else if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, strength));
        else v.vibrate(ms);
    }

    private static void wave(Vibrator v, long[] times, int[] strengths) {
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(times, strengths, -1));
        else v.vibrate(times, -1);
    }
}
