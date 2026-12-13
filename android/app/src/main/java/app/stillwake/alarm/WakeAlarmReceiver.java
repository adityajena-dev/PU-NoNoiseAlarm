package app.stillwake.alarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

import androidx.core.content.ContextCompat;

public class WakeAlarmReceiver extends BroadcastReceiver {
    @SuppressWarnings("deprecation")
    @Override
    public void onReceive(Context context, Intent intent) {
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            PowerManager.WakeLock wl = pm.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                    | PowerManager.ACQUIRE_CAUSES_WAKEUP
                    | PowerManager.ON_AFTER_RELEASE,
                "StillWake::AlarmReceiverLock"
            );
            wl.setReferenceCounted(false);
            wl.acquire(15_000L);
        }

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
    }
}
