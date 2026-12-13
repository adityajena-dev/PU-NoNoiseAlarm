package app.stillwake.alarm;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WakeEnginePlugin.class);
        applyLockScreenFlags();
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        handleAlarmIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyLockScreenFlags();
        handleAlarmIntent(intent);
    }

    @SuppressWarnings("deprecation")
    private void applyLockScreenFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        );
    }

    private void handleAlarmIntent(Intent intent) {
        if (intent == null) return;
        String alarmId = intent.getStringExtra("alarmId");
        boolean autoTrigger = intent.getBooleanExtra("autoTriggerAlarm", false);
        if ((alarmId == null || alarmId.isEmpty()) && !autoTrigger) return;

        String phase = intent.getStringExtra("phase");
        String mode = intent.getStringExtra("mode");
        boolean sunriseEnabled = intent.getBooleanExtra("sunriseEnabled", false);

        if ("sunrise".equals(phase) || "silent".equals(mode) || sunriseEnabled) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.screenBrightness = 1.0f;
            getWindow().setAttributes(lp);
        }

        JSObject data = new JSObject();
        data.put("alarmId", alarmId != null ? alarmId : "");
        data.put("phase", phase);
        data.put("mode", mode);
        data.put("sunriseEnabled", sunriseEnabled);
        data.put("autoTriggerAlarm", autoTrigger);
        WakeEnginePlugin.setAlarmActive(true);
        WakeEnginePlugin.setPendingLaunchData(data);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();
        if (WakeEnginePlugin.isAlarmActive()
            && (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN)) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                WakeEnginePlugin.notifyVolumePressed(keyCode);
            }
            // Consume silently without changing system media volume or playing beeps
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}
