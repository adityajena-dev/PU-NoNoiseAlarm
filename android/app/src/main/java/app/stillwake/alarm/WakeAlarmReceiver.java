package app.stillwake.alarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;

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

            // Start foreground service so Android does not kill the process
            Intent serviceIntent = new Intent(context, WakeEngineService.class);
            serviceIntent.putExtra("alarmId", alarmId);
            serviceIntent.putExtra("phase", phase);
            serviceIntent.putExtra("mode", mode);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent);
            } else {
                context.startService(serviceIntent);
            }

            // Launch MainActivity over the lock screen
            Intent activityIntent = new Intent(context, MainActivity.class);
            activityIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
            );
            activityIntent.putExtra("alarmId", alarmId);
            activityIntent.putExtra("phase", phase);
            activityIntent.putExtra("mode", mode);
            activityIntent.putExtra("sunriseEnabled", sunriseEnabled);
            context.startActivity(activityIntent);
        } finally {
            if (wl != null && wl.isHeld()) {
                wl.release();
            }
        }
    }
}
