package app.stillwake.alarm;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.bluetooth.BluetoothDevice;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WakeEngine")
public class WakeEnginePlugin extends Plugin {
    private static final long TEN_MINUTES_MS = 10 * 60 * 1000L;

    private static WakeEnginePlugin instance;
    private static boolean alarmActive = false;
    private static JSObject pendingLaunchData = null;

    private AudioTrack audioTrack;
    private Thread audioThread;
    private volatile boolean audioRunning = false;
    private BroadcastReceiver disconnectReceiver;

    @Override
    public void load() {
        instance = this;
    }

    public static boolean isAlarmActive() {
        return alarmActive;
    }

    public static void setAlarmActive(boolean active) {
        alarmActive = active;
    }

    public static void setPendingLaunchData(JSObject data) {
        pendingLaunchData = data;
        if (instance != null && data != null) {
            instance.notifyListeners("alarmTriggered", data);
        }
    }

    public static void boostBrightnessOnActivity(float level) {
        if (instance != null && instance.getActivity() != null) {
            instance.getActivity().runOnUiThread(() -> {
                WindowManager.LayoutParams lp = instance.getActivity().getWindow().getAttributes();
                lp.screenBrightness = level;
                instance.getActivity().getWindow().setAttributes(lp);
            });
        }
    }

    public static void notifyVolumePressed(int keyCode) {
        if (instance != null) {
            JSObject payload = new JSObject();
            payload.put("keyCode", keyCode);
            instance.notifyListeners("volumeButtonPressed", payload);
        }
    }

    @PluginMethod
    public void getPendingAlarm(PluginCall call) {
        JSObject result = pendingLaunchData != null ? pendingLaunchData : new JSObject();
        pendingLaunchData = null;
        call.resolve(result);
    }

    @PluginMethod
    public void getPendingLaunchAlarm(PluginCall call) {
        getPendingAlarm(call);
    }

    @PluginMethod
    public void clearPendingAlarm(PluginCall call) {
        clearPendingStateInternal();
        call.resolve();
    }

