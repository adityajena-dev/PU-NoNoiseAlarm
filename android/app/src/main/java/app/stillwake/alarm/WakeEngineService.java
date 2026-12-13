package app.stillwake.alarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import com.getcapacitor.JSObject;

public class WakeEngineService extends Service {
    public static final String CHANNEL_ID = "stillwake_alarm_channel_v2";
    public static final int NOTIFICATION_ID = 4102;

    private PowerManager.WakeLock partialWakeLock;
    private PowerManager.WakeLock screenWakeLock;

    @SuppressWarnings("deprecation")
    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            partialWakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "StillWake::WakeEnginePartialLock"
            );
            partialWakeLock.setReferenceCounted(false);

            screenWakeLock = pm.newWakeLock(
                PowerManager.FULL_WAKE_LOCK
                    | PowerManager.ACQUIRE_CAUSES_WAKEUP
                    | PowerManager.ON_AFTER_RELEASE,
                "StillWake::WakeEngineScreenLock"
            );
            screenWakeLock.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (partialWakeLock != null && !partialWakeLock.isHeld()) {
            partialWakeLock.acquire(20 * 60 * 1000L);
        }
        if (screenWakeLock != null && !screenWakeLock.isHeld()) {
            screenWakeLock.acquire(10 * 60 * 1000L);
        }

        String alarmId = intent != null ? intent.getStringExtra("alarmId") : "";
        String mode = intent != null ? intent.getStringExtra("mode") : "silent";
        String phase = intent != null ? intent.getStringExtra("phase") : "active";
        boolean sunriseEnabled = intent != null && intent.getBooleanExtra("sunriseEnabled", false);

        // Ensure plugin knows alarm is active & has pending launch payload even on cold start
        WakeEnginePlugin.setAlarmActive(true);
        if (alarmId != null && !alarmId.isEmpty()) {
            JSObject payload = new JSObject();
            payload.put("alarmId", alarmId);
            payload.put("phase", phase);
            payload.put("mode", mode);
            payload.put("sunriseEnabled", sunriseEnabled);
            payload.put("autoTriggerAlarm", true);
            WakeEnginePlugin.setPendingLaunchData(payload);
        }

        // Start vibration immediately before WebView finishes loading when in active wake phase
        if ("active".equals(phase) && ("silent".equals(mode) || !hasEarphoneConnected())) {
            startImmediateVibration();
        }

        Intent fullScreenIntent = new Intent(this, MainActivity.class);
        fullScreenIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_NO_USER_ACTION
        );
        fullScreenIntent.putExtra("autoTriggerAlarm", true);
        fullScreenIntent.putExtra("alarmId", alarmId);
        fullScreenIntent.putExtra("phase", phase);
        fullScreenIntent.putExtra("mode", mode);
        fullScreenIntent.putExtra("sunriseEnabled", sunriseEnabled);

        PendingIntent fullScreenPendingIntent = PendingIntent.getActivity(
            this,
            (alarmId + "_" + phase).hashCode(),
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String contentText = "sunrise".equals(phase)
            ? "Sunrise phase active"
            : ("earphone".equals(mode) ? "Earphone wake-up active" : "Silent vibration active");

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("StillWake")
            .setContentText(contentText)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(fullScreenPendingIntent)
            .setFullScreenIntent(fullScreenPendingIntent, true)
            .build();

        startForeground(NOTIFICATION_ID, notification);
        return START_STICKY;
    }

    private void startImmediateVibration() {
        Vibrator vibrator = getVibrator();
        if (vibrator == null || !vibrator.hasVibrator()) return;

        long[] timings = new long[]{0, 320, 480, 320, 780};
        int[] amplitudes = new int[]{0, 140, 0, 180, 0};

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createWaveform(timings, amplitudes, 0));
        } else {
            vibrator.vibrate(timings, 0);
        }
    }

    private Vibrator getVibrator() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
    }

    private boolean hasEarphoneConnected() {
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return false;
        AudioDeviceInfo[] devices = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
        for (AudioDeviceInfo device : devices) {
            int type = device.getType();
            if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                || type == AudioDeviceInfo.TYPE_USB_HEADSET
                || type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) {
                return true;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                return true;
            }
        }
        return false;
    }

    @Override
    public void onDestroy() {
        Vibrator vibrator = getVibrator();
        if (vibrator != null) {
            vibrator.cancel();
        }
        if (screenWakeLock != null && screenWakeLock.isHeld()) {
            screenWakeLock.release();
        }
        if (partialWakeLock != null && partialWakeLock.isHeld()) {
            partialWakeLock.release();
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "StillWake Alarm",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Wakes the screen over the lock screen for active alarms");
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            channel.setBypassDnd(true);
            channel.setSound(null, null);
            channel.enableVibration(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}
