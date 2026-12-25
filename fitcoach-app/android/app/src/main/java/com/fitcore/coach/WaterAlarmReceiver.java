package com.fitcore.coach;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Llega a la hora de un aviso de agua y muestra la notificación, aunque la app esté cerrada. */
public class WaterAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        int id = intent.getIntExtra(WaterNotifications.EXTRA_ID, -1);
        if (id < 0) return;
        WaterNotifications.show(context, id, intent.getStringExtra(WaterNotifications.EXTRA_TITLE), intent.getStringExtra(WaterNotifications.EXTRA_BODY));
    }
}
