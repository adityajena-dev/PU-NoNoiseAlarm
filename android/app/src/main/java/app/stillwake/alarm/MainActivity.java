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
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        handleAlarmIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAlarmIntent(intent);
    }

    private void handleAlarmIntent(Intent intent) {
        if (intent == null) return;
        String alarmId = intent.getStringExtra("alarmId");
        boolean autoTrigger = intent.getBooleanExtra("autoTriggerAlarm", false);
        if ((alarmId == null || alarmId.isEmpty()) && !autoTrigger) return;

        JSObject data = new JSObject();
        data.put("alarmId", alarmId != null ? alarmId : "");
        data.put("phase", intent.getStringExtra("phase"));
        data.put("mode", intent.getStringExtra("mode"));
        data.put("sunriseEnabled", intent.getBooleanExtra("sunriseEnabled", false));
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
