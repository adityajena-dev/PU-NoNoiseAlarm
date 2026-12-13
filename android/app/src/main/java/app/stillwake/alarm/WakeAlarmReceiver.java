package app.stillwake.alarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

import androidx.core.content.ContextCompat;

public class WakeAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        if (pm != null) {
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "StillWake::AlarmReceiverLock");
            wl.acquire(10_000L);
        }

        try {
            String alarmId = intent.getStringExtra("alarmId");
            String phase = intent.getStringExtra("phase");
            String mode = intent.getStringExtra("mode");
            boolean sunriseEnabled = intent.getBooleanExtra("sunriseEnabled", false);

            // Start foreground service via ContextCompat to post FullScreenIntent + wake screen
            Intent serviceIntent = new Intent(context, WakeEngineService.class);
            serviceIntent.putExtra("alarmId", alarmId);
            serviceIntent.putExtra("phase", phase);
            serviceIntent.putExtra("mode", mode);
            serviceIntent.putExtra("sunriseEnabled", sunriseEnabled);
            ContextCompat.startForegroundService(context, serviceIntent);
        } finally {
            if (wl != null && wl.isHeld()) {
                wl.release();
            }
        }
    }
}