    private void clearPendingStateInternal() {
        alarmActive = false;
        pendingLaunchData = null;
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().setIntent(new Intent()));
        }
        Intent serviceIntent = new Intent(getContext(), WakeEngineService.class);
        getContext().stopService(serviceIntent);
    }

    @PluginMethod
    public void checkPermissions(PluginCall call) {
        Context ctx = getContext();
        boolean exactAlarm = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            exactAlarm = am != null && am.canScheduleExactAlarms();
        }
        boolean overlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
        boolean fullScreenIntent = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            fullScreenIntent = nm != null && nm.canUseFullScreenIntent();
        }

        JSObject result = new JSObject();
        result.put("exactAlarm", exactAlarm);
        result.put("overlay", overlay);
        result.put("fullScreenIntent", fullScreenIntent);
        result.put("allGranted", exactAlarm && overlay && fullScreenIntent);
        call.resolve(result);
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        Context ctx = getContext();
        Uri packageUri = Uri.parse("package:" + ctx.getPackageName());

        boolean exactAlarm = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            exactAlarm = am != null && am.canScheduleExactAlarms();
        }
        boolean overlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
        boolean fullScreenIntent = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            fullScreenIntent = nm != null && nm.canUseFullScreenIntent();
        }

        if (!exactAlarm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } else if (!fullScreenIntent && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, packageUri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } else if (!overlay && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, packageUri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Context ctx = getContext();
        Uri packageUri = Uri.parse("package:" + ctx.getPackageName());
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void scheduleAlarm(PluginCall call) {
        String id = call.getString("id");
        Long triggerAtMs = call.getLong("triggerAtMs");
        String mode = call.getString("mode", "silent");
        boolean sunriseEnabled = Boolean.TRUE.equals(call.getBoolean("sunriseEnabled", false));

        if (id == null || triggerAtMs == null) {
            call.reject("Missing id or triggerAtMs");
            return;
        }

        Context ctx = getContext();
        AlarmManager alarmManager = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            call.reject("AlarmManager unavailable");
            return;
        }

        // Schedule main T-0 wake trigger
        scheduleSingleExact(ctx, alarmManager, id, "active", mode, sunriseEnabled, triggerAtMs);

        // Schedule T-10m sunrise trigger if Silent Mode or Sunrise toggled on
        if ("silent".equals(mode) || sunriseEnabled) {
            long sunriseAtMs = triggerAtMs - TEN_MINUTES_MS;
            long now = System.currentTimeMillis();
            if (sunriseAtMs > now) {
                scheduleSingleExact(ctx, alarmManager, id, "sunrise", mode, sunriseEnabled, sunriseAtMs);
            }
        }

        call.resolve();
    }

    private void scheduleSingleExact(
        Context ctx,
        AlarmManager alarmManager,
        String id,
        String phase,
        String mode,
        boolean sunriseEnabled,
        long triggerAtMs
    ) {
        Intent intent = new Intent(ctx, WakeAlarmReceiver.class);
        intent.putExtra("alarmId", id);
        intent.putExtra("phase", phase);
        intent.putExtra("mode", mode);
        intent.putExtra("sunriseEnabled", sunriseEnabled);

        int requestCode = (id + "_" + phase).hashCode();
        PendingIntent pi = PendingIntent.getBroadcast(
            ctx,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent showActivityIntent = new Intent(ctx, MainActivity.class);
        showActivityIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent showIntent = PendingIntent.getActivity(
            ctx,
            requestCode + 1,
            showActivityIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        AlarmManager.AlarmClockInfo alarmClockInfo = new AlarmManager.AlarmClockInfo(triggerAtMs, showIntent);
        alarmManager.setAlarmClock(alarmClockInfo, pi);
    }

    @PluginMethod
    public void cancelAlarm(PluginCall call) {
        String id = call.getString("id");
        if (id == null) {
            call.reject("Missing id");
            return;
        }

        Context ctx = getContext();
        AlarmManager alarmManager = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            for (String phase : new String[]{"active", "sunrise"}) {
                Intent intent = new Intent(ctx, WakeAlarmReceiver.class);
                PendingIntent pi = PendingIntent.getBroadcast(
                    ctx,
                    (id + "_" + phase).hashCode(),
                    intent,
                    PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                );
                if (pi != null) {
                    alarmManager.cancel(pi);
                    pi.cancel();
                }
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void setBrightness(PluginCall call) {
        Double levelObj = call.getDouble("level", -1.0);
        final float level = levelObj != null ? levelObj.floatValue() : -1.0f;

        if (getActivity() == null) {
            call.resolve();
            return;
        }

        getActivity().runOnUiThread(() -> {
            WindowManager.LayoutParams lp = getActivity().getWindow().getAttributes();
            lp.screenBrightness = level;
            getActivity().getWindow().setAttributes(lp);
            call.resolve();
        });
    }

    @PluginMethod
    public void startVibration(PluginCall call) {
        String intensity = call.getString("intensity", "alarm");
        vibrateAlarm(getContext(), intensity);
        call.resolve();
    }

    @SuppressWarnings("deprecation")
    public static void vibrateAlarm(Context ctx, String intensity) {
        Vibrator vibrator = getVibratorForContext(ctx);
        if (vibrator == null || !vibrator.hasVibrator()) return;

        long[] timings = "soft".equals(intensity)
            ? new long[]{0, 160, 840}
            : new long[]{0, 600, 400};

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            VibrationEffect effect = VibrationEffect.createWaveform(timings, 0);
            VibrationAttributes attrs = new VibrationAttributes.Builder()
                .setUsage(VibrationAttributes.USAGE_ALARM)
                .build();
            vibrator.vibrate(effect, attrs);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            VibrationEffect effect = VibrationEffect.createWaveform(timings, 0);
            AudioAttributes audioAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            vibrator.vibrate(effect, audioAttrs);
        } else {
            AudioAttributes audioAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            vibrator.vibrate(timings, 0, audioAttrs);
        }
    }

    @PluginMethod
    public void stopVibration(PluginCall call) {
        cancelVibration(getContext());
        call.resolve();
    }

    public static void cancelVibration(Context ctx) {
        Vibrator vibrator = getVibratorForContext(ctx);
        if (vibrator != null) {
            vibrator.cancel();
        }
    }

    private static Vibrator getVibratorForContext(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @PluginMethod
    public void checkEarphoneConnected(PluginCall call) {
        String connectedType = findConnectedEarphoneType();
        JSObject result = new JSObject();
        result.put("connected", connectedType != null);
        if (connectedType != null) {
            result.put("deviceType", connectedType);
        }
        call.resolve(result);
    }

    private String findConnectedEarphoneType() {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return null;

        AudioDeviceInfo[] devices = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
        for (AudioDeviceInfo device : devices) {
            int type = device.getType();
            if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET) return "TYPE_WIRED_HEADSET";
            if (type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES) return "TYPE_WIRED_HEADPHONES";
            if (type == AudioDeviceInfo.TYPE_USB_HEADSET) return "TYPE_USB_HEADSET";
            if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return "TYPE_BLUETOOTH_A2DP";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                return "TYPE_BLE_HEADSET";
            }
        }
        return null;
    }

    @PluginMethod
    public void startEarphoneAudio(PluginCall call) {
        String deviceType = findConnectedEarphoneType();
        JSObject result = new JSObject();

        // Safety: Never play through external phone speaker
        if (deviceType == null) {
            vibrateAlarm(getContext(), "alarm");
            result.put("playing", false);
            result.put("fallbackToVibration", true);
            call.resolve(result);
            return;
        }

        registerDisconnectReceiver();
        startAmbientAudioTrack();

        result.put("playing", true);
        result.put("fallbackToVibration", false);
        result.put("deviceType", deviceType);
        call.resolve(result);
    }

    private void startAmbientAudioTrack() {
        stopAudioInternal();
        final int sampleRate = 22050;
        final int bufferSize = AudioTrack.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        );

        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();

        AudioFormat format = new AudioFormat.Builder()
            .setSampleRate(sampleRate)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build();

        audioTrack = new AudioTrack(
            attrs,
            format,
            Math.max(bufferSize, sampleRate),
            AudioTrack.MODE_STREAM,
            AudioManager.AUDIO_SESSION_ID_GENERATE
        );

        audioRunning = true;
        audioTrack.play();

        audioThread = new Thread(() -> {
            short[] buffer = new short[1024];
            double phase1 = 0, phase2 = 0, phase3 = 0;
            long totalSamples = 0;
            final double fadeSamples = sampleRate * 15.0; // 15-second gentle fade-in

            while (audioRunning && audioTrack != null) {
                for (int i = 0; i < buffer.length; i++) {
                    double gain = Math.min(0.55, 0.02 + 0.53 * (totalSamples / fadeSamples));
                    double sample = (
                        Math.sin(phase1) * 0.45 +
                        Math.sin(phase2) * 0.35 +
                        Math.sin(phase3) * 0.20
                    ) * gain;

                    buffer[i] = (short) (sample * Short.MAX_VALUE);
                    phase1 += 2.0 * Math.PI * 261.63 / sampleRate; // C4
                    phase2 += 2.0 * Math.PI * 392.00 / sampleRate; // G4
                    phase3 += 2.0 * Math.PI * 523.25 / sampleRate; // C5
                    totalSamples++;
                }
                if (audioRunning && audioTrack != null) {
                    audioTrack.write(buffer, 0, buffer.length);
                }
            }
        }, "StillWakeAudio");
        audioThread.start();
    }

    private void stopAudioInternal() {
        audioRunning = false;
        if (audioThread != null) {
            try {
                audioThread.join(200);
            } catch (InterruptedException ignored) {
            }
            audioThread = null;
        }
        if (audioTrack != null) {
            try {
                audioTrack.pause();
                audioTrack.flush();
                audioTrack.release();
            } catch (Exception ignored) {
            }
            audioTrack = null;
        }
    }

    private void registerDisconnectReceiver() {
        unregisterDisconnectReceiver();
        disconnectReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                boolean disconnected = false;

                if (Intent.ACTION_HEADSET_PLUG.equals(action)) {
                    int state = intent.getIntExtra("state", -1);
                    if (state == 0) disconnected = true;
                } else if (BluetoothDevice.ACTION_ACL_DISCONNECTED.equals(action)
                    || AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(action)) {
                    disconnected = true;
                }

                if (disconnected) {
                    // Immediately mute audio & fall back silently to vibration
                    stopAudioInternal();
                    vibrateAlarm(getContext(), "alarm");
                    notifyListeners("earphoneDisconnected", new JSObject());
                }
            }
        };

        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_HEADSET_PLUG);
        filter.addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED);
        filter.addAction(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(disconnectReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(disconnectReceiver, filter);
        }
    }

    private void unregisterDisconnectReceiver() {
        if (disconnectReceiver != null) {
            try {
                getContext().unregisterReceiver(disconnectReceiver);
            } catch (Exception ignored) {
            }
            disconnectReceiver = null;
        }
    }

    @PluginMethod
    public void stopEarphoneAudio(PluginCall call) {
        stopAudioInternal();
        unregisterDisconnectReceiver();
        call.resolve();
    }

    @PluginMethod
    public void startForegroundAlarm(PluginCall call) {
        alarmActive = true;
        String alarmId = call.getString("alarmId", "");
        String mode = call.getString("mode", "silent");
        String phase = call.getString("phase", "active");

        Intent serviceIntent = new Intent(getContext(), WakeEngineService.class);
        serviceIntent.putExtra("alarmId", alarmId);
        serviceIntent.putExtra("mode", mode);
        serviceIntent.putExtra("phase", phase);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(serviceIntent);
        } else {
            getContext().startService(serviceIntent);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopAlarm(PluginCall call) {
        stopAllInternal(call);
    }

    @PluginMethod
    public void stopAll(PluginCall call) {
        stopAllInternal(call);
    }

    private void stopAllInternal(PluginCall call) {
        alarmActive = false;
        pendingLaunchData = null;
        cancelVibration(getContext());
        stopAudioInternal();
        unregisterDisconnectReceiver();

        Intent serviceIntent = new Intent(getContext(), WakeEngineService.class);
        getContext().stopService(serviceIntent);

        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                getActivity().setIntent(new Intent());
                WindowManager.LayoutParams lp = getActivity().getWindow().getAttributes();
                lp.screenBrightness = -1.0f;
                getActivity().getWindow().setAttributes(lp);
                call.resolve();
            });
        } else {
            call.resolve();
        }
    }
}
